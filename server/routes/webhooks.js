import express from 'express';
import mongoose from 'mongoose';
import { stripe } from '../services/stripeService.js';
import { resend } from '../services/emailService.js';
import { env } from '../config/env.js';
import Subscription from '../models/Subscription.js';
import PaymentEvent from '../models/PaymentEvent.js';
import Invoice from '../models/Invoice.js';

const router = express.Router();

router.post('/stripe', async (req, res) => {
    const sig = req.headers['stripe-signature'];
    let event;

    // --- 1. SIGNATURE VERIFICATION ---
    try {
        if (!env.STRIPE_WEBHOOK_SECRET) {
            console.error('⚠️ STRIPE_WEBHOOK_SECRET is missing. Cannot verify webhook.');
            return res.status(400).send('Webhook secret missing');
        }
        event = stripe.webhooks.constructEvent(req.body, sig, env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
        console.error(`❌ Webhook Signature Error: ${err.message}`);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // --- 2. ATOMIC IDEMPOTENCY LOCK (Mentor's ultimate fix) ---
    try {
        // $setOnInsert guarantees this only writes if the event doesn't exist yet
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
            { upsert: true, new: false } // new: false returns the OLD document (null if it was just inserted)
        );

        if (existingLock) {
            console.log(`⚠️ [${event.id}] Event already processing or processed. Ignoring.`);
            return res.status(200).send('Already handled');
        }
    } catch (err) {
        console.error(`❌ [${event.id}] DB Error acquiring atomic lock: ${err.message}`);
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

                const stripeSubscription = await stripe.subscriptions.retrieve(session.subscription);
                const { planId, billingCycle } = stripeSubscription.metadata;

                if (!mongoose.Types.ObjectId.isValid(planId)) throw new Error(`Invalid planId metadata: ${planId}`);
                if (!['monthly', 'yearly'].includes(billingCycle)) throw new Error(`Invalid billingCycle metadata: ${billingCycle}`);

                // Write to DB
                const subResult = await Subscription.findOneAndUpdate(
                    { stripeSubscriptionId: session.subscription },
                    {
                        customerEmail: email,
                        stripeCustomerId: session.customer,
                        planId: planId,
                        pricePaid: session.amount_total / 100,
                        billingCycle: billingCycle,
                        status: 'active',
                        currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000)
                    },
                    { upsert: true, new: true, setDefaultsOnInsert: true }
                );

                // Mentor Fix: Ensure DB write actually succeeded before moving on
                if (!subResult) throw new Error('Subscription database write failed');

                console.log(`✅ [${event.id}] Subscription created for ${email}`);
                break;
            }

            case 'customer.subscription.updated': {
                const updatedSub = event.data.object;
                
                const subResult = await Subscription.findOneAndUpdate(
                    { stripeSubscriptionId: updatedSub.id },
                    {
                        status: updatedSub.status,
                        currentPeriodEnd: new Date(updatedSub.current_period_end * 1000)
                    },
                    { new: true } // No upsert!
                );

                // It's possible the update arrives before checkout.session.completed. 
                // If so, subResult is null. We throw an error so Stripe retries it later.
                if (!subResult) throw new Error(`Subscription ${updatedSub.id} not found in DB yet to update`);

                console.log(`🔄 [${event.id}] Subscription updated in DB for ${updatedSub.id}`);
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

                    if (resend && invoice.customer_email) {
                        try {
                            await resend.emails.send({
                                from: 'RevenuePilot <onboarding@resend.dev>',
                                to: invoice.customer_email,
                                subject: 'Your Receipt from RevenuePilot',
                                html: `<p>Thank you for your payment!</p><p>You can download your PDF invoice here: <a href="${invoice.invoice_pdf}">Download Invoice</a></p>`
                            });
                        } catch (emailErr) {
                            console.error(`⚠️ [${event.id}] Email failed: ${emailErr.message}`);
                        }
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

                    if (!failResult) throw new Error('Failed to update subscription to past_due');
                    console.log(`⚠️ [${event.id}] Payment failed. Status set to past_due.`);
                    
                    if (resend && failedInvoice.customer_email) {
                        try {
                            await resend.emails.send({
                                from: 'RevenuePilot <onboarding@resend.dev>',
                                to: failedInvoice.customer_email,
                                subject: 'Action Required: Payment Failed',
                                html: `<p>We were unable to process your subscription payment.</p><p>Please update your billing details.</p>`
                            });
                        } catch (emailErr) {
                            console.error(`⚠️ [${event.id}] Dunning email failed: ${emailErr.message}`);
                        }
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

                if (!cancelResult) throw new Error('Failed to update subscription to canceled');
                console.log(`❌ [${event.id}] Subscription canceled in DB for ${canceledSub.id}`);
                break;
            }

            default:
                console.log(`[${event.id}] Unhandled event type: ${event.type}`);
        }

        // --- 4. SUCCESS UNLOCK ---
        // We only reach here if the DB writes actually succeeded!
        await PaymentEvent.findOneAndUpdate(
            { stripeEventId: event.id },
            { status: 'processed' }
        );

    } catch (err) {
        console.error(`❌ [${event.id}] Fatal Error processing webhook logic: ${err.message}`);
        
        // --- 5. FAILURE UNLOCK (Preserve audit history) ---
        await PaymentEvent.findOneAndUpdate(
            { stripeEventId: event.id },
            { 
                status: 'failed',
                error: err.message
            }
        );
        
        // Return 500 so Stripe automatically retries later
        return res.status(500).send('Webhook processing failed');
    }

    res.status(200).send('Webhook processed successfully');
});

export default router;