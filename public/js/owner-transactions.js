import { apiFetch, escapeHtml, formatDateTime, showToast } from './common.js?v=20261208';
import { initAdminShell } from './admin-common.js?v=20261208';

let currentAction = 'all';
let currentSearch = '';
let currentDateFrom = '';
let currentDateTo = '';

async function loadTransactions() {
  const tbody = document.getElementById('transactions-table-body');
  const params = new URLSearchParams();
  if (currentAction !== 'all') params.set('action', currentAction);
  if (currentSearch) params.set('search', currentSearch);
  if (currentDateFrom) params.set('dateFrom', currentDateFrom);
  if (currentDateTo) params.set('dateTo', currentDateTo);

  try {
    const data = await apiFetch(`/api/admin/transactions?${params.toString()}`);
    if (!data.transactions.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6">
            <div class="empty-state">
              <i class="fa-solid fa-clock-rotate-left"></i>
              <p>No stamp transactions found for the selected filters.</p>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = data.transactions
      .map(
        (tx) => `
        <tr>
          <td class="font-mono">${escapeHtml(tx.transactionId)}</td>
          <td>
            <strong>${escapeHtml(tx.customerName || 'Customer')}</strong>
            <div class="font-mono text-muted" style="font-size:0.78rem;">${escapeHtml(tx.customerId)}</div>
          </td>
          <td>${escapeHtml(tx.action)}</td>
          <td class="font-mono">${tx.previousStampCount} &rarr; ${tx.newStampCount}</td>
          <td class="font-mono text-muted">${escapeHtml(tx.ownerId)}</td>
          <td class="tabular-nums text-muted">${escapeHtml(formatDateTime(tx.timestamp))}</td>
        </tr>
      `
      )
      .join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function init() {
  const owner = await initAdminShell('transactions');
  if (!owner) return;

  let timer = null;
  document.getElementById('tx-search-input').addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      currentSearch = e.target.value.trim();
      loadTransactions();
    }, 250);
  });

  document.getElementById('tx-action-filter').addEventListener('change', (e) => {
    currentAction = e.target.value;
    loadTransactions();
  });

  document.getElementById('tx-date-from').addEventListener('change', (e) => {
    currentDateFrom = e.target.value;
    loadTransactions();
  });

  document.getElementById('tx-date-to').addEventListener('change', (e) => {
    currentDateTo = e.target.value;
    loadTransactions();
  });

  await loadTransactions();
}

init();
