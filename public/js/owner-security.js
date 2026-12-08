import {
  apiFetch,
  escapeHtml,
  formatDateTime,
  showToast,
  wirePasswordToggles,
} from './common.js?v=20261208';
import { initAdminShell } from './admin-common.js?v=20261208';

async function loadAuditLogs() {
  const tbody = document.getElementById('audit-logs-body');
  try {
    const data = await apiFetch('/api/admin/audit-logs');
    if (!data.logs.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-muted">No security events logged yet.</td></tr>';
      return;
    }
    tbody.innerHTML = data.logs
      .slice(0, 20)
      .map(
        (log) => `
        <tr>
          <td>${escapeHtml(log.action)}</td>
          <td class="text-muted">${escapeHtml(log.details || '—')}</td>
          <td>${escapeHtml(log.status)}</td>
          <td class="tabular-nums text-muted">${escapeHtml(formatDateTime(log.timestamp))}</td>
        </tr>
      `
      )
      .join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function init() {
  wirePasswordToggles();
  const owner = await initAdminShell('security');
  if (!owner) return;

  const changePinForm = document.getElementById('change-pin-form');
  const changePinMsg = document.getElementById('change-pin-msg');
  const resetPinForm = document.getElementById('reset-pin-form');
  const resetMsg = document.getElementById('reset-pin-msg');
  const resetRecoveryDisplay = document.getElementById('reset-pin-recovery-display');
  const recoveryGenForm = document.getElementById('generate-recovery-form');
  const recoveryGenMsg = document.getElementById('recovery-gen-msg');
  const recoveryGenDisplay = document.getElementById('recovery-gen-display');

  changePinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    changePinMsg.classList.add('hidden');

    const currentPin = document.getElementById('currentPin').value.trim();
    const newPin = document.getElementById('newPin').value.trim();
    const confirmNewPin = document.getElementById('confirmNewPin').value.trim();
    const btn = document.getElementById('change-pin-btn');
    btn.disabled = true;

    try {
      const res = await apiFetch('/api/owner/change-pin', {
        method: 'POST',
        body: JSON.stringify({ currentPin, newPin, confirmNewPin }),
      });
      changePinForm.reset();
      document.getElementById('pin-warning-banner')?.classList.add('hidden');
      changePinMsg.className = 'alert-box alert-success';
      changePinMsg.textContent = res.message;
      changePinMsg.classList.remove('hidden');
      showToast(res.message, 'success');
      await loadAuditLogs();
    } catch (err) {
      changePinMsg.className = 'alert-box alert-error';
      changePinMsg.textContent = err.message;
      changePinMsg.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  resetPinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    resetMsg.classList.add('hidden');
    resetRecoveryDisplay.classList.add('hidden');

    const password = document.getElementById('resetPinPassword').value;
    const recoveryCode = document.getElementById('resetPinRecoveryCode').value.trim();
    const newPin = document.getElementById('resetNewPin').value.trim();
    const confirmNewPin = document.getElementById('resetConfirmNewPin').value.trim();
    const btn = document.getElementById('reset-pin-btn');
    btn.disabled = true;

    try {
      const res = await apiFetch('/api/owner/reset-pin', {
        method: 'POST',
        body: JSON.stringify({
          password,
          recoveryCode,
          newPin,
          confirmNewPin,
        }),
      });
      resetPinForm.reset();
      document.getElementById('pin-warning-banner')?.classList.add('hidden');
      resetMsg.className = 'alert-box alert-success';
      resetMsg.textContent = res.message;
      resetMsg.classList.remove('hidden');
      if (res.recoveryCode) {
        resetRecoveryDisplay.innerHTML = `<strong>New Recovery Code:</strong> <span class="font-mono gold-text">${escapeHtml(res.recoveryCode)}</span>`;
        resetRecoveryDisplay.classList.remove('hidden');
      }
      showToast(res.message, 'success');
      await loadAuditLogs();
    } catch (err) {
      resetMsg.className = 'alert-box alert-error';
      resetMsg.textContent = err.message;
      resetMsg.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  recoveryGenForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    recoveryGenMsg.classList.add('hidden');
    recoveryGenDisplay.classList.add('hidden');

    const password = document.getElementById('recoveryGenPassword').value;
    const btn = document.getElementById('generate-recovery-btn');
    btn.disabled = true;

    try {
      const res = await apiFetch('/api/owner/recovery-code', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      recoveryGenForm.reset();
      recoveryGenMsg.className = 'alert-box alert-success';
      recoveryGenMsg.textContent = res.message;
      recoveryGenMsg.classList.remove('hidden');
      recoveryGenDisplay.innerHTML = `<strong>Your New Recovery Code:</strong> <span class="font-mono gold-text" style="font-size:1.05rem;">${escapeHtml(res.recoveryCode)}</span>`;
      recoveryGenDisplay.classList.remove('hidden');
      showToast('New Recovery Code generated.', 'success');
      await loadAuditLogs();
    } catch (err) {
      recoveryGenMsg.className = 'alert-box alert-error';
      recoveryGenMsg.textContent = err.message;
      recoveryGenMsg.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  await loadAuditLogs();
}

init();
