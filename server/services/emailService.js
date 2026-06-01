import { Resend } from 'resend';
import { env } from '../config/env.js';

// Mentor Fix: Make email service optional so the app boots even without a key
export const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;