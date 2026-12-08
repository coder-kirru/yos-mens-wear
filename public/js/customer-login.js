import { apiFetch, initSocialWidgets, showToast, wireIndianPhoneInput } from './common.js?v=20261208';

async function init() {
  try {
    const session = await apiFetch('/api/auth/session');
    if (session.customerAuthenticated) {
      window.location.href = '/dashboard';
      return;
    }
  } catch {
    // Ignore
  }

  try {
    const { settings } = await apiFetch('/api/shop/settings');
    initSocialWidgets(settings);
  } catch {
    // Ignore
  }

  const loginForm = document.getElementById('customer-login-form');
  const phoneInput = document.getElementById('loginPhoneNumber');
  const errorBox = document.getElementById('login-error');
  wireIndianPhoneInput(phoneInput);

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const fullName = document.getElementById('loginFullName').value.replace(/\s+/g, ' ').trim();
    const phoneNumber = phoneInput.value.trim();
    const submitBtn = document.getElementById('login-submit-btn');

    if (!fullName || !/^[6-9]\d{9}$/.test(phoneNumber)) {
      showError('Please enter your registered full name and 10-digit Indian mobile number.');
      return;
    }

    submitBtn.disabled = true;
    const orig = submitBtn.innerHTML;
    submitBtn.innerHTML = '<span class="spinner"></span><span>Signing In...</span>';

    try {
      await apiFetch('/api/customers/login', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          phoneNumber,
        }),
      });

      showToast('Welcome back! Loading your loyalty card...', 'success');
      setTimeout(() => {
        window.location.href = '/dashboard';
      }, 400);
    } catch (err) {
      showError(err.message);
      submitBtn.disabled = false;
      submitBtn.innerHTML = orig;
    }
  });
}

init();
