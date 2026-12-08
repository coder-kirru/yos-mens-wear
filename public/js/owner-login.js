import { apiFetch, escapeHtml, showToast, wirePasswordToggles } from './common.js?v=20261208';

async function init() {
  wirePasswordToggles();

  try {
    const session = await apiFetch('/api/auth/session');
    if (session.ownerAuthenticated) {
      window.location.href = '/owner/dashboard';
      return;
    }
  } catch {
    // Ignore
  }

  const loginForm = document.getElementById('owner-login-form');
  const errorBox = document.getElementById('owner-login-error');
  const forgotBtn = document.getElementById('forgot-password-btn');
  const forgotModal = document.getElementById('forgot-password-modal');
  const closeForgotBtn = document.getElementById('close-forgot-modal');
  const forgotResetForm = document.getElementById('forgot-reset-form');
  const forgotError = document.getElementById('forgot-error');
  const forgotSuccess = document.getElementById('forgot-success');

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.classList.add('hidden');

    const identifier = document.getElementById('ownerIdentifier').value.trim();
    const password = document.getElementById('ownerPassword').value;
    const rememberMe = document.getElementById('rememberOwner').checked;
    const submitBtn = document.getElementById('owner-login-btn');

    submitBtn.disabled = true;
    const orig = submitBtn.innerHTML;
    submitBtn.innerHTML = '<span class="spinner"></span><span>Signing In...</span>';

    try {
      await apiFetch('/api/owner/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, rememberMe }),
      });
      showToast('Signed in to Owner Portal.', 'success');
      setTimeout(() => {
        window.location.href = '/owner/dashboard';
      }, 450);
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.innerHTML = orig;
    }
  });

  function closeForgotModal() {
    forgotModal.classList.add('hidden');
  }

  forgotBtn.addEventListener('click', () => {
    forgotError.classList.add('hidden');
    forgotSuccess.classList.add('hidden');
    forgotResetForm.reset();
    forgotResetForm.classList.remove('hidden');
    forgotModal.classList.remove('hidden');
  });

  closeForgotBtn.addEventListener('click', closeForgotModal);
  forgotModal.addEventListener('click', (e) => {
    if (e.target === forgotModal) closeForgotModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !forgotModal.classList.contains('hidden')) {
      closeForgotModal();
    }
  });

  forgotResetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    forgotError.classList.add('hidden');
    forgotSuccess.classList.add('hidden');

    const identifier = document.getElementById('recoveryIdentifier').value.trim();
    const recoveryCode = document.getElementById('recoveryCodeInput').value.trim();
    const newPassword = document.getElementById('recoveryNewPassword').value;
    const confirmPassword = document.getElementById('recoveryConfirmPassword').value;
    const submitBtn = document.getElementById('forgot-submit-btn');

    submitBtn.disabled = true;
    try {
      const res = await apiFetch('/api/owner/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          recoveryCode,
          newPassword,
          confirmPassword,
        }),
      });
      forgotResetForm.classList.add('hidden');
      forgotSuccess.innerHTML = `
        <strong>Password Updated</strong>
        <span>Save your newly rotated Recovery Code: <strong class="font-mono gold-text">${escapeHtml(res.recoveryCode)}</strong></span>
      `;
      forgotSuccess.classList.remove('hidden');
      showToast('Password updated! You can now log in.', 'success');
    } catch (err) {
      forgotError.textContent = err.message;
      forgotError.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

init();
