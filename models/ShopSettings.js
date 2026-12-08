import mongoose from 'mongoose';

const shopSettingsSchema = new mongoose.Schema(
  {
    settingsKey: {
      type: String,
      unique: true,
      default: 'PRIMARY',
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
      default: 'YOS MENS WEAR',
      maxlength: 100,
    },
    tagline: {
      type: String,
      trim: true,
      default: 'STYLE THAT DEFINES YOU',
      maxlength: 140,
    },
    secondaryTagline: {
      type: String,
      trim: true,
      default: 'PREMIUM STYLE. EVERYDAY CONFIDENCE.',
      maxlength: 160,
    },
    shopLogo: {
      type: String,
      default: '/images/yos-crest.svg',
      trim: true,
    },
    phoneNumber: {
      type: String,
      default: '+91 8880813223',
      trim: true,
      maxlength: 25,
    },
    address: {
      type: String,
      default: 'Beside Adishwar Electro World, Shahapur, Karnataka - 585223.',
      trim: true,
      maxlength: 240,
    },
    instagramUrl: {
      type: String,
      default: 'https://www.instagram.com/yosmenswear/',
      trim: true,
      maxlength: 300,
    },
    whatsappNumber: {
      type: String,
      default: '918880813223',
      trim: true,
      maxlength: 20,
    },
    rewardName: {
      type: String,
      required: true,
      trim: true,
      default: 'Complimentary Tailored Privilege',
      maxlength: 120,
    },
    rewardDescription: {
      type: String,
      trim: true,
      default: 'Enjoy an exclusive ₹1,000 bespoke tailoring credit or signature luxury accessory upon completing 6 stamps.',
      maxlength: 400,
    },
    stampLimit: {
      type: Number,
      default: 6,
      min: 6,
      max: 6,
    },
  },
  {
    timestamps: true,
    collection: 'shopsettings',
  }
);

export const ShopSettings = mongoose.model('ShopSettings', shopSettingsSchema);
