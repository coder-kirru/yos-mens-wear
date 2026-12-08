import path from 'node:path';
import { Router } from 'express';

const router = Router();
const viewsDir = path.join(process.cwd(), 'views');

function sendView(res, fileName) {
  res.sendFile(path.join(viewsDir, fileName));
}

router.get('/', (_req, res) => sendView(res, 'index.html'));
router.get('/register', (_req, res) => sendView(res, 'customer-register.html'));
router.get('/login', (_req, res) => sendView(res, 'customer-login.html'));
router.get('/dashboard', (_req, res) => sendView(res, 'customer-dashboard.html'));

router.get('/owner/register', (_req, res) => sendView(res, 'owner-register.html'));
router.get('/owner/login', (_req, res) => sendView(res, 'owner-login.html'));
router.get('/owner/dashboard', (_req, res) => sendView(res, 'owner-dashboard.html'));
router.get('/owner/customers', (_req, res) => sendView(res, 'owner-customers.html'));
router.get('/owner/rewards', (_req, res) => sendView(res, 'owner-rewards.html'));
router.get('/owner/transactions', (_req, res) => sendView(res, 'owner-transactions.html'));
router.get('/owner/security', (_req, res) => sendView(res, 'owner-security.html'));
router.get('/owner/settings', (_req, res) => sendView(res, 'owner-settings.html'));

export default router;
