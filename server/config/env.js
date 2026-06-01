import 'dotenv/config';

export const env = {
    PORT: process.env.PORT || 5000,
    MONGODB_URI: process.env.MONGODB_URI,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    JWT_SECRET: process.env.JWT_SECRET,
    FRONTEND_URL: process.env.FRONTEND_URL,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    RESEND_API_KEY: process.env.RESEND_API_KEY
};

// Fail fast: Crash immediately at boot if critical secrets are missing
const requiredKeys = ['MONGODB_URI', 'STRIPE_SECRET_KEY', 'JWT_SECRET', 'FRONTEND_URL'];
for (const key of requiredKeys) {
    if (!env[key]) {
        console.error(`❌ CRITICAL BOOT ERROR: Missing ${key} in .env file`);
        process.exit(1);
    }
}