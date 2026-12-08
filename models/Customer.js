import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    customerId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      uppercase: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile number required'],
    },
    acceptedTerms: {
      type: Boolean,
      default: true,
    },
    stamps: {
      type: Number,
      default: 0,
      min: 0,
      max: 12,
    },
    rewardStatus: {
      type: String,
      enum: ['none', 'unlocked', 'redeemed'],
      default: 'none',
    },
    totalRewardsEarned: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalRewardsRedeemed: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'customers',
  }
);

customerSchema.index({ fullName: 'text', customerId: 'text', phoneNumber: 'text' });

export const Customer = mongoose.model('Customer', customerSchema);
