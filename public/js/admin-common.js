import { apiFetch, escapeHtml, showToast } from './common.js?v=20261208';

export async function initAdminShell(activeNavKey) {
  let owner = null;
  try {
    const data = await apiFetch('/api/owner/me');
    owner = data.owner;
  } catch {
    window.location.href = '/owner/login';
    return null;
  }

  const layout = document.getElementById('admin-layout');
  const collapseBtn = document.getElementById('sidebar-collapse-btn');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const sidebarOverlay = document.getElementById('sidebar-overlay');
  const logoutBtn = document.getElementById('owner-logout-btn');
  const ownerNameEl = document.getElementById('admin-owner-name');
  const ownerShopEl = document.getElementById('admin-shop-name');
  const pinWarningBanner = document.getElementById('pin-warning-banner');

  if (ownerNameEl) ownerNameEl.textContent = owner.fullName;
  if (ownerShopEl) ownerShopEl.textContent = owner.shopName;

  if (pinWarningBanner) {
    if (owner.mustChangePin) {
      pinWarningBanner.classList.remove('hidden');
    } else {
      pinWarningBanner.classList.add('hidden');
    }
  }

  document.querySelectorAll('.sidebar-link[data-nav]').forEach((link) => {
    if (link.getAttribute('data-nav') === activeNavKey) {
      link.classList.add('active');
    }
  });

  if (collapseBtn && layout) {
    collapseBtn.addEventListener('click', () => {
      layout.classList.toggle('sidebar-collapsed');
    });
  }

  if (mobileMenuBtn && layout) {
    mobileMenuBtn.addEventListener('click', () => {
      layout.classList.toggle('mobile-sidebar-open');
    });
  }

  if (sidebarOverlay && layout) {
    sidebarOverlay.addEventListener('click', () => {
      layout.classList.remove('mobile-sidebar-open');
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await apiFetch('/api/owner/logout', { method: 'POST' });
        window.location.href = '/owner/login';
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  return owner;
}

export function openPinModal({ title, subtitle, confirmLabel = 'Authorize Action', onConfirm }) {
  const existing = document.getElementById('yos-pin-modal');
  if (existing) existing.remove();

  let pinValue = '';
  let showDigits = false;
  let busy = false;

  const backdrop = document.createElement('div');
  backdrop.id = 'yos-pin-modal';
  backdrop.className = 'pin-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  backdrop.innerHTML = `
    <div class="glass-card pin-modal-card">
      <div class="modal-header">
        <div>
          <h2 class="modal-title">${escapeHtml(title || 'Security PIN Verification')}</h2>
          <p class="auth-card-subtitle">${escapeHtml(subtitle || 'Enter your 4-digit owner Security PIN to proceed.')}</p>
        </div>
        <button type="button" class="modal-close-btn" id="pin-modal-close" aria-label="Close PIN modal">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div id="pin-modal-error" class="alert-box alert-error hidden"></div>

      <div class="pin-display-row">
        <div class="pin-slots" id="pin-slots">
          <div class="pin-digit-box" data-slot="0"></div>
          <div class="pin-digit-box" data-slot="1"></div>
          <div class="pin-digit-box" data-slot="2"></div>
          <div class="pin-digit-box" data-slot="3"></div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="pin-visibility-btn" title="Show or hide PIN">
          <i class="fa-regular fa-eye"></i>
        </button>
      </div>

      <div class="pin-keypad" id="pin-keypad">
        <button type="button" class="keypad-btn" data-key="1">1</button>
        <button type="button" class="keypad-btn" data-key="2">2</button>
        <button type="button" class="keypad-btn" data-key="3">3</button>
        <button type="button" class="keypad-btn" data-key="4">4</button>
        <button type="button" class="keypad-btn" data-key="5">5</button>
        <button type="button" class="keypad-btn" data-key="6">6</button>
        <button type="button" class="keypad-btn" data-key="7">7</button>
        <button type="button" class="keypad-btn" data-key="8">8</button>
        <button type="button" class="keypad-btn" data-key="9">9</button>
        <button type="button" class="keypad-btn keypad-btn-muted" data-key="clear">Clear</button>
        <button type="button" class="keypad-btn" data-key="0">0</button>
        <button type="button" class="keypad-btn keypad-btn-muted" data-key="back" aria-label="Backspace">
          <i class="fa-solid fa-delete-left"></i>
        </button>
      </div>

      <button type="button" class="btn btn-gold" id="pin-confirm-btn" disabled>
        <i class="fa-solid fa-shield-halved"></i>
        <span>${escapeHtml(confirmLabel)}</span>
      </button>
    </div>
  `;

  document.body.appendChild(backdrop);

  const slots = backdrop.querySelectorAll('.pin-digit-box');
  const errorBox = backdrop.querySelector('#pin-modal-error');
  const confirmBtn = backdrop.querySelector('#pin-confirm-btn');
  const closeBtn = backdrop.querySelector('#pin-modal-close');
  const visBtn = backdrop.querySelector('#pin-visibility-btn');

  function renderDigits() {
    slots.forEach((box, idx) => {
      const ch = pinValue[idx];
      if (ch !== undefined) {
        box.classList.add('filled');
        box.textContent = showDigits ? ch : '•';
      } else {
        box.classList.remove('filled');
        box.textContent = '';
      }
    });
    confirmBtn.disabled = busy || pinValue.length !== 4;
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  function handleKeyInput(key) {
    if (busy) return;
    clearError();
    if (key === 'clear') {
      pinValue = '';
    } else if (key === 'back') {
      pinValue = pinValue.slice(0, -1);
    } else if (/^\d$/.test(key) && pinValue.length < 4) {
      pinValue += key;
    }
    renderDigits();
  }

  async function submitPin() {
    if (busy || pinValue.length !== 4) return;
    busy = true;
    confirmBtn.disabled = true;
    const origHtml = confirmBtn.innerHTML;
    confirmBtn.innerHTML = '<span class="spinner"></span><span>Verifying...</span>';
    clearError();

    try {
      await onConfirm(pinValue);
      closeModal();
    } catch (err) {
      pinValue = '';
      renderDigits();
      showError(err.message || 'PIN verification failed.');
    } finally {
      busy = false;
      confirmBtn.innerHTML = origHtml;
      renderDigits();
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      closeModal();
    } else if (/^\d$/.test(e.key)) {
      e.preventDefault();
      handleKeyInput(e.key);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      handleKeyInput('back');
    } else if (e.key === 'Enter' && pinValue.length === 4) {
      e.preventDefault();
      submitPin();
    }
  }

  function closeModal() {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
  }

  backdrop.querySelectorAll('.keypad-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleKeyInput(btn.getAttribute('data-key')));
  });

  visBtn.addEventListener('click', () => {
    showDigits = !showDigits;
    visBtn.innerHTML = showDigits
      ? '<i class="fa-regular fa-eye-slash"></i>'
      : '<i class="fa-regular fa-eye"></i>';
    renderDigits();
  });

  confirmBtn.addEventListener('click', submitPin);
  closeBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && !busy) {
      closeModal();
    }
  });
  document.addEventListener('keydown', onKeyDown);
  renderDigits();
}
