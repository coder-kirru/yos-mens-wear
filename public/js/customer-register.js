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

  const regForm = document.getElementById('customer-register-form');
  const phoneInput = document.getElementById('phoneNumber');
  const errorBox = document.getElementById('register-error');
  wireIndianPhoneInput(phoneInput);

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  regForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const fullName = document.getElementById('fullName').value.replace(/\s+/g, ' ').trim();
    const phoneNumber = phoneInput.value.trim();
    const submitBtn = document.getElementById('register-submit-btn');

    if (fullName.length < 2) {
      showError('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phoneNumber)) {
      showError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    submitBtn.disabled = true;
    const orig = submitBtn.innerHTML;
    submitBtn.innerHTML = '<span class="spinner"></span><span>Creating Membership...</span>';

    try {
      await apiFetch('/api/customers/register', {
        method: 'POST',
        body: JSON.stringify({ fullName, phoneNumber }),
      });

      showToast('Registration complete! Opening your stamp card...', 'success');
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
