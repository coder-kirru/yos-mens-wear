import { Customer } from '../models/Customer.js';
import { ShopSettings } from '../models/ShopSettings.js';
import { generateUniqueId, normalizeIndianPhone } from '../services/idService.js';
import {
  CUSTOMER_COOKIE,
  getClearCookieOptions,
  getCookieOptions,
  signToken,
} from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';

function normalizeFullName(name) {
  if (typeof name !== 'string') return '';
  return name.replace(/\s+/g, ' ').trim();
}

async function getOrCreateShopSettings() {
  let settings = await ShopSettings.findOne({ settingsKey: 'PRIMARY' });
  if (!settings) {
    settings = await ShopSettings.create({ settingsKey: 'PRIMARY' });
  }
  return settings;
}

export async function registerCustomer(req, res, next) {
  try {
    const fullName = normalizeFullName(req.body.fullName);
    const phone = normalizeIndianPhone(req.body.phoneNumber);

    if (fullName.length < 2 || fullName.length > 80) {
      return res.status(400).json({ error: 'Please enter your full name (2 to 80 characters).' });
    }

    if (!phone) {
      return res.status(400).json({
        error: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
      });
    }

    const existing = await Customer.findOne({ phoneNumber: phone });
    if (existing) {
      return res.status(409).json({
        error: 'This mobile number is already registered. Please log in instead.',
      });
    }

    const customerId = generateUniqueId('YOS');
    const customer = await Customer.create({
      customerId,
      fullName,
      phoneNumber: phone,
      acceptedTerms: true,
      stamps: 0,
      rewardStatus: 'none',
      totalRewardsEarned: 0,
      totalRewardsRedeemed: 0,
      lastActivityAt: new Date(),
    });

    const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
    const token = signToken(
      {
        role: 'customer',
        customerId: customer.customerId,
      },
      '30d'
    );

    res.cookie(CUSTOMER_COOKIE, token, getCookieOptions(req, maxAgeMs));

    await recordAudit({
      ownerId: 'SYSTEM',
      actorRole: 'customer',
      action: 'CUSTOMER_REGISTER',
      details: `Registered customer ${customer.customerId}`,
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(201).json({
      message: 'Registration successful. Welcome to YOS MENS WEAR!',
      customer: {
        customerId: customer.customerId,
        fullName: customer.fullName,
        phoneNumber: customer.phoneNumber,
        stamps: customer.stamps,
        rewardStatus: customer.rewardStatus,
        totalRewardsEarned: customer.totalRewardsEarned,
        totalRewardsRedeemed: customer.totalRewardsRedeemed,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function loginCustomer(req, res, next) {
  try {
    const normalizedInputName = normalizeFullName(req.body.fullName).toLowerCase();
    const phone = normalizeIndianPhone(req.body.phoneNumber);

    if (!normalizedInputName || !phone) {
      return res.status(400).json({
        error: 'Please enter both your registered full name and 10-digit mobile number.',
      });
    }

    const customer = await Customer.findOne({ phoneNumber: phone });
    const storedName = customer ? normalizeFullName(customer.fullName).toLowerCase() : '';

    if (!customer || storedName !== normalizedInputName) {
      return res.status(401).json({
        error: 'Invalid credentials. Your full name and mobile number do not match our records.',
      });
    }

    const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
    const token = signToken(
      {
        role: 'customer',
        customerId: customer.customerId,
      },
      '30d'
    );

    res.cookie(CUSTOMER_COOKIE, token, getCookieOptions(req, maxAgeMs));

    return res.status(200).json({
      message: 'Login successful.',
      customer: {
        customerId: customer.customerId,
        fullName: customer.fullName,
        phoneNumber: customer.phoneNumber,
        stamps: customer.stamps,
        rewardStatus: customer.rewardStatus,
        totalRewardsEarned: customer.totalRewardsEarned,
        totalRewardsRedeemed: customer.totalRewardsRedeemed,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCustomerMe(req, res, next) {
  try {
    const customer = req.customer;
    const settings = await getOrCreateShopSettings();

    return res.status(200).json({
      customer: {
        customerId: customer.customerId,
        fullName: customer.fullName,
        phoneNumber: customer.phoneNumber,
        stamps: customer.stamps,
        rewardStatus: customer.rewardStatus,
        totalRewardsEarned: customer.totalRewardsEarned,
        totalRewardsRedeemed: customer.totalRewardsRedeemed,
        lastActivityAt: customer.lastActivityAt,
        createdAt: customer.createdAt,
      },
      shop: {
        shopName: settings.shopName || 'YOS MENS WEAR',
        tagline: settings.tagline || 'STYLE THAT DEFINES YOU',
        secondaryTagline: settings.secondaryTagline || 'PREMIUM STYLE. EVERYDAY CONFIDENCE.',
        shopLogo: settings.shopLogo || '/images/yos-crest.svg',
        phoneNumber: settings.phoneNumber || '+91 8880813223',
        address:
          settings.address ||
          'Beside Adishwar Electro World, Shahapur, Karnataka - 585223.',
        rewardName: settings.rewardName,
        rewardDescription: settings.rewardDescription,
        stampLimit: settings.stampLimit,
        instagramUrl: settings.instagramUrl || 'https://www.instagram.com/yosmenswear/',
        whatsappNumber: settings.whatsappNumber || '918880813223',
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function logoutCustomer(req, res) {
  res.clearCookie(CUSTOMER_COOKIE, getClearCookieOptions(req));
  return res.status(200).json({ message: 'Logged out successfully.' });
}
