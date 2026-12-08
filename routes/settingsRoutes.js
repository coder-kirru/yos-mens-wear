import { Router } from 'express';
import { getShopSettings } from '../controllers/settingsController.js';

const router = Router();

router.get('/settings', getShopSettings);

export default router;
