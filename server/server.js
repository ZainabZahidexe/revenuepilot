import metricsRoutes from './routes/metrics.js';
import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';

import { env } from './config/env.js';

import authRoutes from './routes/auth.js';
import widgetRoutes from './routes/widget.js';
import webhookRoutes from './routes/webhooks.js'; // NEW: Imported Webhook routes
import { errorHandler } from './middleware/errorHandler.js'; // NEW: Imported Error Handler

const app = express();

// --- CORS CONFIG ---
app.use(cors({
    origin: env.FRONTEND_URL,
    credentials: true
}));

// --- SECURITY MIDDLEWARE ---
app.use(helmet({
    contentSecurityPolicy: false, // Disables the strict CSP so our demo page can load Tailwind and run inline scripts!
}));

// --- STRIPE WEBHOOK (CRITICAL: MUST BE BEFORE express.json) ---
app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRoutes);

// --- JSON BODY PARSER ---
app.use(express.json({ limit: '10mb' }));

// --- JSON ERROR HANDLER ---
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({ status: 'error', message: 'Invalid JSON payload' });
    }
    next();
});

// --- SERVE PUBLIC WIDGET ---
app.use(express.static('public'));

// --- MOUNT ROUTES ---
app.use('/api/auth', authRoutes);
app.use('/api/widget', widgetRoutes);
app.use('/api/metrics', metricsRoutes);
// --- HEALTH ROUTE ---
app.get('/api/health', (req, res) => {
    res.status(200).json({
        status: 'success',
        message: 'RevenuePilot Backend API is live!',
        timestamp: new Date().toISOString()
    });
});

// --- GLOBAL ERROR HANDLER (MUST BE LAST MIDDLEWARE) ---
app.use(errorHandler);

// --- SERVER CONFIG & BOOT ---
const startServer = async () => {
    try {
        console.log('⏳ Connecting to MongoDB Atlas...');

        mongoose.set('strictQuery', true);
        await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

        console.log('✅ Connected to MongoDB Atlas successfully!');

        app.listen(env.PORT, () => {
            console.log(`🚀 Server running on port ${env.PORT}`);
            console.log(`🩺 Health check: http://localhost:${env.PORT}/api/health`);
        });

    } catch (error) {
        console.error('❌ Failed to start server:', error.message);
        process.exit(1);
    }
};

startServer();