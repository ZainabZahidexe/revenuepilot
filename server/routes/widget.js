import express from 'express';
import Stripe from 'stripe';
import cors from 'cors';
import mongoose from 'mongoose';
import Plan from '../models/Plan.js';

// Safety check
if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is not configured in .env file');
}

// Stripe initialized once (correct pattern)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const router = express.Router();

// Public widget access
router.use(cors({ origin: '*' }));

router.post('/checkout', async (req, res) => {
    try {
        const { planId, billingCycle, customerEmail } = req.body;

        // Basic validation
        if (!planId || !billingCycle || !customerEmail) {
            return res.status(400).json({
                status: 'error',
                message: 'Missing required fields'
            });
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(customerEmail)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid email format'
            });
        }

        // Billing cycle validation
        if (!['monthly', 'yearly'].includes(billingCycle)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid billing cycle'
            });
        }

        // ObjectId safety check
        if (!mongoose.Types.ObjectId.isValid(planId)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid plan ID format'
            });
        }

        // Fetch plan
        const plan = await Plan.findById(planId);

        if (!plan) {
            return res.status(404).json({
                status: 'error',
                message: 'Plan not found'
            });
        }

        // Select Stripe price
        const priceId =
            billingCycle === 'yearly'
                ? plan.stripePriceIdYearly
                : plan.stripePriceIdMonthly;

        // Create checkout session
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            mode: 'subscription',
            customer_email: customerEmail.toLowerCase().trim(),

            line_items: [
                {
                    price: priceId,
                    quantity: 1
                }
            ],

            allow_promotion_codes: true,

            success_url: `${process.env.FRONTEND_URL}/#/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.FRONTEND_URL}/#/cancel`,

            subscription_data: {
                metadata: {
                    planId: plan._id.toString(),
                    billingCycle
                }
            }
        });

        return res.status(200).json({
            status: 'success',
            url: session.url
        });

    } catch (error) {
        console.error('Stripe Checkout Error:', error);

        return res.status(500).json({
            status: 'error',
            message: error.message
        });
    }
});

export default router;