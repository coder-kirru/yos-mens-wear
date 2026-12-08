import { apiFetch, escapeHtml, formatDateTime, showToast } from './common.js?v=20261208';
import { initAdminShell, openPinModal } from './admin-common.js?v=20261208';

let currentStatus = 'all';
let currentSearch = '';

async function loadRewards() {
  const tbody = document.getElementById('rewards-table-body');
  const params = new URLSearchParams();
  if (currentStatus !== 'all') params.set('status', currentStatus);
  if (currentSearch) params.set('search', currentSearch);

  try {
    const data = await apiFetch(`/api/admin/rewards?${params.toString()}`);
    if (!data.rewards.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6">
            <div class="empty-state">
              <i class="fa-solid fa-gift"></i>
              <p>No reward records match this filter yet.</p>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = data.rewards
      .map((r) => {
        const canRedeem = r.status === 'unlocked';
        return `
          <tr>
            <td class="font-mono">${escapeHtml(r.rewardId)}</td>
            <td>
              <strong>${escapeHtml(r.customerName || 'Customer')}</strong>
              <div class="font-mono text-muted" style="font-size:0.78rem;">${escapeHtml(r.customerId)}</div>
            </td>
            <td>${escapeHtml(r.rewardName)}</td>
            <td>${escapeHtml(r.status.charAt(0).toUpperCase() + r.status.slice(1))}</td>
            <td class="tabular-nums text-muted">
              Unlocked: ${escapeHtml(formatDateTime(r.unlockedAt))}
              ${r.redeemedAt ? `<br>Redeemed: ${escapeHtml(formatDateTime(r.redeemedAt))}` : ''}
            </td>
            <td>
              ${
                canRedeem
                  ? `<button type="button" class="btn btn-gold btn-sm" data-redeem-customer="${escapeHtml(r.customerId)}" data-customer-name="${escapeHtml(r.customerName)}">
                      <i class="fa-solid fa-gift"></i>
                      <span>Redeem Reward</span>
                    </button>`
                  : '<span class="text-muted">Completed</span>'
              }
            </td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function init() {
  const owner = await initAdminShell('rewards');
  if (!owner) return;

  document.querySelectorAll('.segmented-tab[data-status]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.segmented-tab[data-status]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      currentStatus = tab.getAttribute('data-status');
      loadRewards();
    });
  });

  let timer = null;
  document.getElementById('rewards-search-input').addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      currentSearch = e.target.value.trim();
      loadRewards();
    }, 250);
  });

  document.getElementById('rewards-table-body').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-redeem-customer]');
    if (!btn) return;
    const customerId = btn.getAttribute('data-redeem-customer');
    const customerName = btn.getAttribute('data-customer-name');

    openPinModal({
      title: `Redeem Reward · ${customerName}`,
      subtitle: `Enter Security PIN to redeem unlocked reward for ${customerId}.`,
      confirmLabel: 'Confirm Redemption',
      onConfirm: async (pin) => {
        const res = await apiFetch(
          `/api/admin/customers/${encodeURIComponent(customerId)}/redeem-reward`,
          {
            method: 'POST',
            body: JSON.stringify({ securityPin: pin }),
          }
        );
        showToast(res.message, 'success');
        await loadRewards();
      },
    });
  });

  await loadRewards();
}

init();
