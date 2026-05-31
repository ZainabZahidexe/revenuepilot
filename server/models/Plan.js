import mongoose from 'mongoose';

const planSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        monthlyPrice: {
            type: Number,
            required: true,
            min: 0
        },
        yearlyPrice: {
            type: Number,
            required: true,
            min: 0
        },
        stripePriceIdMonthly: {
            type: String,
            required: true
        },
        stripePriceIdYearly: {
            type: String,
            required: true
        }
    },
    {
        timestamps: true
    }
);

export default mongoose.models.Plan || mongoose.model('Plan', planSchema);