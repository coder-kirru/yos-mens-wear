import { apiFetch, initSocialWidgets, showToast } from './common.js?v=20261208';
import { initAdminShell } from './admin-common.js?v=20261208';

function refreshPreview(settings) {
  const previewCard = document.getElementById('settings-preview-box');
  if (!previewCard) return;

  document.getElementById('preview-shop-name').textContent = settings.shopName || 'YOS MENS WEAR';
  document.getElementById('preview-reward-name').textContent =
    settings.rewardName || 'Complimentary Tailored Privilege';
  document.getElementById('preview-reward-desc').textContent = settings.rewardDescription || '';

  const igPreview = document.getElementById('preview-instagram-status');
  const waPreview = document.getElementById('preview-whatsapp-status');
  igPreview.textContent = settings.instagramUrl || 'Not configured yet';
  waPreview.textContent = settings.whatsappNumber
    ? `+${settings.whatsappNumber}`
    : 'Not configured yet';

  initSocialWidgets(settings);
}

async function init() {
  const owner = await initAdminShell('settings');
  if (!owner) return;

  const form = document.getElementById('shop-settings-form');
  const msgBox = document.getElementById('settings-msg');

  try {
    const { settings } = await apiFetch('/api/shop/settings');
    document.getElementById('settingShopName').value = settings.shopName || 'YOS MENS WEAR';
    document.getElementById('settingRewardName').value = settings.rewardName || '';
    document.getElementById('settingRewardDesc').value = settings.rewardDescription || '';
    document.getElementById('settingInstagramUrl').value = settings.instagramUrl || '';
    document.getElementById('settingWhatsappNumber').value = settings.whatsappNumber || '';
    refreshPreview(settings);
  } catch (err) {
    showToast(err.message, 'error');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msgBox.classList.add('hidden');
    const saveBtn = document.getElementById('save-settings-btn');
    saveBtn.disabled = true;

    const payload = {
      shopName: document.getElementById('settingShopName').value.trim(),
      rewardName: document.getElementById('settingRewardName').value.trim(),
      rewardDescription: document.getElementById('settingRewardDesc').value.trim(),
      instagramUrl: document.getElementById('settingInstagramUrl').value.trim(),
      whatsappNumber: document.getElementById('settingWhatsappNumber').value.trim(),
    };

    try {
      const res = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      refreshPreview(res.settings);
      msgBox.className = 'alert-box alert-success';
      msgBox.textContent = res.message;
      msgBox.classList.remove('hidden');
      showToast(res.message, 'success');
    } catch (err) {
      msgBox.className = 'alert-box alert-error';
      msgBox.textContent = err.message;
      msgBox.classList.remove('hidden');
    } finally {
      saveBtn.disabled = false;
    }
  });
}

init();
