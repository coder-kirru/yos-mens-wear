export async function apiFetch(url, options = {}) {
  const headers = {
    'X-Requested-With': 'YOS-Loyalty-Client',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  let data = {};
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    const err = new Error(data.error || 'Request failed. Please try again.');
    err.status = response.status;
    err.code = data.code || '';
    err.attemptsRemaining = data.attemptsRemaining;
    throw err;
  }

  return data;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = {
    success: 'fa-circle-check',
    error: 'fa-circle-exclamation',
    warning: 'fa-triangle-exclamation',
    info: 'fa-circle-info',
  };

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');

  const iconEl = document.createElement('i');
  iconEl.className = `fa-solid ${icons[type] || icons.info} toast-icon`;
  iconEl.style.marginTop = '2px';

  const msgEl = document.createElement('div');
  msgEl.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
  closeBtn.addEventListener('click', () => toast.remove());

  toast.append(iconEl, msgEl, closeBtn);
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 4500);
}

export function formatDate(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatInstagramHandle(url) {
  try {
    const parsed = new URL(url);
    const segment = parsed.pathname.split('/').filter(Boolean)[0];
    return segment ? `@${segment}` : 'Instagram';
  } catch {
    return '@yosmenswear';
  }
}

function formatPhoneDisplay(digits) {
  const clean = String(digits || '').replace(/[^\d]/g, '');
  if (clean.length === 12 && clean.startsWith('91')) {
    return `+91 ${clean.slice(2)}`;
  }
  return clean;
}

export function initSocialWidgets(settings) {
  if (!settings) return;

  const igContainers = document.querySelectorAll('[data-instagram-slot]');
  const defaultMessage = encodeURIComponent(
    'Hello YOS MENS WEAR, I would like to know more about your products and loyalty rewards.'
  );
  const phoneDigits = String(settings.phoneNumber || settings.whatsappNumber || '918880813223').replace(/[^\d]/g, '');
  const telHref = phoneDigits.length === 10 ? `+91${phoneDigits}` : `+${phoneDigits}`;
  const addressText =
    settings.address || 'Beside Adishwar Electro World, Shahapur, Karnataka - 585223.';
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `YOS MENS WEAR, ${addressText}`
  )}`;

  igContainers.forEach((slot) => {
    slot.innerHTML = '';
    slot.style.display = 'flex';
    slot.style.flexWrap = 'wrap';
    slot.style.gap = '12px';
    slot.style.alignItems = 'center';

    if (settings.instagramUrl) {
      const link = document.createElement('a');
      link.href = settings.instagramUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'instagram-gradient-btn';
      const handleSpan = document.createElement('span');
      handleSpan.textContent = formatInstagramHandle(settings.instagramUrl);
      link.innerHTML = '<span class="instagram-icon-badge"><i class="fa-brands fa-instagram"></i></span>';
      link.appendChild(handleSpan);
      slot.appendChild(link);
    }

    if (settings.whatsappNumber) {
      const waBtn = document.createElement('a');
      waBtn.href = `https://wa.me/${encodeURIComponent(settings.whatsappNumber)}?text=${defaultMessage}`;
      waBtn.target = '_blank';
      waBtn.rel = 'noopener noreferrer';
      waBtn.className = 'whatsapp-inline-btn';
      const numSpan = document.createElement('span');
      numSpan.className = 'font-mono';
      numSpan.textContent = formatPhoneDisplay(settings.whatsappNumber);
      waBtn.innerHTML = '<span class="whatsapp-icon-badge"><i class="fa-brands fa-whatsapp"></i></span>';
      waBtn.appendChild(numSpan);
      slot.appendChild(waBtn);
    }

    if (slot.hasAttribute('data-include-contact')) {
      const phoneBtn = document.createElement('a');
      phoneBtn.href = `tel:${telHref}`;
      phoneBtn.className = 'contact-action-btn';
      const phoneLabel = document.createElement('span');
      phoneLabel.className = 'font-mono';
      phoneLabel.textContent = settings.phoneNumber || formatPhoneDisplay(phoneDigits);
      phoneBtn.innerHTML = '<span class="phone-icon-badge"><i class="fa-solid fa-phone"></i></span>';
      phoneBtn.appendChild(phoneLabel);
      slot.appendChild(phoneBtn);

      const mapBtn = document.createElement('a');
      mapBtn.href = mapsUrl;
      mapBtn.target = '_blank';
      mapBtn.rel = 'noopener noreferrer';
      mapBtn.className = 'contact-action-btn';
      const mapLabel = document.createElement('span');
      mapLabel.textContent = 'Store Directions';
      mapBtn.innerHTML = '<span class="location-icon-badge"><i class="fa-solid fa-location-dot"></i></span>';
      mapBtn.appendChild(mapLabel);
      slot.appendChild(mapBtn);
    }
  });

  const existingWa = document.getElementById('yos-whatsapp-float');
  if (existingWa) existingWa.remove();

  if (settings.whatsappNumber) {
    const waLink = document.createElement('a');
    waLink.id = 'yos-whatsapp-float';
    waLink.href = `https://wa.me/${encodeURIComponent(settings.whatsappNumber)}?text=${defaultMessage}`;
    waLink.target = '_blank';
    waLink.rel = 'noopener noreferrer';
    waLink.className = 'whatsapp-float';
    waLink.setAttribute('aria-label', 'Chat with YOS MENS WEAR on WhatsApp');
    waLink.title = `WhatsApp: ${formatPhoneDisplay(settings.whatsappNumber)}`;
    waLink.innerHTML = '<i class="fa-brands fa-whatsapp"></i>';
    document.body.appendChild(waLink);
  }
}

export function wirePasswordToggles() {
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (!input) return;
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      btn.innerHTML = isPassword
        ? '<i class="fa-regular fa-eye-slash"></i>'
        : '<i class="fa-regular fa-eye"></i>';
    });
  });
}

export function normalizeIndianPhoneClient(value) {
  let digits = String(value || '').replace(/[^\d]/g, '');
  if (digits.length > 10) {
    if (digits.startsWith('91') && digits.length >= 12) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length >= 11) {
      digits = digits.slice(1);
    }
  }
  return digits.slice(0, 10);
}

export function wireIndianPhoneInput(inputEl) {
  if (!inputEl) return;
  const normalize = () => {
    const normalized = normalizeIndianPhoneClient(inputEl.value);
    if (inputEl.value !== normalized) {
      inputEl.value = normalized;
    }
  };
  inputEl.addEventListener('input', normalize);
  inputEl.addEventListener('blur', normalize);
}
