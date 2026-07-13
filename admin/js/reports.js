import { supabase, requireSession, signOut } from '/shared/supabase-client.js';

const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;

let chartInstance = null;
let currentPeriod = 'today';

async function init() {
  const session = await requireSession();
  if (!session) return;
  const { profile } = session;

  if (profile.role !== 'owner') {
    window.location.href = '/admin/dashboard.html';
    return;
  }

  document.getElementById('userName').textContent = profile.full_name;
  document.getElementById('userRole').textContent = profile.role;
  document.getElementById('userInitials').textContent = profile.full_name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  document.getElementById('logoutBtn').addEventListener('click', () => signOut());

  document.querySelectorAll('#periodTabs button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#periodTabs button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentPeriod = btn.dataset.period;
      loadReport(currentPeriod);
    });
  });

  await loadReport(currentPeriod);
}

function getRange(period) {
  const now = new Date();
  let start;
  let groupBy;
  let label;

  if (period === 'today') {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
    groupBy = 'hour';
    label = now.toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  } else if (period === 'week') {
    start = new Date(now);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    groupBy = 'day';
    label = `${start.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })} – ${now.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  } else {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    groupBy = 'day';
    label = now.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
  }

  return { start, end: now, groupBy, label };
}

function buildBuckets(range) {
  const buckets = [];
  if (range.groupBy === 'hour') {
    for (let h = 0; h < 24; h++) {
      const d = new Date(range.start);
      d.setHours(h, 0, 0, 0);
      buckets.push({ key: h, label: d.toLocaleTimeString('en-PH', { hour: 'numeric' }), total: 0 });
    }
  } else {
    const cursor = new Date(range.start);
    const end = new Date(range.end);
    end.setHours(0, 0, 0, 0);
    while (cursor <= end) {
      buckets.push({
        key: cursor.toDateString(),
        label: cursor.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }),
        total: 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return buckets;
}

function fillBuckets(buckets, orders, groupBy) {
  const map = new Map(buckets.map((b) => [b.key, b]));
  orders.forEach((o) => {
    const d = new Date(o.created_at);
    const key = groupBy === 'hour' ? d.getHours() : d.toDateString();
    const bucket = map.get(key);
    if (bucket) bucket.total += Number(o.total);
  });
  return buckets;
}

async function loadReport(period) {
  const range = getRange(period);
  document.getElementById('rangeLabel').textContent = range.label;
  document.getElementById('chartTitle').textContent =
    period === 'today' ? "Today's Sales by Hour" : period === 'week' ? 'Sales — Last 7 Days' : "This Month's Sales by Day";

  const { data: orders, error } = await supabase
    .from('orders')
    .select('id, order_number, total, created_at, order_items(product_name, quantity, subtotal)')
    .gte('created_at', range.start.toISOString())
    .order('created_at', { ascending: true });

  if (error) {
    document.getElementById('topProductsBody').innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--red); padding:24px;">Failed to load report: ${error.message}</td></tr>`;
    return;
  }

  renderStats(orders);
  renderChart(fillBuckets(buildBuckets(range), orders, range.groupBy));
  renderTopProducts(orders);
}

function renderStats(orders) {
  const revenue = orders.reduce((s, o) => s + Number(o.total), 0);
  const itemCount = orders.reduce((s, o) => s + o.order_items.reduce((si, it) => si + it.quantity, 0), 0);
  const orderCount = orders.length;
  const avg = orderCount ? revenue / orderCount : 0;

  document.getElementById('statRevenue').textContent = peso(revenue);
  document.getElementById('statOrders').textContent = orderCount;
  document.getElementById('statItems').textContent = itemCount;
  document.getElementById('statAvg').textContent = peso(avg);
}

function renderChart(buckets) {
  const ctx = document.getElementById('salesChart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: buckets.map((b) => b.label),
      datasets: [
        {
          label: 'Revenue',
          data: buckets.map((b) => b.total),
          backgroundColor: '#0e9c93',
          borderRadius: 6,
          maxBarThickness: 36,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => ` ${peso(context.raw)}`,
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { callback: (v) => `₱${Number(v).toLocaleString('en-PH')}` },
        },
        x: { grid: { display: false } },
      },
    },
  });
}

function renderTopProducts(orders) {
  const tbody = document.getElementById('topProductsBody');
  const totals = new Map();

  orders.forEach((o) => {
    o.order_items.forEach((item) => {
      const entry = totals.get(item.product_name) || { qty: 0, revenue: 0 };
      entry.qty += item.quantity;
      entry.revenue += Number(item.subtotal);
      totals.set(item.product_name, entry);
    });
  });

  const rows = [...totals.entries()].sort((a, b) => b[1].qty - a[1].qty).slice(0, 10);

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--ink-soft); padding:24px;">No sales in this period yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map(
      ([name, entry]) => `<tr>
        <td style="font-weight:600;">${name}</td>
        <td style="text-align:right;">${entry.qty}</td>
        <td style="text-align:right;">${peso(entry.revenue)}</td>
      </tr>`
    )
    .join('');
}

init();
