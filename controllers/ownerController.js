import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Owner } from '../models/Owner.js';
import { ShopSettings } from '../models/ShopSettings.js';
import { env } from '../config/env.js';
import {
  generateUniqueId,
  isValidEmail,
  isValidPin,
  normalizeIndianPhone,
} from '../services/idService.js';
import { verifyOwnerPin } from '../services/pinService.js';
import { recordAudit } from '../services/auditService.js';
import {
  OWNER_COOKIE,
  getClearCookieOptions,
  getCookieOptions,
  signToken,
} from '../middleware/auth.js';

const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MINUTES = 15;

function safeEqualStrings(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createRecoveryCode() {
  const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `YOS-${part1}-${part2}`;
}

async function verifyOwnerRecoveryCredential(owner, recoveryCode) {
  const candidate = typeof recoveryCode === 'string' ? recoveryCode.trim().toUpperCase() : '';
  if (!candidate) return false;

  if (owner.recoveryCodeHash) {
    return bcrypt.compare(candidate, owner.recoveryCodeHash);
  }

  if (env.ownerSetupToken) {
    return safeEqualStrings(recoveryCode.trim(), env.ownerSetupToken);
  }

  return false;
}

export async function getOwnerSetupStatus(_req, res, next) {
  try {
    const count = await Owner.countDocuments();
    return res.status(200).json({
      ownerExists: count > 0,
      setupTokenRequired: Boolean(env.ownerSetupToken),
    });
  } catch (err) {
    return next(err);
  }
}

export async function registerOwner(req, res, next) {
  try {
    const ownerCount = await Owner.countDocuments();
    if (ownerCount > 0) {
      await recordAudit({
        ownerId: 'SYSTEM',
        actorRole: 'anonymous',
        action: 'OWNER_REGISTER_BLOCKED',
        details: 'Attempted owner registration after initial owner already exists',
        ipAddress: req.ip,
        status: 'BLOCKED',
      });
      return res.status(403).json({
        error: 'Public owner registration is disabled. An authorized owner account already exists.',
      });
    }

    if (env.ownerSetupToken) {
      const providedToken = typeof req.body.setupToken === 'string' ? req.body.setupToken.trim() : '';
      if (!providedToken || !safeEqualStrings(providedToken, env.ownerSetupToken)) {
        await recordAudit({
          ownerId: 'SYSTEM',
          actorRole: 'anonymous',
          action: 'OWNER_REGISTER_INVALID_TOKEN',
          details: 'Invalid setup token supplied during owner registration',
          ipAddress: req.ip,
          status: 'BLOCKED',
        });
        return res.status(403).json({ error: 'Invalid private owner setup token.' });
      }
    }

    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const shopName =
      typeof req.body.shopName === 'string' && req.body.shopName.trim()
        ? req.body.shopName.trim()
        : 'YOS MENS WEAR';
    const phone = normalizeIndianPhone(req.body.phoneNumber);
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (fullName.length < 2 || fullName.length > 80) {
      return res.status(400).json({ error: 'Please enter the owner full name (2-80 characters).' });
    }
    if (!phone) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Password and confirm password do not match.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    // Initial default setup PIN: 0000 (temporary; must be changed before stamp operations)
    const securityPinHash = await bcrypt.hash('0000', 10);
    const recoveryCode = createRecoveryCode();
    const recoveryCodeHash = await bcrypt.hash(recoveryCode, 10);

    const owner = await Owner.create({
      ownerId: generateUniqueId('OWN'),
      fullName,
      shopName,
      email,
      phoneNumber: phone,
      passwordHash,
      securityPinHash,
      recoveryCodeHash,
      mustChangePin: true,
      pinVersion: 1,
      role: 'owner',
    });

    await ShopSettings.findOneAndUpdate(
      { settingsKey: 'PRIMARY' },
      { $setOnInsert: { settingsKey: 'PRIMARY' }, $set: { shopName } },
      { upsert: true, returnDocument: 'after' }
    );

    const token = signToken(
      {
        role: 'owner',
        ownerId: owner.ownerId,
        pinVersion: owner.pinVersion,
        sessionVersion: owner.sessionVersion ?? 1,
      },
      '24h'
    );
    res.cookie(OWNER_COOKIE, token, getCookieOptions(req, 24 * 60 * 60 * 1000));

    await recordAudit({
      ownerId: owner.ownerId,
      actorRole: 'owner',
      action: 'OWNER_REGISTERED',
      details: `Initial owner account created for ${shopName}`,
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(201).json({
      message:
        'Owner account created. Save your Recovery Code securely and change your temporary PIN (0000) in Security Settings.',
      recoveryCode,
      owner: {
        ownerId: owner.ownerId,
        fullName: owner.fullName,
        shopName: owner.shopName,
        email: owner.email,
        phoneNumber: owner.phoneNumber,
        mustChangePin: owner.mustChangePin,
        role: owner.role,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function loginOwner(req, res, next) {
  try {
    const identifierRaw = typeof req.body.identifier === 'string' ? req.body.identifier.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const rememberMe = Boolean(req.body.rememberMe);

    if (!identifierRaw || !password) {
      return res.status(400).json({ error: 'Registered email or mobile number and password are required.' });
    }

    const phone = normalizeIndianPhone(identifierRaw);
    const query = phone
      ? { phoneNumber: phone }
      : { email: identifierRaw.toLowerCase() };

    const owner = await Owner.findOne(query);
    if (!owner) {
      return res.status(401).json({ error: 'Invalid owner credentials.' });
    }

    const now = new Date();
    if (owner.loginLockedUntil && owner.loginLockedUntil > now) {
      const minutesLeft = Math.max(1, Math.ceil((owner.loginLockedUntil.getTime() - now.getTime()) / 60000));
      return res.status(423).json({
        error: `Owner login temporarily locked. Try again in ${minutesLeft} minute(s) or recover your password.`,
      });
    }

    const isMatch = await bcrypt.compare(password, owner.passwordHash);
    if (!isMatch) {
      const nextAttempts = (owner.loginFailedAttempts || 0) + 1;
      const lockedNow = nextAttempts >= MAX_LOGIN_ATTEMPTS;
      await Owner.updateOne(
        { _id: owner._id },
        {
          $set: {
            loginFailedAttempts: nextAttempts,
            loginLockedUntil: lockedNow
              ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60 * 1000)
              : null,
          },
        }
      );

      await recordAudit({
        ownerId: owner.ownerId,
        actorRole: 'owner',
        action: 'OWNER_LOGIN_FAILED',
        details: lockedNow ? 'Owner login locked after 5 failed attempts' : 'Invalid password',
        ipAddress: req.ip,
        status: lockedNow ? 'BLOCKED' : 'FAILURE',
      });

      return res.status(401).json({
        error: lockedNow
          ? `Too many failed attempts. Account locked for ${LOGIN_LOCK_MINUTES} minutes.`
          : `Invalid owner credentials. ${MAX_LOGIN_ATTEMPTS - nextAttempts} attempts remaining.`,
      });
    }

    await Owner.updateOne(
      { _id: owner._id },
      { $set: { loginFailedAttempts: 0, loginLockedUntil: null } }
    );

    const maxAgeMs = rememberMe ? 14 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const token = signToken(
      {
        role: 'owner',
        ownerId: owner.ownerId,
        pinVersion: owner.pinVersion,
        sessionVersion: owner.sessionVersion ?? 1,
      },
      rememberMe ? '14d' : '24h'
    );
    res.cookie(OWNER_COOKIE, token, getCookieOptions(req, maxAgeMs));

    await recordAudit({
      ownerId: owner.ownerId,
      actorRole: 'owner',
      action: 'OWNER_LOGIN',
      details: 'Owner signed in',
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: 'Owner login successful.',
      owner: {
        ownerId: owner.ownerId,
        fullName: owner.fullName,
        shopName: owner.shopName,
        email: owner.email,
        phoneNumber: owner.phoneNumber,
        mustChangePin: owner.mustChangePin,
        hasRecoveryCode: Boolean(owner.recoveryCodeHash),
        role: owner.role,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function logoutOwner(req, res) {
  res.clearCookie(OWNER_COOKIE, getClearCookieOptions(req));
  return res.status(200).json({ message: 'Owner logged out successfully.' });
}

export async function getOwnerMe(req, res) {
  const owner = req.owner;
  return res.status(200).json({
    owner: {
      ownerId: owner.ownerId,
      fullName: owner.fullName,
      shopName: owner.shopName,
      email: owner.email,
      phoneNumber: owner.phoneNumber,
      mustChangePin: owner.mustChangePin,
      hasRecoveryCode: Boolean(owner.recoveryCodeHash),
      role: owner.role,
      createdAt: owner.createdAt,
    },
  });
}

export async function forgotPasswordOwner(req, res, next) {
  try {
    const identifierRaw = typeof req.body.identifier === 'string' ? req.body.identifier.trim() : '';
    const recoveryCode = typeof req.body.recoveryCode === 'string' ? req.body.recoveryCode.trim() : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword = typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!identifierRaw || !recoveryCode) {
      return res.status(400).json({ error: 'Registered email or mobile number and recovery code are required.' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New password and confirm password do not match.' });
    }

    const phone = normalizeIndianPhone(identifierRaw);
    const owner = await Owner.findOne(
      phone ? { phoneNumber: phone } : { email: identifierRaw.toLowerCase() }
    );

    if (!owner) {
      return res.status(401).json({ error: 'Invalid owner credentials or recovery code.' });
    }

    const now = new Date();
    if (owner.loginLockedUntil && owner.loginLockedUntil > now) {
      const minutesLeft = Math.max(1, Math.ceil((owner.loginLockedUntil.getTime() - now.getTime()) / 60000));
      return res.status(423).json({
        error: `Account recovery temporarily locked. Try again in ${minutesLeft} minute(s).`,
      });
    }

    const recoveryValid = await verifyOwnerRecoveryCredential(owner, recoveryCode);
    if (!recoveryValid) {
      const nextAttempts = (owner.loginFailedAttempts || 0) + 1;
      const lockedNow = nextAttempts >= MAX_LOGIN_ATTEMPTS;
      await Owner.updateOne(
        { _id: owner._id },
        {
          $set: {
            loginFailedAttempts: nextAttempts,
            loginLockedUntil: lockedNow
              ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60 * 1000)
              : null,
          },
        }
      );

      await recordAudit({
        ownerId: owner.ownerId,
        actorRole: 'owner',
        action: 'OWNER_PASSWORD_RECOVERY_FAILED',
        details: lockedNow
          ? 'Owner recovery locked after repeated invalid recovery codes'
          : 'Invalid recovery code supplied during password reset',
        ipAddress: req.ip,
        status: lockedNow ? 'BLOCKED' : 'FAILURE',
      });
      return res.status(lockedNow ? 423 : 401).json({
        error: lockedNow
          ? `Too many failed recovery attempts. Account locked for ${LOGIN_LOCK_MINUTES} minutes.`
          : 'Invalid owner credentials or recovery code.',
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const nextRecoveryCode = createRecoveryCode();
    const nextRecoveryCodeHash = await bcrypt.hash(nextRecoveryCode, 10);

    await Owner.updateOne(
      { _id: owner._id },
      {
        $set: {
          passwordHash,
          recoveryCodeHash: nextRecoveryCodeHash,
          loginFailedAttempts: 0,
          loginLockedUntil: null,
        },
        $inc: { sessionVersion: 1 },
      }
    );

    await recordAudit({
      ownerId: owner.ownerId,
      actorRole: 'owner',
      action: 'OWNER_PASSWORD_RESET',
      details: 'Owner password recovered and recovery code rotated',
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: 'Password updated successfully. Save your new Recovery Code and log in.',
      recoveryCode: nextRecoveryCode,
    });
  } catch (err) {
    return next(err);
  }
}

export async function generateRecoveryCodeEndpoint(req, res, next) {
  try {
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!password) {
      return res.status(400).json({ error: 'Owner account password is required.' });
    }

    const passwordValid = await bcrypt.compare(password, req.owner.passwordHash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Incorrect owner account password.' });
    }

    const recoveryCode = createRecoveryCode();
    const recoveryCodeHash = await bcrypt.hash(recoveryCode, 10);

    await Owner.updateOne(
      { _id: req.owner._id },
      { $set: { recoveryCodeHash } }
    );

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'RECOVERY_CODE_GENERATED',
      details: 'Owner generated a new security recovery code',
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: 'New Recovery Code generated. Store it securely offline.',
      recoveryCode,
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyPinEndpoint(req, res, next) {
  try {
    const pin = typeof req.body.pin === 'string' ? req.body.pin.trim() : '';
    const result = await verifyOwnerPin({
      owner: req.owner,
      pin,
      ipAddress: req.ip,
      requireChangedPin: false,
      actionLabel: 'PIN_VERIFY',
    });

    if (!result.ok) {
      return res.status(result.status).json({
        error: result.message,
        code: result.code,
        attemptsRemaining: result.attemptsRemaining,
      });
    }

    return res.status(200).json({
      valid: true,
      mustChangePin: req.owner.mustChangePin,
    });
  } catch (err) {
    return next(err);
  }
}

export async function changePinEndpoint(req, res, next) {
  try {
    const currentPin = typeof req.body.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const newPin = typeof req.body.newPin === 'string' ? req.body.newPin.trim() : '';
    const confirmNewPin = typeof req.body.confirmNewPin === 'string' ? req.body.confirmNewPin.trim() : '';

    const pinCheck = await verifyOwnerPin({
      owner: req.owner,
      pin: currentPin,
      ipAddress: req.ip,
      requireChangedPin: false,
      actionLabel: 'PIN_CHANGE_AUTH',
    });

    if (!pinCheck.ok) {
      return res.status(pinCheck.status).json({
        error: pinCheck.message,
        code: pinCheck.code,
        attemptsRemaining: pinCheck.attemptsRemaining,
      });
    }

    if (!isValidPin(newPin)) {
      return res.status(400).json({ error: 'New PIN must be a 4-digit numeric code.' });
    }
    if (newPin === '0000') {
      return res.status(400).json({ error: 'Temporary PIN 0000 cannot be used as your permanent PIN.' });
    }
    if (newPin !== confirmNewPin) {
      return res.status(400).json({ error: 'New PIN and confirmation PIN do not match.' });
    }

    const securityPinHash = await bcrypt.hash(newPin, 10);
    await Owner.updateOne(
      { _id: req.owner._id },
      {
        $set: {
          securityPinHash,
          mustChangePin: false,
          pinFailedAttempts: 0,
          pinLockedUntil: null,
        },
        $inc: { pinVersion: 1 },
      }
    );

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'PIN_CHANGED',
      details: 'Owner changed Security PIN',
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: 'Security PIN updated successfully.',
      mustChangePin: false,
    });
  } catch (err) {
    return next(err);
  }
}

export async function resetPinEndpoint(req, res, next) {
  try {
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const recoveryCode = typeof req.body.recoveryCode === 'string' ? req.body.recoveryCode.trim() : '';
    const newPin = typeof req.body.newPin === 'string' ? req.body.newPin.trim() : '';
    const confirmNewPin = typeof req.body.confirmNewPin === 'string' ? req.body.confirmNewPin.trim() : '';

    if (!password || !recoveryCode) {
      return res.status(400).json({
        error: 'Owner account password and Recovery Code are required to reset your Security PIN.',
      });
    }

    const passwordValid = await bcrypt.compare(password, req.owner.passwordHash);
    if (!passwordValid) {
      await recordAudit({
        ownerId: req.owner.ownerId,
        actorRole: 'owner',
        action: 'PIN_RESET_FAILED_AUTH',
        details: 'Incorrect account password during PIN reset',
        ipAddress: req.ip,
        status: 'FAILURE',
      });
      return res.status(401).json({ error: 'Incorrect owner account password.' });
    }

    const recoveryValid = await verifyOwnerRecoveryCredential(req.owner, recoveryCode);
    if (!recoveryValid) {
      await recordAudit({
        ownerId: req.owner.ownerId,
        actorRole: 'owner',
        action: 'PIN_RESET_INVALID_RECOVERY',
        details: 'Incorrect recovery code during PIN reset',
        ipAddress: req.ip,
        status: 'FAILURE',
      });
      return res.status(401).json({ error: 'Invalid Recovery Code.' });
    }

    if (!isValidPin(newPin)) {
      return res.status(400).json({ error: 'New PIN must be a 4-digit numeric code.' });
    }
    if (newPin === '0000') {
      return res.status(400).json({ error: 'PIN 0000 is reserved as a temporary default and cannot be reused.' });
    }
    if (newPin !== confirmNewPin) {
      return res.status(400).json({ error: 'New PIN and confirm PIN do not match.' });
    }

    const securityPinHash = await bcrypt.hash(newPin, 10);
    const nextRecoveryCode = createRecoveryCode();
    const nextRecoveryCodeHash = await bcrypt.hash(nextRecoveryCode, 10);

    await Owner.updateOne(
      { _id: req.owner._id },
      {
        $set: {
          securityPinHash,
          recoveryCodeHash: nextRecoveryCodeHash,
          mustChangePin: false,
          pinFailedAttempts: 0,
          pinLockedUntil: null,
        },
        $inc: { pinVersion: 1 },
      }
    );

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'PIN_RESET',
      details: 'Owner reset Security PIN with password and recovery code',
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: 'Security PIN reset successfully. Save your newly rotated Recovery Code.',
      recoveryCode: nextRecoveryCode,
      mustChangePin: false,
    });
  } catch (err) {
    return next(err);
  }
}
