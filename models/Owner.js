import mongoose from 'mongoose';

const ownerSchema = new mongoose.Schema(
  {
    ownerId: {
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
    shopName: {
      type: String,
      required: true,
      trim: true,
      default: 'YOS MENS WEAR',
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
    },
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile number required'],
    },
    passwordHash: {
      type: String,
      required: true,
    },
    securityPinHash: {
      type: String,
      required: true,
    },
    recoveryCodeHash: {
      type: String,
      default: null,
    },
    mustChangePin: {
      type: Boolean,
      default: true,
    },
    pinVersion: {
      type: Number,
      default: 1,
    },
    sessionVersion: {
      type: Number,
      default: 1,
    },
    pinFailedAttempts: {
      type: Number,
      default: 0,
    },
    pinLockedUntil: {
      type: Date,
      default: null,
    },
    loginFailedAttempts: {
      type: Number,
      default: 0,
    },
    loginLockedUntil: {
      type: Date,
      default: null,
    },
    role: {
      type: String,
      enum: ['owner'],
      default: 'owner',
      immutable: true,
    },
  },
  {
    timestamps: true,
    collection: 'owners',
  }
);

export const Owner = mongoose.model('Owner', ownerSchema);
