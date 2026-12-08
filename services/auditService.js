import { AuditLog } from '../models/AuditLog.js';

export async function recordAudit({
  ownerId = 'SYSTEM',
  actorRole = 'system',
  action,
  details = '',
  ipAddress = '',
  status = 'SUCCESS',
}) {
  try {
    await AuditLog.create({
      ownerId,
      actorRole,
      action,
      details: String(details).slice(0, 300),
      ipAddress: String(ipAddress).slice(0, 80),
      status,
      timestamp: new Date(),
    });
  } catch {
    // Audit logging should not crash the primary operation if transient DB error occurs
  }
}
