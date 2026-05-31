import mongoose from 'mongoose';

const paymentEventSchema = new mongoose.Schema(
    {
        stripeEventId: {
            type: String,
            required: true,
            unique: true
        },
        type: {
            type: String,
            required: true
        },
        customerEmail: {
            type: String,
            lowercase: true,
            trim: true
        },
        retryAttempt: {
            type: Number,
            default: 0,
            min: 0
        },
        status: {
            type: String,
            enum: ['processed', 'failed', 'ignored'],
            required: true
        }
    },
    {
        timestamps: true
    }
);

paymentEventSchema.index({ stripeEventId: 1 });
paymentEventSchema.index({ type: 1 });
paymentEventSchema.index({ customerEmail: 1 });

export default mongoose.models.PaymentEvent ||
    mongoose.model('PaymentEvent', paymentEventSchema);