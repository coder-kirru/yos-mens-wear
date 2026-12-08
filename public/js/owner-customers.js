import {
  apiFetch,
  escapeHtml,
  formatDate,
  formatDateTime,
  showToast,
  wireIndianPhoneInput,
} from './common.js?v=20261208';
import { initAdminShell, openPinModal } from './admin-common.js?v=20261208';

let currentFilter = 'all';
let currentSearch = '';
let currentDateFrom = '';
let currentDateTo = '';

function renderMiniDots(stamps) {
  let html = '<div class="stamp-dots-mini">';
  for (let i = 1; i <= 6; i += 1) {
    html += `<span class="stamp-dot-mini ${i <= stamps ? 'filled' : ''}"></span>`;
  }
  html += '</div>';
  return html;
}

async function loadCustomers() {
  const tbody = document.getElementById('customers-table-body');
  const params = new URLSearchParams();
  if (currentSearch) params.set('search', currentSearch);
  if (currentFilter && currentFilter !== 'all') params.set('filter', currentFilter);
  if (currentDateFrom) params.set('dateFrom', currentDateFrom);
  if (currentDateTo) params.set('dateTo', currentDateTo);

  try {
    const data = await apiFetch(`/api/admin/customers?${params.toString()}`);
    if (!data.customers.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7">
            <div class="empty-state">
              <i class="fa-solid fa-users"></i>
              <p>No customers match your current search or filter.</p>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = data.customers
      .map((c) => {
        const isUnlocked = c.stamps >= 6 && c.rewardStatus === 'unlocked';
        return `
          <tr>
            <td>
              <strong>${escapeHtml(c.fullName)}</strong>
              <div class="font-mono text-muted" style="font-size:0.78rem;">${escapeHtml(c.customerId)}</div>
            </td>
            <td class="font-mono">+91 ${escapeHtml(c.phoneNumber)}</td>
            <td class="tabular-nums text-muted">${escapeHtml(formatDate(c.createdAt))}</td>
            <td>
              <div style="display:flex;flex-direction:column;gap:5px;">
                <span class="font-mono">${c.stamps} / 6 ${isUnlocked ? '· Unlocked' : ''}</span>
                ${renderMiniDots(c.stamps)}
              </div>
            </td>
            <td class="font-mono">${c.totalRewardsEarned} / ${c.totalRewardsRedeemed}</td>
            <td class="tabular-nums text-muted">${escapeHtml(formatDateTime(c.lastActivityAt))}</td>
            <td>
              <div class="action-btn-group">
                <button type="button" class="btn btn-ghost btn-sm" data-action="view" data-id="${escapeHtml(c.customerId)}" data-name="${escapeHtml(c.fullName)}">
                  <i class="fa-regular fa-eye"></i>
                  <span>View</span>
                </button>
                <button type="button" class="btn btn-gold btn-sm" data-action="add" data-id="${escapeHtml(c.customerId)}" data-name="${escapeHtml(c.fullName)}" ${c.stamps >= 6 ? 'disabled' : ''}>
                  <i class="fa-solid fa-plus"></i>
                  <span>Stamp</span>
                </button>
                <button type="button" class="btn btn-outline btn-sm" data-action="remove" data-id="${escapeHtml(c.customerId)}" data-name="${escapeHtml(c.fullName)}" ${c.stamps <= 0 ? 'disabled' : ''}>
                  <i class="fa-solid fa-minus"></i>
                </button>
                <button type="button" class="btn btn-gold btn-sm" data-action="redeem" data-id="${escapeHtml(c.customerId)}" data-name="${escapeHtml(c.fullName)}" ${isUnlocked ? '' : 'disabled'}>
                  <i class="fa-solid fa-gift"></i>
                  <span>Redeem</span>
                </button>
                <button type="button" class="btn btn-danger btn-sm" data-action="reset" data-id="${escapeHtml(c.customerId)}" data-name="${escapeHtml(c.fullName)}" ${c.stamps <= 0 ? 'disabled' : ''}>
                  <span>Reset</span>
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function openCustomerDetailModal(customerId) {
  const modal = document.getElementById('customer-detail-modal');
  const body = document.getElementById('customer-detail-body');
  modal.classList.remove('hidden');
  body.innerHTML = '<div class="page-loader"><span class="spinner"></span><span>Loading customer card...</span></div>';

  try {
    const data = await apiFetch(`/api/admin/customers/${encodeURIComponent(customerId)}`);
    const c = data.customer;
    const txHtml = data.transactions.length
      ? data.transactions
          .slice(0, 8)
          .map(
            (tx) => `
            <tr>
              <td class="font-mono">${escapeHtml(tx.transactionId)}</td>
              <td>${escapeHtml(tx.action)}</td>
              <td class="font-mono">${tx.previousStampCount} &rarr; ${tx.newStampCount}</td>
              <td class="tabular-nums text-muted">${escapeHtml(formatDateTime(tx.timestamp))}</td>
            </tr>
          `
          )
          .join('')
      : '<tr><td colspan="4" class="text-muted">No stamp transactions recorded yet.</td></tr>';

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:18px;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--border-subtle);">
          <div>
            <h3 style="font-family:var(--font-display);font-size:1.6rem;">${escapeHtml(c.fullName)}</h3>
            <div class="text-muted font-mono">${escapeHtml(c.customerId)} · +91 ${escapeHtml(c.phoneNumber)}</div>
          </div>
          <div style="text-align:right;">
            <div class="font-mono" style="font-size:1.45rem;color:var(--gold-bright);">${c.stamps} / 6 Stamps</div>
            <div class="text-muted" style="font-size:0.84rem;">Earned: ${c.totalRewardsEarned} · Redeemed: ${c.totalRewardsRedeemed}</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Txn ID</th>
                <th>Action</th>
                <th>Stamps</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>${txHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert-box alert-error">${escapeHtml(err.message)}</div>`;
  }
}

async function init() {
  const urlParams = new URLSearchParams(window.location.search);
  const activeNav =
    urlParams.get('action') === 'add'
      ? 'add-customer'
      : urlParams.get('mode') === 'stamps'
      ? 'stamps'
      : 'customers';

  const owner = await initAdminShell(activeNav);
  if (!owner) return;

  const addModal = document.getElementById('add-customer-modal');
  const addForm = document.getElementById('add-customer-form');
  const addError = document.getElementById('add-customer-error');
  const detailModal = document.getElementById('customer-detail-modal');
  const searchInput = document.getElementById('customer-search-input');
  const newCustPhoneInput = document.getElementById('newCustPhone');
  wireIndianPhoneInput(newCustPhoneInput);

  function closeAddModal() {
    addModal.classList.add('hidden');
  }

  function closeDetailModal() {
    detailModal.classList.add('hidden');
  }

  if (urlParams.get('action') === 'add') {
    addModal.classList.remove('hidden');
    document.getElementById('newCustName')?.focus();
  }
  if (urlParams.get('mode') === 'stamps' && searchInput) {
    searchInput.focus();
  }

  document.getElementById('open-add-customer-btn').addEventListener('click', () => {
    addError.classList.add('hidden');
    addForm.reset();
    addModal.classList.remove('hidden');
    document.getElementById('newCustName')?.focus();
  });

  document.getElementById('close-add-customer-modal').addEventListener('click', closeAddModal);
  document.getElementById('close-detail-modal').addEventListener('click', closeDetailModal);

  addModal.addEventListener('click', (e) => {
    if (e.target === addModal) closeAddModal();
  });
  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) closeDetailModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!addModal.classList.contains('hidden')) closeAddModal();
    if (!detailModal.classList.contains('hidden')) closeDetailModal();
  });

  addForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    addError.classList.add('hidden');
    const fullName = document.getElementById('newCustName').value.trim();
    const phoneNumber = document.getElementById('newCustPhone').value.trim();
    const submitBtn = document.getElementById('save-new-customer-btn');
    submitBtn.disabled = true;

    try {
      const res = await apiFetch('/api/admin/customers', {
        method: 'POST',
        body: JSON.stringify({ fullName, phoneNumber }),
      });
      addModal.classList.add('hidden');
      showToast(`Added ${res.customer.fullName} (${res.customer.customerId}).`, 'success');
      await loadCustomers();
    } catch (err) {
      addError.textContent = err.message;
      addError.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });

  let searchTimer = null;
  searchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      currentSearch = e.target.value.trim();
      loadCustomers();
    }, 250);
  });

  document.querySelectorAll('.segmented-tab[data-filter]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.segmented-tab[data-filter]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      currentFilter = tab.getAttribute('data-filter');
      loadCustomers();
    });
  });

  document.getElementById('filter-date-from').addEventListener('change', (e) => {
    currentDateFrom = e.target.value;
    loadCustomers();
  });
  document.getElementById('filter-date-to').addEventListener('change', (e) => {
    currentDateTo = e.target.value;
    loadCustomers();
  });

  document.getElementById('customers-table-body').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.getAttribute('data-action');
    const customerId = btn.getAttribute('data-id');
    const customerName = btn.getAttribute('data-name');

    if (action === 'view') {
      openCustomerDetailModal(customerId);
      return;
    }

    const actionConfig = {
      add: {
        title: `Add Stamp · ${customerName}`,
        subtitle: `Enter Security PIN to issue +1 stamp for ${customerId}.`,
        endpoint: `/api/admin/customers/${encodeURIComponent(customerId)}/add-stamp`,
        confirmLabel: 'Issue +1 Stamp',
      },
      remove: {
        title: `Remove Stamp · ${customerName}`,
        subtitle: `Enter Security PIN to deduct 1 stamp from ${customerId}.`,
        endpoint: `/api/admin/customers/${encodeURIComponent(customerId)}/remove-stamp`,
        confirmLabel: 'Remove 1 Stamp',
      },
      redeem: {
        title: `Redeem Reward · ${customerName}`,
        subtitle: `Enter Security PIN to redeem reward and start a fresh 0/6 card for ${customerId}.`,
        endpoint: `/api/admin/customers/${encodeURIComponent(customerId)}/redeem-reward`,
        confirmLabel: 'Redeem Reward',
      },
      reset: {
        title: `Reset Card · ${customerName}`,
        subtitle: `Enter Security PIN to reset active stamps to 0/6 for ${customerId}.`,
        endpoint: `/api/admin/customers/${encodeURIComponent(customerId)}/reset-stamps`,
        confirmLabel: 'Reset Stamp Card',
      },
    }[action];

    if (!actionConfig) return;

    openPinModal({
      title: actionConfig.title,
      subtitle: actionConfig.subtitle,
      confirmLabel: actionConfig.confirmLabel,
      onConfirm: async (pin) => {
        const res = await apiFetch(actionConfig.endpoint, {
          method: 'POST',
          body: JSON.stringify({ securityPin: pin }),
        });
        showToast(res.message, 'success');
        await loadCustomers();
      },
    });
  });

  await loadCustomers();
}

init();
