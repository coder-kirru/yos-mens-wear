import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    ownerId: {
      type: String,
      default: 'SYSTEM',
      index: true,
    },
    actorRole: {
      type: String,
      default: 'system',
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    details: {
      type: String,
      default: '',
      maxlength: 300,
    },
    ipAddress: {
      type: String,
      default: '',
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    status: {
      type: String,
      enum: ['SUCCESS', 'FAILURE', 'BLOCKED'],
      required: true,
    },
  },
  {
    collection: 'auditlogs',
  }
);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
