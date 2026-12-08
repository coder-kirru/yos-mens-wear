import mongoose from 'mongoose';

const rewardSchema = new mongoose.Schema(
  {
    rewardId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      uppercase: true,
    },
    customerId: {
      type: String,
      required: true,
      index: true,
      uppercase: true,
    },
    customerName: {
      type: String,
      default: '',
      trim: true,
    },
    rewardName: {
      type: String,
      required: true,
      trim: true,
    },
    rewardDescription: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: ['unlocked', 'redeemed', 'cancelled'],
      default: 'unlocked',
      index: true,
    },
    unlockedAt: {
      type: Date,
      default: Date.now,
    },
    redeemedAt: {
      type: Date,
      default: null,
    },
    redeemedByOwnerId: {
      type: String,
      default: null,
    },
  },
  {
    collection: 'rewards',
  }
);

export const Reward = mongoose.model('Reward', rewardSchema);
