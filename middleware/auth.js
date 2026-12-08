import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Customer } from '../models/Customer.js';
import { Owner } from '../models/Owner.js';
import { recordAudit } from '../services/auditService.js';

export const CUSTOMER_COOKIE = 'yos_customer_token';
export const OWNER_COOKIE = 'yos_owner_token';

export function signToken(payload, expiresIn = '24h') {
  return jwt.sign(payload, env.jwtSecret, { expiresIn });
}

export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

export function getCookieOptions(req, maxAgeMs) {
  const isHttps = Boolean(
    req.secure ||
    req.get('x-forwarded-proto') === 'https'
  );

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function getClearCookieOptions(req) {
  const isHttps = Boolean(
    req.secure ||
    req.get('x-forwarded-proto') === 'https'
  );
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  };
}

function extractBearerToken(req) {
  const auth = req.get('Authorization');
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

export async function requireCustomer(req, res, next) {
  try {
    const token = req.cookies?.[CUSTOMER_COOKIE] || extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const decoded = verifyToken(token);
    if (!decoded || decoded.role !== 'customer' || !decoded.customerId) {
      return res.status(403).json({ error: 'Access denied. Customer account required.' });
    }

    const customer = await Customer.findOne({ customerId: decoded.customerId });
    if (!customer) {
      return res.status(401).json({ error: 'Customer session is invalid or expired.' });
    }

    req.customer = customer;
    req.auth = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

export async function requireOwner(req, res, next) {
  try {
    const token = req.cookies?.[OWNER_COOKIE] || extractBearerToken(req);
    const customerToken = req.cookies?.[CUSTOMER_COOKIE];

    if (!token) {
      if (customerToken) {
        await recordAudit({
          ownerId: 'UNKNOWN',
          actorRole: 'customer',
          action: 'UNAUTHORIZED_ADMIN_ACCESS',
          details: `Customer attempted to access protected owner route ${req.method} ${req.originalUrl}`,
          ipAddress: req.ip,
          status: 'BLOCKED',
        });
        return res.status(403).json({ error: 'Forbidden. Customers cannot access owner functions.' });
      }
      return res.status(401).json({ error: 'Owner authentication required.' });
    }

    const decoded = verifyToken(token);
    if (!decoded || decoded.role !== 'owner' || !decoded.ownerId) {
      await recordAudit({
        ownerId: decoded?.customerId || 'UNKNOWN',
        actorRole: decoded?.role || 'unknown',
        action: 'UNAUTHORIZED_ADMIN_ACCESS',
        details: `Non-owner attempted to access ${req.method} ${req.originalUrl}`,
        ipAddress: req.ip,
        status: 'BLOCKED',
      });
      return res.status(403).json({ error: 'Forbidden. Owner authorization required.' });
    }

    const owner = await Owner.findOne({ ownerId: decoded.ownerId, role: 'owner' });
    if (!owner) {
      return res.status(401).json({ error: 'Owner session is invalid or expired.' });
    }

    const currentSessionVersion = owner.sessionVersion ?? 1;
    if (decoded.sessionVersion !== undefined && decoded.sessionVersion !== currentSessionVersion) {
      return res.status(401).json({ error: 'Owner session expired after credential reset. Please log in again.' });
    }

    req.owner = owner;
    req.auth = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Owner session expired. Please log in again.' });
  }
}

export async function getAuthSessionStatus(req, res) {
  let customerAuthenticated = false;
  let ownerAuthenticated = false;

  try {
    const customerToken = req.cookies?.[CUSTOMER_COOKIE];
    if (customerToken) {
      const decoded = verifyToken(customerToken);
      if (decoded?.role === 'customer' && decoded.customerId) {
        const exists = await Customer.exists({ customerId: decoded.customerId });
        customerAuthenticated = Boolean(exists);
      }
    }
  } catch {
    customerAuthenticated = false;
  }

  try {
    const ownerToken = req.cookies?.[OWNER_COOKIE];
    if (ownerToken) {
      const decoded = verifyToken(ownerToken);
      if (decoded?.role === 'owner' && decoded.ownerId) {
        const owner = await Owner.findOne({ ownerId: decoded.ownerId, role: 'owner' })
          .select('sessionVersion')
          .lean();
        const currentSessionVersion = owner?.sessionVersion ?? 1;
        if (
          owner &&
          (decoded.sessionVersion === undefined || decoded.sessionVersion === currentSessionVersion)
        ) {
          ownerAuthenticated = true;
        }
      }
    }
  } catch {
    ownerAuthenticated = false;
  }

  return res.status(200).json({ customerAuthenticated, ownerAuthenticated });
}
