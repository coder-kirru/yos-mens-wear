import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

// Generate ephemeral in-memory signing secrets if env vars are not set
const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_COOKIE_SECRET = crypto.randomBytes(32).toString('hex');

export const env = {
  get port() {
    return Number(process.env.PORT) || 3000;
  },
  get nodeEnv() {
    return process.env.NODE_ENV || 'development';
  },
  get isProduction() {
    return process.env.NODE_ENV === 'production';
  },
  get appUrl() {
    return process.env.APP_URL || 'http://localhost:3000';
  },
  get mongodbUrl() {
    return (process.env.MONGODB_URL || process.env.MONGODB_URI || '').trim();
  },
  get jwtSecret() {
    return (process.env.JWT_SECRET || '').trim() || EPHEMERAL_JWT_SECRET;
  },
  get cookieSecret() {
    return (process.env.COOKIE_SECRET || '').trim() || EPHEMERAL_COOKIE_SECRET;
  },
  get ownerSetupToken() {
    return (process.env.OWNER_SETUP_TOKEN || '').trim();
  },
};
