import mongoose from 'mongoose';

const invoiceSchema = new mongoose.Schema(
    {
        stripeInvoiceId: {
            type: String,
            required: true,
            unique: true
        },
        hostedInvoiceUrl: {
            type: String
        },
        invoicePdfUrl: {
            type: String
        },
        amount: {
            type: Number,
            required: true,
            min: 0
        },
        currency: {
            type: String,
            required: true,
            default: 'usd',
            lowercase: true
        },
        status: {
            type: String,
            enum: ['paid', 'open', 'void', 'uncollectible'],
            required: true
        }
    },
    {
        timestamps: true
    }
);

invoiceSchema.index({ stripeInvoiceId: 1 });
invoiceSchema.index({ status: 1 });

export default mongoose.models.Invoice ||
    mongoose.model('Invoice', invoiceSchema);