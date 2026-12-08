import { ShopSettings } from '../models/ShopSettings.js';
import { isSafeHttpUrl, normalizeWhatsAppNumber } from '../services/idService.js';
import { recordAudit } from '../services/auditService.js';

export async function getShopSettings(_req, res, next) {
  try {
    let settings = await ShopSettings.findOne({ settingsKey: 'PRIMARY' }).lean();
    if (!settings) {
      const created = await ShopSettings.create({ settingsKey: 'PRIMARY' });
      settings = created.toObject();
    }
    const normalized = {
      ...settings,
      shopName: settings.shopName || 'YOS MENS WEAR',
      tagline: settings.tagline || 'STYLE THAT DEFINES YOU',
      secondaryTagline: settings.secondaryTagline || 'PREMIUM STYLE. EVERYDAY CONFIDENCE.',
      phoneNumber: settings.phoneNumber || '+91 8880813223',
      address:
        settings.address || 'Beside Adishwar Electro World, Shahapur, Karnataka - 585223.',
      instagramUrl: settings.instagramUrl || 'https://www.instagram.com/yosmenswear/',
      whatsappNumber: settings.whatsappNumber || '918880813223',
    };
    return res.status(200).json({ settings: normalized });
  } catch (err) {
    return next(err);
  }
}

export async function updateShopSettings(req, res, next) {
  try {
    const shopName = typeof req.body.shopName === 'string' ? req.body.shopName.trim() : '';
    let instagramUrl = typeof req.body.instagramUrl === 'string' ? req.body.instagramUrl.trim() : '';
    if (instagramUrl.startsWith('@') && /^@[a-zA-Z0-9._]{1,60}$/.test(instagramUrl)) {
      instagramUrl = `https://www.instagram.com/${instagramUrl.slice(1)}/`;
    }
    const whatsappRaw = typeof req.body.whatsappNumber === 'string' ? req.body.whatsappNumber.trim() : '';
    const rewardName = typeof req.body.rewardName === 'string' ? req.body.rewardName.trim() : '';
    const rewardDescription =
      typeof req.body.rewardDescription === 'string' ? req.body.rewardDescription.trim() : '';

    if (!shopName || shopName.length > 100) {
      return res.status(400).json({ error: 'Shop name is required (max 100 characters).' });
    }
    if (instagramUrl && !isSafeHttpUrl(instagramUrl)) {
      return res.status(400).json({ error: 'Instagram URL must start with https://, http://, or @handle.' });
    }
    const whatsappNumber = normalizeWhatsAppNumber(whatsappRaw);
    if (whatsappNumber === null) {
      return res.status(400).json({
        error: 'WhatsApp number must be a valid 10-digit Indian number or international number (10-15 digits).',
      });
    }
    if (!rewardName || rewardName.length > 120) {
      return res.status(400).json({ error: 'Reward name is required (max 120 characters).' });
    }

    const updated = await ShopSettings.findOneAndUpdate(
      { settingsKey: 'PRIMARY' },
      {
        $set: {
          shopName,
          instagramUrl,
          whatsappNumber,
          rewardName,
          rewardDescription,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    await recordAudit({
      ownerId: req.owner.ownerId,
      actorRole: 'owner',
      action: 'SHOP_SETTINGS_UPDATED',
      details: `Updated shop settings for ${shopName}`,
      ipAddress: req.ip,
      status: 'SUCCESS',
    });

    return res.status(200).json({
      message: 'Shop settings saved successfully.',
      settings: updated,
    });
  } catch (err) {
    return next(err);
  }
}
