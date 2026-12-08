import { Router } from 'express';
import {
  changePinEndpoint,
  forgotPasswordOwner,
  generateRecoveryCodeEndpoint,
  getOwnerMe,
  getOwnerSetupStatus,
  loginOwner,
  logoutOwner,
  registerOwner,
  resetPinEndpoint,
  verifyPinEndpoint,
} from '../controllers/ownerController.js';
import { requireOwner } from '../middleware/auth.js';
import { authLimiter, pinLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.get('/setup-status', getOwnerSetupStatus);
router.post('/register', authLimiter, registerOwner);
router.post('/login', authLimiter, loginOwner);
router.post('/logout', logoutOwner);
router.post('/forgot-password', authLimiter, forgotPasswordOwner);

router.get('/me', requireOwner, getOwnerMe);
router.post('/recovery-code', requireOwner, pinLimiter, generateRecoveryCodeEndpoint);
router.post('/verify-pin', requireOwner, pinLimiter, verifyPinEndpoint);
router.post('/change-pin', requireOwner, pinLimiter, changePinEndpoint);
router.post('/reset-pin', requireOwner, pinLimiter, resetPinEndpoint);

export default router;
