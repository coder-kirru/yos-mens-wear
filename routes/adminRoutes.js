import { Router } from 'express';
import {
  addStamp,
  createCustomerByOwner,
  getAuditLogs,
  getCustomerDetails,
  getDashboardOverview,
  getRewards,
  getTransactions,
  listCustomers,
  redeemReward,
  removeStamp,
  resetStamps,
} from '../controllers/adminController.js';
import { updateShopSettings } from '../controllers/settingsController.js';
import { requireOwner } from '../middleware/auth.js';
import { pinLimiter } from '../middleware/rateLimiters.js';

const router = Router();

// Strictly protect all admin APIs with owner authentication and role verification
router.use(requireOwner);

router.get('/dashboard', getDashboardOverview);
router.get('/customers', listCustomers);
router.post('/customers', createCustomerByOwner);
router.get('/customers/:id', getCustomerDetails);

router.post('/customers/:id/add-stamp', pinLimiter, addStamp);
router.post('/customers/:id/remove-stamp', pinLimiter, removeStamp);
router.post('/customers/:id/reset-stamps', pinLimiter, resetStamps);
router.post('/customers/:id/redeem-reward', pinLimiter, redeemReward);

router.put('/settings', updateShopSettings);
router.get('/transactions', getTransactions);
router.get('/rewards', getRewards);
router.get('/audit-logs', getAuditLogs);

export default router;
