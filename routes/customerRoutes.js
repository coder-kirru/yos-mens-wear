import { Router } from 'express';
import {
  getCustomerMe,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
} from '../controllers/customerController.js';
import { requireCustomer } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.post('/register', authLimiter, registerCustomer);
router.post('/login', authLimiter, loginCustomer);
router.get('/me', requireCustomer, getCustomerMe);
router.post('/logout', logoutCustomer);

export default router;
