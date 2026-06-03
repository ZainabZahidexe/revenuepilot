import express from 'express';
import mongoose from 'mongoose';
import { stripe } from '../services/stripeService.js';
import { sendInvoiceEmail, sendDunningEmail } from '../services/emailService.js';
import { env } from '../config/env.js';
import Subscription from '../models/Subscription.js';
import PaymentEvent from '../models/PaymentEvent.js';
import Invoice from '../models/Invoice.js';

const router = express.Router();

// --- THE MENTOR'S FIX: SAFE DATE PARSER ---
// If Stripe sends a weird date, we safely fall back so the DB never crashes!
const getSafeDate = (stripeTimestamp, fallbackDays) => {
    if (!stripeTimestamp) return new Date(Date.now() + fallbackDays * 24 * 60 * 60 * 1000);
    const parsedDate = new Date(typeof stripeTimestamp === 'number' ? stripeTimestamp * 1000 : stripeTimestamp);
    return isNaN(parsedDate.getTime()) ? new Date(Date.now() + fallbackDays * 24 * 60 * 60 * 1000) : parsedDate;
};

router.post('/stripe', async (req, res) => {
    const sig = req.headers['stripe-signature'];
    let event;

    // --- 1. SIGNATURE VERIFICATION ---
    try {
        if (!env.STRIPE_WEBHOOK_SECRET) {
            console.error('⚠️ STRIPE_WEBHOOK_SECRET is missing.');
            return res.status(400).send('Webhook secret missing');
        }
        event = stripe.webhooks.constructEvent(req.body, sig, env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
        console.error(`❌ Webhook Signature Error: ${err.message}`);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // --- 2. ATOMIC IDEMPOTENCY LOCK ---
    try {
        const existingLock = await PaymentEvent.findOneAndUpdate(
            { stripeEventId: event.id },
            {
                $setOnInsert: {
                    stripeEventId: event.id,
                    type: event.type,
                    status: 'processing',
                    customerEmail: event.data.object.customer_email || event.data.object.customer_details?.email || null
                }
            },
            { upsert: true, new: false }
        );

        if (existingLock) {
            if (existingLock.status === 'processed' || existingLock.status === 'processing') {
                return res.status(200).send('Already handled');
            }
            
            const retryLock = await PaymentEvent.findOneAndUpdate(
                { stripeEventId: event.id, status: 'failed' },
                { status: 'processing', $inc: { retryAttempt: 1 } },
                { new: true }
            );

            if (!retryLock) return res.status(200).send('Already handled');
            console.log(`🔄 [${event.id}] Retrying previously failed webhook...`);
        }
    } catch (err) {
        console.error(`❌ [${event.id}] DB Error acquiring lock: ${err.message}`);
        return res.status(500).send('Database lock error');
    }

    // --- 3. CORE BUSINESS LOGIC ---
    try {
        switch (event.type) {
            
            case 'checkout.session.completed': {
                const session = event.data.object;

                const email = session.customer_details?.email?.toLowerCase().trim();
                if (!email) throw new Error(`Missing customer email for session ${session.id}`);
                if (!session.subscription) throw new Error(`Missing subscription ID on session ${session.id}`);

                let stripeSubscription;
                try {
                    stripeSubscription = await stripe.subscriptions.retrieve(session.subscription);
                } catch (err) {
                    throw new Error(`Failed retrieving Stripe subscription ${session.subscription}: ${err.message}`);
                }

                const { planId, billingCycle } = stripeSubscription.metadata;

                if (!mongoose.Types.ObjectId.isValid(planId)) throw new Error(`Invalid planId metadata: ${planId}`);
                if (!['monthly', 'yearly'].includes(billingCycle)) throw new Error(`Invalid billingCycle metadata: ${billingCycle}`);

                // MENTOR FIX APPLIED: Safe Date parsing
                const fallbackDays = billingCycle === 'yearly' ? 365 : 30;
                
                const subResult = await Subscription.findOneAndUpdate(
                    { stripeSubscriptionId: session.subscription },
                    {
                        customerEmail: email,
                        stripeCustomerId: session.customer,
                        planId: planId,
                        pricePaid: session.amount_total / 100,
                        billingCycle: billingCycle,
                        status: 'active',
                        currentPeriodEnd: getSafeDate(stripeSubscription.current_period_end, fallbackDays)
                    },
                    { upsert: true, new: true, setDefaultsOnInsert: true }
                );

                if (!subResult) throw new Error('Subscription database write failed');
                // Fire the welcome/receipt email instantly!
                    sendInvoiceEmail(email, `${env.FRONTEND_URL}/dashboard`)
                    .catch(err => console.error(`[${event.id}] [EmailError] ${err.message}`));
                break;
            }

            case 'customer.subscription.updated': {
                const updatedSub = event.data.object;
                
                const subResult = await Subscription.findOneAndUpdate(
                    { stripeSubscriptionId: updatedSub.id },
                    {
                        status: updatedSub.status,
                        currentPeriodEnd: getSafeDate(updatedSub.current_period_end, 30) // MENTOR FIX APPLIED
                    },
                    { new: true }
                );

                if (!subResult) {
                    console.warn(`⚠️ [${event.id}] Subscription ${updatedSub.id} not found in DB yet to update`);
                } else {
                    console.log(`🔄 [${event.id}] Subscription updated in DB for ${updatedSub.id}`);
                }
                break;
            }

            case 'invoice.payment_succeeded': {
                const invoice = event.data.object;
                
                if (invoice.subscription) {
                    const invResult = await Invoice.findOneAndUpdate(
                        { stripeInvoiceId: invoice.id },
                        {
                            stripeSubscriptionId: invoice.subscription,
                            stripeCustomerId: invoice.customer,
                            hostedInvoiceUrl: invoice.hosted_invoice_url,
                            invoicePdfUrl: invoice.invoice_pdf,
                            amount: invoice.amount_paid / 100,
                            currency: invoice.currency,
                            status: 'paid'
                        },
                        { upsert: true, new: true, setDefaultsOnInsert: true }
                    );

                    if (!invResult) throw new Error('Invoice database write failed');
                    console.log(`🧾 [${event.id}] Invoice saved for ${invoice.customer_email}`);

                    if (invoice.customer_email) {
                    // Fallback to the hosted web invoice if the PDF isn't generated by Stripe yet!
                    const invoiceLink = invoice.invoice_pdf || invoice.hosted_invoice_url || '#';
                        sendInvoiceEmail(invoice.customer_email, invoiceLink)
                            .catch(err => console.error(`[${event.id}] [EmailError] ${err.message}`));
                    }
                }
                break;
            }

            case 'invoice.payment_failed': {
                const failedInvoice = event.data.object;
                
                if (failedInvoice.subscription) {
                    const failResult = await Subscription.findOneAndUpdate(
                        { stripeSubscriptionId: failedInvoice.subscription },
                        { status: 'past_due' },
                        { new: true }
                    );

                    if (!failResult) {
                        console.warn(`⚠️ [${event.id}] Failed payment on missing sub ${failedInvoice.subscription}`);
                    } else {
                        console.log(`⚠️ [${event.id}] Payment failed. Status set to past_due.`);
                    }
                    
                    if (failedInvoice.customer_email) {
                        sendDunningEmail(failedInvoice.customer_email)
                            .catch(err => console.error(`[${event.id}] [EmailError] ${err.message}`));
                    }
                }
                break;
            }

            case 'customer.subscription.deleted': {
                const canceledSub = event.data.object;
                const cancelResult = await Subscription.findOneAndUpdate(
                    { stripeSubscriptionId: canceledSub.id },
                    { status: 'canceled' },
                    { new: true }
                );

                if (!cancelResult) {
                    console.warn(`⚠️ [${event.id}] Cancel request for missing sub ${canceledSub.id}`);
                } else {
                    console.log(`❌ [${event.id}] Subscription canceled in DB for ${canceledSub.id}`);
                }
                break;
            }

            default:
                break;
        }

        // --- 4. SUCCESS UNLOCK ---
        const markProcessed = await PaymentEvent.findOneAndUpdate(
            { stripeEventId: event.id, status: 'processing' },
            { status: 'processed' }
        );
        
        if (!markProcessed) {
            console.error(`❌ [${event.id}] Critical: Failed to update audit log to 'processed'`);
        }

    } catch (err) {
        console.error(`❌ [${event.id}] Fatal Error processing webhook logic: ${err.message}`);
        
        // --- 5. FAILURE UNLOCK ---
        try {
            await PaymentEvent.findOneAndUpdate(
                { stripeEventId: event.id, status: 'processing' },
                { 
                    status: 'failed',
                    error: err.message
                }
            );
        } catch (auditErr) {
            console.error(`❌ [${event.id}] CRITICAL: Failed to update audit log to 'failed': ${auditErr.message}`);
        }
        
        return res.status(500).send('Webhook processing failed');
    }

    res.status(200).send('Webhook processed successfully');
});

export default router;
