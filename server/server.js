import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import helmet from 'helmet';

// Load environment variables
dotenv.config();

const app = express();

// --- SECURITY MIDDLEWARE ---
app.use(helmet());

// --- CORS CONFIG ---
app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true
}));

// --- STRIPE WEBHOOK (CRITICAL: MUST BE BEFORE express.json) ---
// We use express.raw() here so Stripe can verify the cryptographic signature.
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), (req, res) => {
    console.log('Webhook endpoint hit (Logic to be implemented in Phase 4)');
    res.status(200).send('Webhook endpoint ready');
});

// --- JSON BODY PARSER (For all other routes) ---
app.use(express.json({ limit: '10mb' }));

// --- JSON ERROR HANDLER ---
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid JSON payload'
        });
    }

    next();
});

// --- HEALTH ROUTE ---
app.get('/api/health', (req, res) => {
    res.status(200).json({
        status: 'success',
        message: 'RevenuePilot Backend API is live!',
        timestamp: new Date().toISOString()
    });
});

// --- SERVER CONFIG & BOOT ---
const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error('MONGODB_URI is missing in .env file.');
        }

        console.log('⏳ Connecting to MongoDB Atlas...');

        // Stabilize mongoose query behavior
        mongoose.set('strictQuery', true);

        // 5-second timeout so it fails fast if your IP isn't whitelisted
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

        // If it fails here, it's usually the MongoDB IP Access List
        process.exit(1);
    }
};

startServer();