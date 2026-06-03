import { Resend } from 'resend';
import { env } from '../config/env.js';

export const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

// Template 1: Invoice Receipt
export const sendInvoiceEmail = async (customerEmail, pdfUrl) => {
    if (!resend || !customerEmail) {
        console.log(`⚠️ Email skipped: Missing Resend key or Customer Email`);
        return;
    }
    
    try {
        console.log(`✉️ Attempting to send receipt to ${customerEmail}...`);
        
        // RESEND v3 FIX: We must capture the 'error' object directly!
        const { error } = await resend.emails.send({
            from: 'RevenuePilot <onboarding@resend.dev>',
            to: customerEmail,
            subject: 'Your Receipt from RevenuePilot',
            html: `
                <div style="font-family: sans-serif; padding: 20px; color: #333;">
                    <h2>Thank you for your payment!</h2>
                    <p>Your subscription is active. You can download your official PDF invoice below:</p>
                    <br/>
                    <a href="${pdfUrl}" style="background: #2563eb; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Download PDF Invoice</a>
                </div>
            `
        });

        // If Resend rejected it, force it to crash loudly so we can read the message!
        if (error) {
            throw new Error(`Resend API Blocked it: ${error.message}`);
        }
        
        console.log(`✅ Email sent successfully to ${customerEmail}!`);

    } catch (err) {
        console.error(`⚠️ Email Delivery Failed for ${customerEmail}: ${err.message}`);
        throw err;
    }
};

// Template 2: Dunning (Payment Failed)
export const sendDunningEmail = async (customerEmail) => {
    if (!resend || !customerEmail) return;
    try {
        const { error } = await resend.emails.send({
            from: 'RevenuePilot <onboarding@resend.dev>',
            to: customerEmail,
            subject: 'Action Required: Payment Failed',
            html: `
                <div style="font-family: sans-serif; padding: 20px; color: #333;">
                    <h2 style="color: #dc2626;">Payment Failed</h2>
                    <p>We were unable to process your recent subscription payment.</p>
                    <p>To avoid service interruption, please update your billing details as soon as possible.</p>
                </div>
            `
        });

        if (error) throw new Error(`Resend API Blocked it: ${error.message}`);

    } catch (err) {
        console.error(`⚠️ Dunning Delivery Failed for ${customerEmail}: ${err.message}`);
        throw err;
    }
};