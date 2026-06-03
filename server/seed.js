console.log('🚀 Seed script initialized. Loading imports...');

import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from './config/env.js';
import User from './models/User.js';
import Plan from './models/Plan.js';
import Subscription from './models/Subscription.js';

const seedDatabase = async () => {
    try {
        console.log('⏳ Connecting to MongoDB...');
        await mongoose.connect(env.MONGODB_URI);
        console.log('✅ Connected.');

        console.log('🧹 Clearing old demo data safely...');
        await User.deleteMany({ email: 'founder@revenuepilot.com' });
        await Plan.deleteMany({ name: 'Pro Plan' });
        await Subscription.deleteMany({ customerEmail: { $regex: '@startup.com' } });

        console.log('👤 Creating Founder Account...');
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash('hackathon123', salt);
        await User.create({ email: 'founder@revenuepilot.com', passwordHash });

        console.log('📦 Creating Subscription Plan...');
        // BE SURE TO PASTE YOUR REAL STRIPE IDs HERE!
        const plan = await Plan.create({
            name: 'Pro Plan',
            monthlyPrice: 29,
            yearlyPrice: 290,
            stripePriceIdMonthly: 'price_1TdzGiBl8odv7ikfqiJN6pCC', 
            stripePriceIdYearly: 'price_1TdzIcBl8odv7ikfYhy6wITh'
        });

        console.log('💸 Injecting 12 Active Customers for Demo MRR...');
        const dummySubs = [];
        for (let i = 1; i <= 12; i++) {
            dummySubs.push({
                customerEmail: `customer${i}@startup.com`,
                stripeCustomerId: `cus_fake${i}`,
                stripeSubscriptionId: `sub_fake${i}`,
                planId: plan._id,
                pricePaid: 29,
                billingCycle: 'monthly',
                status: 'active',
                currentPeriodEnd: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
            });
        }
        await Subscription.insertMany(dummySubs);

        console.log(`\n🎉 SEED COMPLETE!`);
        console.log(`========================================`);
        console.log(`Login Email: founder@revenuepilot.com`);
        console.log(`Login Pass : hackathon123`);
        console.log(`Your Plan ID for demo.html is: ${plan._id.toString()}`);
        console.log(`========================================\n`);

        process.exit(0);
    } catch (error) {
        console.error('❌ Seeding failed:', error);
        process.exit(1);
    }
};

// THIS IS THE CRITICAL LINE THAT ACTUALLY RUNS THE CODE!
seedDatabase();