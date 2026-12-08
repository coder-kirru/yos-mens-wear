const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function csrfProtection(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const requestedWith = req.get('X-Requested-With');
  if (requestedWith === 'YOS-Loyalty-Client') {
    return next();
  }

  const origin = req.get('Origin');
  const host = req.get('X-Forwarded-Host') || req.get('Host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        return next();
      }
    } catch {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
  }

  return res.status(403).json({
    error: 'Cross-site request verification failed.',
  });
}
