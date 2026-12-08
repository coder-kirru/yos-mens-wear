import mongoose from 'mongoose';

const stampTransactionSchema = new mongoose.Schema(
  {
    transactionId: {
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
    ownerId: {
      type: String,
      required: true,
      index: true,
      uppercase: true,
    },
    action: {
      type: String,
      enum: ['ADD_STAMP', 'REMOVE_STAMP', 'RESET_STAMPS', 'REDEEM_REWARD'],
      required: true,
    },
    previousStampCount: {
      type: Number,
      required: true,
      min: 0,
    },
    newStampCount: {
      type: Number,
      required: true,
      min: 0,
    },
    note: {
      type: String,
      default: '',
      maxlength: 240,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    collection: 'stamptransactions',
  }
);

export const StampTransaction = mongoose.model('StampTransaction', stampTransactionSchema);
