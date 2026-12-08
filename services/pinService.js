import bcrypt from 'bcryptjs';
import { Owner } from '../models/Owner.js';
import { isValidPin } from './idService.js';
import { recordAudit } from './auditService.js';

const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export async function verifyOwnerPin({
  owner,
  pin,
  ipAddress = '',
  requireChangedPin = true,
  actionLabel = 'PIN_VERIFY',
}) {
  if (requireChangedPin && owner.mustChangePin) {
    await recordAudit({
      ownerId: owner.ownerId,
      actorRole: 'owner',
      action: actionLabel,
      details: 'Blocked: default PIN 0000 has not been changed yet',
      ipAddress,
      status: 'BLOCKED',
    });
    return {
      ok: false,
      status: 403,
      code: 'MUST_CHANGE_PIN',
      message: 'Please change the temporary default PIN (0000) in Security Settings before performing stamp operations.',
    };
  }

  const now = new Date();
  if (owner.pinLockedUntil && owner.pinLockedUntil > now) {
    const minutesLeft = Math.max(1, Math.ceil((owner.pinLockedUntil.getTime() - now.getTime()) / 60000));
    await recordAudit({
      ownerId: owner.ownerId,
      actorRole: 'owner',
      action: actionLabel,
      details: `Blocked: PIN locked for ${minutesLeft} more minute(s)`,
      ipAddress,
      status: 'BLOCKED',
    });
    return {
      ok: false,
      status: 423,
      code: 'PIN_LOCKED',
      message: `Security PIN is temporarily locked due to repeated failed attempts. Try again in ${minutesLeft} minute(s) or use Forgot PIN.`,
      lockedUntil: owner.pinLockedUntil,
    };
  }

  if (!isValidPin(pin)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PIN_FORMAT',
      message: 'Security PIN must be a 4-digit numeric code.',
    };
  }

  const isMatch = await bcrypt.compare(pin, owner.securityPinHash);
  if (!isMatch) {
    const nextAttempts = (owner.pinFailedAttempts || 0) + 1;
    const isLockedNow = nextAttempts >= MAX_PIN_ATTEMPTS;
    const lockUntil = isLockedNow ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000) : null;

    await Owner.updateOne(
      { _id: owner._id },
      {
        $set: {
          pinFailedAttempts: nextAttempts,
          pinLockedUntil: lockUntil,
        },
      }
    );

    await recordAudit({
      ownerId: owner.ownerId,
      actorRole: 'owner',
      action: actionLabel,
      details: isLockedNow
        ? `PIN locked after ${MAX_PIN_ATTEMPTS} failed attempts`
        : `Incorrect PIN attempt ${nextAttempts}/${MAX_PIN_ATTEMPTS}`,
      ipAddress,
      status: isLockedNow ? 'BLOCKED' : 'FAILURE',
    });

    if (isLockedNow) {
      return {
        ok: false,
        status: 423,
        code: 'PIN_LOCKED',
        message: `Maximum ${MAX_PIN_ATTEMPTS} failed PIN attempts reached. Locked for ${LOCKOUT_MINUTES} minutes.`,
        lockedUntil: lockUntil,
      };
    }

    const remaining = MAX_PIN_ATTEMPTS - nextAttempts;
    return {
      ok: false,
      status: 401,
      code: 'INVALID_PIN',
      message: `Incorrect Security PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      attemptsRemaining: remaining,
    };
  }

  if (owner.pinFailedAttempts > 0 || owner.pinLockedUntil) {
    await Owner.updateOne(
      { _id: owner._id },
      { $set: { pinFailedAttempts: 0, pinLockedUntil: null } }
    );
  }

  return { ok: true };
}
