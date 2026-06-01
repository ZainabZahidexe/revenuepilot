import express from 'express';

const router = express.Router();

router.post('/stripe', (req, res) => {
    const sig = req.headers['stripe-signature'];
    
    // DO NOT trust this yet — verification comes in Phase 4
    console.warn('Stripe webhook received. Signature:', sig ? 'present' : 'missing');
    console.warn('⚠️ Webhook logic not implemented yet (Will be built in Phase 4)');

    res.status(200).send('Webhook endpoint ready');
});

export default router;