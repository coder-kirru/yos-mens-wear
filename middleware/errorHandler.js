import { env } from '../config/env.js';

export function errorHandler(err, _req, res, _next) {
  if (err && err.code === 11000) {
    return res.status(409).json({
      error: 'A record with this identifier or mobile number already exists.',
    });
  }

  if (err && err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Invalid input data.';
    return res.status(400).json({ error: firstMsg });
  }

  const status = err?.status || 500;
  const message =
    status >= 500 && env.isProduction
      ? 'An internal server error occurred.'
      : err?.message || 'An unexpected error occurred.';

  return res.status(status).json({ error: message });
}
