import { apiFetch, showToast, wireIndianPhoneInput, wirePasswordToggles } from './common.js?v=20261208';

async function init() {
  wirePasswordToggles();
  wireIndianPhoneInput(document.getElementById('ownerPhone'));

  const statusLoader = document.getElementById('owner-setup-loader');
  const regForm = document.getElementById('owner-register-form');
  const lockedNotice = document.getElementById('owner-registration-locked');
  const tokenGroup = document.getElementById('setup-token-group');
  const errorBox = document.getElementById('owner-reg-error');
  const recoveryBox = document.getElementById('recovery-code-box');
  const recoveryCodeEl = document.getElementById('generated-recovery-code');
  const copyBtn = document.getElementById('copy-recovery-code-btn');

  try {
    const status = await apiFetch('/api/owner/setup-status');
    statusLoader.classList.add('hidden');

    if (status.ownerExists) {
      lockedNotice.classList.remove('hidden');
      return;
    }

    regForm.classList.remove('hidden');
    if (status.setupTokenRequired) {
      tokenGroup.classList.remove('hidden');
      document.getElementById('setupToken').required = true;
    } else {
      tokenGroup.classList.add('hidden');
    }
  } catch (err) {
    statusLoader.classList.add('hidden');
    errorBox.textContent = err.message;
    errorBox.classList.remove('hidden');
    return;
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(recoveryCodeEl.textContent);
        showToast('Recovery code copied to clipboard.', 'success');
      } catch {
        showToast('Please select and copy the recovery code manually.', 'info');
      }
    });
  }

  regForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.classList.add('hidden');

    const fullName = document.getElementById('ownerFullName').value.trim();
    const shopName = document.getElementById('shopName').value.trim() || 'YOS MENS WEAR';
    const phoneNumber = document.getElementById('ownerPhone').value.trim();
    const email = document.getElementById('ownerEmail').value.trim();
    const password = document.getElementById('ownerPassword').value;
    const confirmPassword = document.getElementById('ownerConfirmPassword').value;
    const setupTokenInput = document.getElementById('setupToken');
    const setupToken = setupTokenInput ? setupTokenInput.value.trim() : '';

    if (password !== confirmPassword) {
      errorBox.textContent = 'Passwords do not match.';
      errorBox.classList.remove('hidden');
      return;
    }

    const submitBtn = document.getElementById('owner-register-btn');
    submitBtn.disabled = true;
    const orig = submitBtn.innerHTML;
    submitBtn.innerHTML = '<span class="spinner"></span><span>Provisioning Owner Account...</span>';

    try {
      const res = await apiFetch('/api/owner/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          shopName,
          phoneNumber,
          email,
          password,
          confirmPassword,
          setupToken,
        }),
      });
      regForm.classList.add('hidden');
      recoveryCodeEl.textContent = res.recoveryCode;
      recoveryBox.classList.remove('hidden');
      showToast('Owner account created! Save your Recovery Code before continuing.', 'success');
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = orig;
    }
  });
}

init();
