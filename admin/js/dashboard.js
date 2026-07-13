import { supabase, requireSession, signOut } from '/shared/supabase-client.js';

const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;

function startOfTodayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

async function init() {
  const session = await requireSession();
  if (!session) return;
  const { profile } = session;

  document.getElementById('userName').textContent = profile.full_name;
  document.getElementById('userRole').textContent = profile.role;
  document.getElementById('rolePill').textContent = profile.role === 'owner' ? 'Owner' : 'Employee';
  document.getElementById('userInitials').textContent = profile.full_name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  document.getElementById('todayDate').textContent = new Date().toLocaleDateString('en-PH', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  if (profile.role !== 'owner') {
    document.querySelectorAll('[data-owner-only]').forEach((el) => el.remove());
  }

  document.getElementById('logoutBtn').addEventListener('click', () => signOut());

  await loadTodaysOrders();
  if (profile.role === 'owner') await loadLowStock();
}

async function loadTodaysOrders() {
  const tbody = document.getElementById('ordersBody');
  const since = startOfTodayISO();

  const { data: orders, error } = await supabase
    .from('orders')
    .select('id, order_number, total, discount_type, discount_amount, payment_method, created_at, cashier:profiles(full_name), order_items(quantity)')
    .gte('created_at', since)
    .order('created_at', { ascending: false });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--red); padding:24px;">Failed to load orders: ${error.message}</td></tr>`;
    return;
  }

  const orderCount = orders.length;
  const revenue = orders.reduce((sum, o) => sum + Number(o.total), 0);
  const itemsSold = orders.reduce(
    (sum, o) => sum + o.order_items.reduce((s, it) => s + it.quantity, 0),
    0
  );

  document.getElementById('statOrders').textContent = orderCount;
  document.getElementById('statItems').textContent = itemsSold;
  const revenueEl = document.getElementById('statRevenue');
  if (revenueEl) revenueEl.textContent = peso(revenue);

  if (orderCount === 0) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
      No orders yet today.
    </div></td></tr>`;
    return;
  }

  tbody.innerHTML = orders
    .map((o) => {
      const itemCount = o.order_items.reduce((s, it) => s + it.quantity, 0);
      const time = new Date(o.created_at).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
      const discountBadge =
        o.discount_type && o.discount_type !== 'none'
          ? `<span class="badge badge--green">${o.discount_type === 'senior' ? 'Senior/PWD' : 'Custom'} −${peso(o.discount_amount)}</span>`
          : '—';
      return `<tr>
        <td>#${String(o.order_number).padStart(4, '0')}</td>
        <td>${time}</td>
        <td>${o.cashier?.full_name ?? '—'}</td>
        <td>${itemCount}</td>
        <td><span class="badge badge--teal">${o.payment_method}</span></td>
        <td>${discountBadge}</td>
        <td style="text-align:right; font-weight:700;">${peso(o.total)}</td>
      </tr>`;
    })
    .join('');
}

async function loadLowStock() {
  const tbody = document.getElementById('lowStockBody');
  const { data: products, error } = await supabase
    .from('products')
    .select('name, category, stock, low_stock_threshold')
    .order('stock', { ascending: true });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--red); padding:24px;">Failed to load: ${error.message}</td></tr>`;
    return;
  }

  const lowStock = products.filter((p) => p.stock <= p.low_stock_threshold);
  document.getElementById('statLowStock').textContent = lowStock.length;

  if (lowStock.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--ink-soft); padding:24px;">All products are well stocked.</td></tr>`;
    return;
  }

  tbody.innerHTML = lowStock
    .map(
      (p) => `<tr>
        <td>${p.name}</td>
        <td>${p.category ?? '—'}</td>
        <td style="text-align:right;"><span class="badge ${p.stock === 0 ? 'badge--red' : 'badge--amber'}">${p.stock} left</span></td>
      </tr>`
    )
    .join('');
}

init();
