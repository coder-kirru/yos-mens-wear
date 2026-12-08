import mongoose from 'mongoose';
import { Customer } from '../models/Customer.js';
import { StampTransaction } from '../models/StampTransaction.js';
import { Reward } from '../models/Reward.js';
import { ShopSettings } from '../models/ShopSettings.js';
import { AuditLog } from '../models/AuditLog.js';
import {
  escapeRegex,
  generateUniqueId,
  normalizeIndianPhone,
} from '../services/idService.js';
import { verifyOwnerPin } from '../services/pinService.js';
import { recordAudit } from '../services/auditService.js';

async function getStampLimitAndReward() {
  let settings = await ShopSettings.findOne({ settingsKey: 'PRIMARY' });
  if (!settings) {
    settings = await ShopSettings.create({ settingsKey: 'PRIMARY' });
  }
  return settings;
}

function buildCustomerFilter(idParam) {
  const clean = String(idParam || '').trim();
  if (mongoose.isValidObjectId(clean)) {
    return { $or: [{ customerId: clean.toUpperCase() }, { _id: clean }] };
  }
  return { customerId: clean.toUpperCase() };
}

function parseDateRangeFilter(dateFrom, dateTo) {
  const range = {};
  if (dateFrom) {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)
      ? new Date(`${dateFrom}T00:00:00.000Z`)
      : new Date(dateFrom);
    if (!Number.isNaN(from.getTime())) range.$gte = from;
  }
  if (dateTo) {
    const to = /^\d{4}-\d{2}-\d{2}$/.test(dateTo)
      ? new Date(`${dateTo}T23:59:59.999Z`)
      : new Date(dateTo);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateTo) && !Number.isNaN(to.getTime())) {
      to.setUTCHours(23, 59, 59, 999);
    }
    if (!Number.isNaN(to.getTime())) range.$lte = to;
  }
  return Object.keys(range).length ? range : null;
}

