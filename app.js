import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { connectDatabase, getDatabaseStatus } from './config/db.js';
import { sanitizeInputs } from './middleware/sanitize.js';
import { csrfProtection } from './middleware/csrf.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import { errorHandler } from './middleware/errorHandler.js';
import { getAuthSessionStatus } from './middleware/auth.js';
import customerRoutes from './routes/customerRoutes.js';
import ownerRoutes from './routes/ownerRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import pageRoutes from './routes/pageRoutes.js';

export function createApp() {
  const app = express();
  const rootDir = process.cwd();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          mediaSrc: ["'self'"],
          connectSrc: ["'self'"],
          frameAncestors: null,
          ...(env.isProduction ? {} : { upgradeInsecureRequests: null }),
        },
      },
    })
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser(env.cookieSecret));
  app.use(sanitizeInputs);

  // Static assets & Font Awesome
  app.use(
    '/vendor/fontawesome',
    express.static(path.join(rootDir, 'node_modules', '@fortawesome', 'fontawesome-free'), {
      maxAge: '7d',
    })
  );
  app.use(
    express.static(path.join(rootDir, 'public'), {
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (/\.(js|css|html)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.use(
    '/src/assets/images',
    express.static(path.join(rootDir, 'src', 'assets', 'images'), { maxAge: '1h' })
  );

  app.get('/api/health', (_req, res) => {
    const db = getDatabaseStatus();
    res.status(200).json({ status: 'ok', brand: 'YOS MENS WEAR', database: db.mode });
  });

  // API rate limiting & CSRF verification
  app.use('/api', apiLimiter);
  app.use('/api', csrfProtection);

  app.use('/api', async (_req, _res, next) => {
    try {
      await connectDatabase();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/auth/session', getAuthSessionStatus);

  // REST API routes
  app.use('/api/customers', customerRoutes);
  app.use('/api/owner', ownerRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/shop', settingsRoutes);

  // HTML page routes
  app.use('/', pageRoutes);

  // 404 handler for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Redirect unknown browser routes cleanly to home
  app.use((_req, res) => {
    res.status(404).sendFile(path.join(rootDir, 'views', 'index.html'));
  });

  app.use(errorHandler);

  return app;
}
