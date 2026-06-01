import Stripe from 'stripe';
import { env } from '../config/env.js';

// Initialize Stripe once globally and EXPORT it
export const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
    apiVersion: '2026-05-27.dahlia' // The exact version we verified earlier!
});