export async function getDashboardOverview(req, res, next) {
  try {
    const settings = await getStampLimitAndReward();
    const stampLimit = settings.stampLimit || 6;
    const now = new Date();
    const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const sevenDaysAgo = new Date(startOfToday);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

    const [
      totalCustomers,
      totalStampsIssued,
      activeLoyaltyCards,
      completedStampCards,
      pendingRewards,
      redeemedRewards,
      todaysCustomers,
      todaysStampsIssued,
      recentActivity,
      growthAgg,
      stampAgg,
    ] = await Promise.all([
      Customer.countDocuments(),
      StampTransaction.countDocuments({ action: 'ADD_STAMP' }),
      Customer.countDocuments({ stamps: { $gte: 1, $lt: stampLimit } }),
      Customer.countDocuments({ stamps: { $gte: stampLimit } }),
      Reward.countDocuments({ status: 'unlocked' }),
      Reward.countDocuments({ status: 'redeemed' }),
      Customer.countDocuments({ createdAt: { $gte: startOfToday } }),
      StampTransaction.countDocuments({ action: 'ADD_STAMP', timestamp: { $gte: startOfToday } }),
      StampTransaction.find().sort({ timestamp: -1 }).limit(10).lean(),
      Customer.aggregate([
        { $match: { createdAt: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
      StampTransaction.aggregate([
        { $match: { action: 'ADD_STAMP', timestamp: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const growthMap = new Map(growthAgg.map((d) => [d._id, d.count]));
    const stampMap = new Map(stampAgg.map((d) => [d._id, d.count]));
    const chartDays = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(startOfToday);
      d.setUTCDate(d.getUTCDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      chartDays.push({
        date: iso,
        label,
        newCustomers: growthMap.get(iso) || 0,
        stampsIssued: stampMap.get(iso) || 0,
      });
    }

    return res.status(200).json({
      stats: {
        totalCustomers,
        totalStampsIssued,
        activeLoyaltyCards,
        completedStampCards,
        pendingRewards,
        redeemedRewards,
        todaysCustomers,
        todaysStampsIssued,
      },
      charts: {
        days: chartDays,
      },
      recentActivity,
      mustChangePin: req.owner.mustChangePin,
      shopSettings: settings,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listCustomers(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const filter = typeof req.query.filter === 'string' ? req.query.filter.trim() : 'all';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const query = {};
    if (search) {
      const safePattern = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { fullName: safePattern },
        { phoneNumber: safePattern },
        { customerId: safePattern },
      ];
    }

    if (filter === 'unlocked') {
      query.rewardStatus = 'unlocked';
    } else if (filter === 'active') {
      query.stamps = { $gte: 1, $lt: 6 };
    } else if (filter === 'zero') {
      query.stamps = 0;
    }

    const dateRange = parseDateRangeFilter(dateFrom, dateTo);
    if (dateRange) {
      query.createdAt = dateRange;
    }

    const [customers, total] = await Promise.all([
      Customer.find(query)
        .sort({ lastActivityAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Customer.countDocuments(query),
    ]);

    return res.status(200).json({
      customers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createCustomerByOwner(req, res, next) {
  try {
    const rawName = typeof req.body.fullName === 'string' ? req.body.fullName : '';
    const fullName = rawName.replace(/\s+/g, ' ').trim();
    const phone = normalizeIndianPhone(req.body.phoneNumber);

    if (fullName.length < 2 || fullName.length > 80) {
      return res.status(400).json({ error: 'Customer full name must be 2 to 80 characters.' });
    }
    if (!phone) {
      return res.status(400).json({ error: 'Valid 10-digit Indian mobile number required.' });
    }

    const existing = await Customer.findOne({ phoneNumber: phone });
    if (existing) {
      return res.status(409).json({ error: 'A customer with this mobile number already exists.' });
    }

    const customer = await Customer.create({
      customerId: generateUniqueId('YOS'),
      fullName,
      phoneNumber: phone,
      acceptedTerms: true,
      stamps: 0,
      rewardStatus: 'none',
      totalRewardsEarned: 0,
      totalRewardsRedeemed: 0,
      lastActivityAt: new Date(),
    });

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'ADMIN_CREATE_CUSTOMER',
      details: `Added customer ${customer.customerId} (${customer.fullName})`,
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(201).json({
      message: 'Customer registered successfully.',
      customer,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCustomerDetails(req, res, next) {
  try {
    const customer = await Customer.findOne(buildCustomerFilter(req.params.id)).lean();
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const [transactions, rewards] = await Promise.all([
      StampTransaction.find({ customerId: customer.customerId }).sort({ timestamp: -1 }).limit(30).lean(),
      Reward.find({ customerId: customer.customerId }).sort({ unlockedAt: -1 }).limit(20).lean(),
    ]);

    return res.status(200).json({ customer, transactions, rewards });
  } catch (err) {
    return next(err);
  }
}

export async function addStamp(req, res, next) {
  try {
    const pin = typeof req.body.securityPin === 'string' ? req.body.securityPin.trim() : '';
    const pinResult = await verifyOwnerPin({
      owner: req.owner,
      pin,
      ipAddress: req.ip,
      requireChangedPin: true,
      actionLabel: 'ADD_STAMP_PIN',
    });
    if (!pinResult.ok) {
      return res.status(pinResult.status).json({
        error: pinResult.message,
        code: pinResult.code,
        attemptsRemaining: pinResult.attemptsRemaining,
      });
    }

    const settings = await getStampLimitAndReward();
    const stampLimit = settings.stampLimit || 6;
    const customerFilter = buildCustomerFilter(req.params.id);

    const existing = await Customer.findOne(customerFilter);
    if (!existing) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    // Atomic conditional increment preventing stamps from exceeding stampLimit (6) or unlocked reward
    const updated = await Customer.findOneAndUpdate(
      { _id: existing._id, stamps: { $lt: stampLimit }, rewardStatus: { $ne: 'unlocked' } },
      {
        $inc: { stamps: 1 },
        $set: { lastActivityAt: new Date() },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(400).json({
        error: `Maximum ${stampLimit} stamps reached. Redeem the unlocked reward to start a new cycle.`,
      });
    }

    const previousStampCount = updated.stamps - 1;
    let finalCustomer = updated;

    if (updated.stamps >= stampLimit) {
      const unlockedDoc = await Customer.findOneAndUpdate(
        { _id: updated._id, stamps: { $gte: stampLimit }, rewardStatus: { $ne: 'unlocked' } },
        {
          $set: { rewardStatus: 'unlocked', lastActivityAt: new Date() },
          $inc: { totalRewardsEarned: 1 },
        },
        { returnDocument: 'after' }
      );
      if (unlockedDoc) {
        finalCustomer = unlockedDoc;
        await Reward.create({
          rewardId: generateUniqueId('RWD'),
          customerId: unlockedDoc.customerId,
          customerName: unlockedDoc.fullName,
          rewardName: settings.rewardName,
          rewardDescription: settings.rewardDescription,
          status: 'unlocked',
          unlockedAt: new Date(),
        });
      }
    }

    const transaction = await StampTransaction.create({
      transactionId: generateUniqueId('TXN'),
      customerId: finalCustomer.customerId,
      customerName: finalCustomer.fullName,
      ownerId: req.owner.ownerId,
      action: 'ADD_STAMP',
      previousStampCount,
      newStampCount: finalCustomer.stamps,
      note: finalCustomer.stamps >= stampLimit ? 'Reward unlocked at 6/6 stamps' : '',
      timestamp: new Date(),
    });

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'ADD_STAMP',
      details: `Added stamp for ${finalCustomer.customerId} (${previousStampCount} -> ${finalCustomer.stamps})`,
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message:
        finalCustomer.stamps >= stampLimit
          ? `Stamp added (6/${stampLimit}). Reward unlocked for ${finalCustomer.fullName}!`
          : `Stamp added (${finalCustomer.stamps}/${stampLimit}) for ${finalCustomer.fullName}.`,
      customer: finalCustomer,
      transaction,
    });
  } catch (err) {
    return next(err);
  }
}

export async function removeStamp(req, res, next) {
  try {
    const pin = typeof req.body.securityPin === 'string' ? req.body.securityPin.trim() : '';
    const pinResult = await verifyOwnerPin({
      owner: req.owner,
      pin,
      ipAddress: req.ip,
      requireChangedPin: true,
      actionLabel: 'REMOVE_STAMP_PIN',
    });
    if (!pinResult.ok) {
      return res.status(pinResult.status).json({
        error: pinResult.message,
        code: pinResult.code,
        attemptsRemaining: pinResult.attemptsRemaining,
      });
    }

    const customerFilter = buildCustomerFilter(req.params.id);
    const existing = await Customer.findOne(customerFilter);
    if (!existing) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const updated = await Customer.findOneAndUpdate(
      { _id: existing._id, stamps: { $gt: 0 } },
      {
        $inc: { stamps: -1 },
        $set: { lastActivityAt: new Date() },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(400).json({ error: 'Customer already has 0 stamps.' });
    }

    const previousStampCount = updated.stamps + 1;
    let finalCustomer = updated;

    if (updated.rewardStatus === 'unlocked' && updated.stamps < 6) {
      const cancelledReward = await Reward.findOneAndUpdate(
        { customerId: updated.customerId, status: 'unlocked' },
        { $set: { status: 'cancelled' } },
        { sort: { unlockedAt: -1 }, returnDocument: 'after' }
      );
      finalCustomer = await Customer.findOneAndUpdate(
        { _id: updated._id },
        {
          $set: { rewardStatus: 'none' },
          ...(cancelledReward && updated.totalRewardsEarned > 0
            ? { $inc: { totalRewardsEarned: -1 } }
            : {}),
        },
        { returnDocument: 'after' }
      );
    }

    const transaction = await StampTransaction.create({
      transactionId: generateUniqueId('TXN'),
      customerId: finalCustomer.customerId,
      customerName: finalCustomer.fullName,
      ownerId: req.owner.ownerId,
      action: 'REMOVE_STAMP',
      previousStampCount,
      newStampCount: finalCustomer.stamps,
      timestamp: new Date(),
    });

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'REMOVE_STAMP',
      details: `Removed stamp for ${finalCustomer.customerId} (${previousStampCount} -> ${finalCustomer.stamps})`,
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: `Stamp removed (${finalCustomer.stamps}/6) for ${finalCustomer.fullName}.`,
      customer: finalCustomer,
      transaction,
    });
  } catch (err) {
    return next(err);
  }
}

export async function resetStamps(req, res, next) {
  try {
    const pin = typeof req.body.securityPin === 'string' ? req.body.securityPin.trim() : '';
    const pinResult = await verifyOwnerPin({
      owner: req.owner,
      pin,
      ipAddress: req.ip,
      requireChangedPin: true,
      actionLabel: 'RESET_STAMPS_PIN',
    });
    if (!pinResult.ok) {
      return res.status(pinResult.status).json({
        error: pinResult.message,
        code: pinResult.code,
        attemptsRemaining: pinResult.attemptsRemaining,
      });
    }

    const existing = await Customer.findOne(buildCustomerFilter(req.params.id));
    if (!existing) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const previousStampCount = existing.stamps;
    const updated = await Customer.findOneAndUpdate(
      { _id: existing._id },
      {
        $set: {
          stamps: 0,
          rewardStatus: 'none',
          lastActivityAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    );

    let finalCustomer = updated;
    if (existing.rewardStatus === 'unlocked') {
      const cancelRes = await Reward.updateMany(
        { customerId: existing.customerId, status: 'unlocked' },
        { $set: { status: 'cancelled' } }
      );
      const cancelledCount = cancelRes.modifiedCount || 0;
      if (cancelledCount > 0 && updated.totalRewardsEarned > 0) {
        const decrement = Math.min(cancelledCount, updated.totalRewardsEarned);
        finalCustomer = await Customer.findOneAndUpdate(
          { _id: updated._id },
          { $inc: { totalRewardsEarned: -decrement } },
          { returnDocument: 'after' }
        );
      }
    }

    const transaction = await StampTransaction.create({
      transactionId: generateUniqueId('TXN'),
      customerId: updated.customerId,
      customerName: updated.fullName,
      ownerId: req.owner.ownerId,
      action: 'RESET_STAMPS',
      previousStampCount,
      newStampCount: 0,
      timestamp: new Date(),
    });

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'RESET_STAMPS',
      details: `Reset stamp card for ${updated.customerId} (${previousStampCount} -> 0)`,
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: `Stamp card reset to 0/6 for ${finalCustomer.fullName}.`,
      customer: finalCustomer,
      transaction,
    });
  } catch (err) {
    return next(err);
  }
}

export async function redeemReward(req, res, next) {
  try {
    const pin = typeof req.body.securityPin === 'string' ? req.body.securityPin.trim() : '';
    const pinResult = await verifyOwnerPin({
      owner: req.owner,
      pin,
      ipAddress: req.ip,
      requireChangedPin: true,
      actionLabel: 'REDEEM_REWARD_PIN',
    });
    if (!pinResult.ok) {
      return res.status(pinResult.status).json({
        error: pinResult.message,
        code: pinResult.code,
        attemptsRemaining: pinResult.attemptsRemaining,
      });
    }

    const settings = await getStampLimitAndReward();
    const stampLimit = settings.stampLimit || 6;
    const existing = await Customer.findOne(buildCustomerFilter(req.params.id));
    if (!existing) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    // Atomic reward eligibility check & card cycle reset
    const updated = await Customer.findOneAndUpdate(
      {
        _id: existing._id,
        stamps: { $gte: stampLimit },
        rewardStatus: 'unlocked',
      },
      {
        $set: {
          stamps: 0,
          rewardStatus: 'none',
          lastActivityAt: new Date(),
        },
        $inc: { totalRewardsRedeemed: 1 },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(400).json({
        error: 'Customer is not eligible for reward redemption. 6/6 stamps must be unlocked first.',
      });
    }

    let rewardRecord = await Reward.findOneAndUpdate(
      { customerId: updated.customerId, status: 'unlocked' },
      {
        $set: {
          status: 'redeemed',
          redeemedAt: new Date(),
          redeemedByOwnerId: req.owner.ownerId,
        },
      },
      { sort: { unlockedAt: -1 }, returnDocument: 'after' }
    );

    if (!rewardRecord) {
      rewardRecord = await Reward.create({
        rewardId: generateUniqueId('RWD'),
        customerId: updated.customerId,
        customerName: updated.fullName,
        rewardName: settings.rewardName,
        rewardDescription: settings.rewardDescription,
        status: 'redeemed',
        unlockedAt: new Date(),
        redeemedAt: new Date(),
        redeemedByOwnerId: req.owner.ownerId,
      });
    }

    const transaction = await StampTransaction.create({
      transactionId: generateUniqueId('TXN'),
      customerId: updated.customerId,
      customerName: updated.fullName,
      ownerId: req.owner.ownerId,
      action: 'REDEEM_REWARD',
      previousStampCount: stampLimit,
      newStampCount: 0,
      note: `Redeemed reward: ${rewardRecord.rewardName}`,
      timestamp: new Date(),
    });

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'REDEEM_REWARD',
      details: `Redeemed reward ${rewardRecord.rewardId} for ${updated.customerId} and started new card cycle`,
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: `Reward redeemed for ${updated.fullName}. New loyalty card cycle started (0/${stampLimit}).`,
      customer: updated,
      reward: rewardRecord,
      transaction,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getTransactions(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const action = typeof req.query.action === 'string' ? req.query.action.trim() : 'all';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const query = {};
    if (search) {
      const safePattern = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { transactionId: safePattern },
        { customerId: safePattern },
        { customerName: safePattern },
      ];
    }
    if (action && action !== 'all') {
      query.action = action;
    }
    const dateRange = parseDateRangeFilter(dateFrom, dateTo);
    if (dateRange) {
      query.timestamp = dateRange;
    }

    const [transactions, total] = await Promise.all([
      StampTransaction.find(query)
        .sort({ timestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      StampTransaction.countDocuments(query),
    ]);

    return res.status(200).json({
      transactions,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getRewards(req, res, next) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const query = {};
    if (status && status !== 'all') {
      query.status = status;
    }
    if (search) {
      const safePattern = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { rewardId: safePattern },
        { customerId: safePattern },
        { customerName: safePattern },
        { rewardName: safePattern },
      ];
    }

    const rewards = await Reward.find(query).sort({ unlockedAt: -1 }).limit(100).lean();
    return res.status(200).json({ rewards });
  } catch (err) {
    return next(err);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
    const logs = await AuditLog.find().sort({ timestamp: -1 }).limit(50).lean();
    return res.status(200).json({ logs });
  } catch (err) {
    return next(err);
  }
}
