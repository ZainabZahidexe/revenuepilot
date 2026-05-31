import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
    {
        customerEmail: {
            type: String,
            required: true,
            lowercase: true,
            trim: true
        },
        stripeCustomerId: {
            type: String,
            required: true
        },
        stripeSubscriptionId: {
            type: String,
            required: true,
            unique: true
        },
        planId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Plan',
            required: true
        },
        pricePaid: {
            type: Number,
            required: true,
            min: 0
        },
        billingCycle: {
            type: String,
            enum: ['monthly', 'yearly'],
            required: true
        },
        status: {
            type: String,
            enum: ['active', 'past_due', 'canceled', 'incomplete'],
            required: true
        },
        currentPeriodEnd: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true
    }
);

// Indexes for fast analytics querying
subscriptionSchema.index({ stripeSubscriptionId: 1 });
subscriptionSchema.index({ customerEmail: 1 });
subscriptionSchema.index({ status: 1 });

export default mongoose.models.Subscription ||
    mongoose.model('Subscription', subscriptionSchema);