import 'dotenv/config'; // CRITICAL: This forces the .env to load before any other imports!
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';

import authRoutes from './routes/auth.js';
import widgetRoutes from './routes/widget.js';

const app = express();

// CORS (keep early)
app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true
}));

// Stripe webhook MUST be raw AND isolated BEFORE json middleware
app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    (req, res) => {
        const sig = req.headers['stripe-signature'];

        // DO NOT trust this yet — verification comes in Phase 4
        console.warn('Stripe webhook received. Signature:', sig ? 'present' : 'missing');

        res.status(200).send('Webhook endpoint ready');
    }
);

// Security middleware
app.use(helmet());

// JSON parser (AFTER webhook ONLY)
app.use(express.json({ limit: '10mb' }));

// JSON error handler
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid JSON payload'
        });
    }
    next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/widget', widgetRoutes);

// Health
app.get('/api/health', (req, res) => {
    res.status(200).json({
        status: 'success',
        message: 'RevenuePilot Backend API is live!',
        timestamp: new Date().toISOString()
    });
});

// Server boot
const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error('MONGODB_URI is missing in .env file.');
        }

        console.log('⏳ Connecting to MongoDB Atlas...');

        mongoose.set('strictQuery', true);
        await mongoose.connect(process.env.MONGODB_URI, {
            serverSelectionTimeoutMS: 5000
        });

        console.log('✅ Connected to MongoDB Atlas successfully!');

        app.listen(PORT, () => {
            console.log(`🚀 Server running on port ${PORT}`);
            console.log(`🩺 Health check: http://localhost:${PORT}/api/health`);
        });

    } catch (error) {
        console.error('❌ Failed to start server:', error.message);
        process.exit(1);
    }
};

startServer();