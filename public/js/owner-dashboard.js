import { apiFetch, escapeHtml, formatDateTime, showToast } from './common.js?v=20261208';
import { initAdminShell } from './admin-common.js?v=20261208';

function renderGrowthChart(days) {
  const container = document.getElementById('growth-chart');
  if (!container) return;

  const width = 520;
  const height = 210;
  const pad = { top: 20, right: 20, bottom: 34, left: 36 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(4, ...days.map((d) => d.newCustomers));
  const points = days.map((d, idx) => {
    const x = pad.left + (days.length > 1 ? (idx / (days.length - 1)) * plotW : plotW / 2);
    const y = pad.top + plotH - (d.newCustomers / maxVal) * plotH;
    return { x, y, ...d };
  });

  const polylinePts = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPts = `${pad.left},${pad.top + plotH} ${polylinePts} ${pad.left + plotW},${pad.top + plotH}`;

  const gridLines = [0, 0.5, 1]
    .map((ratio) => {
      const y = pad.top + plotH - ratio * plotH;
      const val = Math.round(ratio * maxVal);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${pad.left + plotW}" y2="${y}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 3" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="#737373" font-size="11" font-family="JetBrains Mono, monospace">${val}</text>
      `;
    })
    .join('');

  const dotsAndLabels = points
    .map(
      (p) => `
      <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#D4AF37" stroke="#080808" stroke-width="2" />
      <text x="${p.x}" y="${height - 10}" text-anchor="middle" fill="#A1A1A1" font-size="11">${escapeHtml(p.label)}</text>
    `
    )
    .join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Customer growth over last 7 days">
      <defs>
        <linearGradient id="goldArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#D4AF37" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#D4AF37" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${gridLines}
      <polygon points="${areaPts}" fill="url(#goldArea)" />
      <polyline points="${polylinePts}" fill="none" stroke="#D4AF37" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      ${dotsAndLabels}
    </svg>
  `;
}

function renderStampChart(days) {
  const container = document.getElementById('stamps-chart');
  if (!container) return;

  const width = 520;
  const height = 210;
  const pad = { top: 20, right: 16, bottom: 34, left: 36 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(4, ...days.map((d) => d.stampsIssued));
  const slotW = plotW / days.length;
  const barW = Math.min(34, slotW * 0.54);

  const gridLines = [0, 0.5, 1]
    .map((ratio) => {
      const y = pad.top + plotH - ratio * plotH;
      const val = Math.round(ratio * maxVal);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${pad.left + plotW}" y2="${y}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 3" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="#737373" font-size="11" font-family="JetBrains Mono, monospace">${val}</text>
      `;
    })
    .join('');

  const bars = days
    .map((d, idx) => {
      const x = pad.left + idx * slotW + (slotW - barW) / 2;
      const barH = Math.max(2, (d.stampsIssued / maxVal) * plotH);
      const y = pad.top + plotH - barH;
      const labelX = pad.left + idx * slotW + slotW / 2;
      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="url(#goldBar)" />
        <text x="${labelX}" y="${y - 6}" text-anchor="middle" fill="#F3E5AB" font-size="10.5" font-family="JetBrains Mono, monospace">${d.stampsIssued}</text>
        <text x="${labelX}" y="${height - 10}" text-anchor="middle" fill="#A1A1A1" font-size="11">${escapeHtml(d.label)}</text>
      `;
    })
    .join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Stamps issued over last 7 days">
      <defs>
        <linearGradient id="goldBar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F3E5AB"/>
          <stop offset="100%" stop-color="#9B7417"/>
        </linearGradient>
      </defs>
      ${gridLines}
      ${bars}
    </svg>
  `;
}

function formatActionLabel(action) {
  switch (action) {
    case 'ADD_STAMP':
      return 'Stamp Added';
    case 'REMOVE_STAMP':
      return 'Stamp Removed';
    case 'RESET_STAMPS':
      return 'Card Reset';
    case 'REDEEM_REWARD':
      return 'Reward Redeemed';
    default:
      return action;
  }
}

async function init() {
  const owner = await initAdminShell('overview');
  if (!owner) return;

  try {
    const data = await apiFetch('/api/admin/dashboard');
    const s = data.stats;

    document.getElementById('kpi-total-customers').textContent = s.totalCustomers;
    document.getElementById('kpi-total-stamps').textContent = s.totalStampsIssued;
    document.getElementById('kpi-active-cards').textContent = s.activeLoyaltyCards;
    document.getElementById('kpi-completed-cards').textContent = s.completedStampCards;
    document.getElementById('kpi-pending-rewards').textContent = s.pendingRewards;
    document.getElementById('kpi-redeemed-rewards').textContent = s.redeemedRewards;
    document.getElementById('kpi-today-customers').textContent = s.todaysCustomers;
    document.getElementById('kpi-today-stamps').textContent = s.todaysStampsIssued;
    document.getElementById('kpi-today-customers-card').textContent = s.todaysCustomers;
    document.getElementById('kpi-today-stamps-card').textContent = s.todaysStampsIssued;

    renderGrowthChart(data.charts.days);
    renderStampChart(data.charts.days);

    const tbody = document.getElementById('recent-activity-body');
    if (!data.recentActivity.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5">
            <div class="empty-state">
              <i class="fa-solid fa-stamp"></i>
              <p>No stamp transactions yet. Issue your first customer stamp from All Customers.</p>
              <a href="/owner/customers" class="btn btn-gold btn-sm">Manage Customers</a>
            </div>
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = data.recentActivity
        .map(
          (tx) => `
          <tr>
            <td class="font-mono">${escapeHtml(tx.transactionId)}</td>
            <td>
              <strong>${escapeHtml(tx.customerName || 'Customer')}</strong>
              <div class="text-muted font-mono" style="font-size:0.78rem;">${escapeHtml(tx.customerId)}</div>
            </td>
            <td>${escapeHtml(formatActionLabel(tx.action))}</td>
            <td class="font-mono">${tx.previousStampCount} &rarr; ${tx.newStampCount}</td>
            <td class="tabular-nums text-muted">${escapeHtml(formatDateTime(tx.timestamp))}</td>
          </tr>
        `
        )
        .join('');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

init();
