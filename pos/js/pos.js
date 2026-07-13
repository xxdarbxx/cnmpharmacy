import { supabase, requireSession, signOut } from '/shared/supabase-client.js';

const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;

let currentUser = null;
let allProducts = [];
let cart = []; // [{ product_id, name, price, quantity, stock }]
let paymentMethod = 'cash';
let discountType = 'none'; // 'none' | 'senior' | 'custom'
let customDiscountPercent = 0;

function computeTotals() {
  const subtotal = cart.reduce((s, c) => s + c.quantity * c.price, 0);
  const discountPercent = discountType === 'senior' ? 20 : discountType === 'custom' ? customDiscountPercent : 0;
  const discountAmount = Math.min(subtotal * (discountPercent / 100), subtotal);
  const total = subtotal - discountAmount;
  return { subtotal, discountPercent, discountAmount, total };
}

async function init() {
  const session = await requireSession();
  if (!session) return;
  currentUser = session;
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

  if (profile.role !== 'owner') {
    document.querySelectorAll('[data-owner-only]').forEach((el) => el.remove());
  }

  document.getElementById('logoutBtn').addEventListener('click', () => signOut());
  document.getElementById('clearCartBtn').addEventListener('click', clearCart);
  document.getElementById('checkoutBtn').addEventListener('click', checkout);
  document.getElementById('productSearch').addEventListener('input', (e) => renderProductGrid(e.target.value));
  document.getElementById('searchToggleBtn').addEventListener('click', () => {
    document.getElementById('productSearch').focus();
  });

  document.querySelectorAll('#paymentSelect button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#paymentSelect button').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      paymentMethod = btn.dataset.method;
    });
  });

  const customDiscountInput = document.getElementById('customDiscountInput');
  document.querySelectorAll('#discountSelect button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#discountSelect button').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      discountType = btn.dataset.discount;
      customDiscountInput.classList.toggle('hidden', discountType !== 'custom');
      if (discountType === 'custom') {
        customDiscountInput.focus();
      } else {
        customDiscountPercent = 0;
      }
      renderCart();
    });
  });

  customDiscountInput.addEventListener('input', () => {
    customDiscountPercent = Math.max(0, Math.min(100, Number(customDiscountInput.value) || 0));
    renderCart();
  });

  const barcodeInput = document.getElementById('barcodeInput');
  barcodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleBarcodeScan(barcodeInput.value.trim());
      barcodeInput.value = '';
    }
  });
  barcodeInput.focus();

  await loadProducts();
}

async function loadProducts() {
  const { data, error } = await supabase.from('products').select('*').order('name', { ascending: true });
  if (error) {
    document.getElementById('productGrid').innerHTML = `<p style="color:var(--red); grid-column:1/-1; text-align:center; padding:24px;">Failed to load products: ${error.message}</p>`;
    return;
  }
  allProducts = data;
  renderProductGrid();
}

function renderProductGrid(filter = '') {
  const grid = document.getElementById('productGrid');
  const q = filter.trim().toLowerCase();
  const rows = allProducts.filter((p) => !q || p.name.toLowerCase().includes(q));

  if (rows.length === 0) {
    grid.innerHTML = `<p style="color:var(--ink-soft); grid-column:1/-1; text-align:center; padding:24px;">No products found.</p>`;
    return;
  }

  grid.innerHTML = rows
    .map(
      (p) => `<button class="product-tile" data-id="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>
        <div class="product-tile__icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        </div>
        <strong>${p.name}</strong>
        <span>${p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}</span>
        <span class="price">${peso(p.price)}</span>
      </button>`
    )
    .join('');

  grid.querySelectorAll('.product-tile').forEach((btn) => {
    btn.addEventListener('click', () => {
      addToCart(btn.dataset.id);
      refocusBarcodeInput();
    });
  });
}

function handleBarcodeScan(barcode) {
  if (!barcode) return;
  const product = allProducts.find((p) => p.barcode === barcode);
  if (!product) {
    showScanMessage(`No product found for barcode "${barcode}".`, false);
    return;
  }
  if (product.stock <= 0) {
    showScanMessage(`${product.name} is out of stock.`, false);
    return;
  }
  addToCart(product.id);
  showScanMessage(`Added: ${product.name}`, true);
}

function refocusBarcodeInput() {
  document.getElementById('barcodeInput').focus();
}

function showScanMessage(text, success) {
  const el = document.getElementById('scanMessage');
  el.textContent = text;
  el.style.display = 'block';
  el.style.background = success ? 'var(--green-light)' : 'var(--red-light)';
  el.style.color = success ? '#4a7a1e' : 'var(--red)';
  clearTimeout(showScanMessage._t);
  showScanMessage._t = setTimeout(() => {
    el.style.display = 'none';
  }, 2500);
}

function addToCart(productId) {
  const product = allProducts.find((p) => p.id === productId);
  if (!product || product.stock <= 0) return;

  const existing = cart.find((c) => c.product_id === productId);
  const currentQty = existing ? existing.quantity : 0;

  if (currentQty + 1 > product.stock) {
    showScanMessage(`Only ${product.stock} of ${product.name} left in stock.`, false);
    return;
  }

  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      product_id: product.id,
      name: product.name,
      price: Number(product.price),
      quantity: 1,
      stock: product.stock,
    });
  }
  renderCart();
}

function changeQty(productId, delta) {
  const item = cart.find((c) => c.product_id === productId);
  if (!item) return;
  const next = item.quantity + delta;
  if (next <= 0) {
    cart = cart.filter((c) => c.product_id !== productId);
  } else if (next > item.stock) {
    showScanMessage(`Only ${item.stock} of ${item.name} left in stock.`, false);
    return;
  } else {
    item.quantity = next;
  }
  renderCart();
}

function removeFromCart(productId) {
  cart = cart.filter((c) => c.product_id !== productId);
  renderCart();
}

function resetDiscount() {
  discountType = 'none';
  customDiscountPercent = 0;
  document.getElementById('customDiscountInput').value = '';
  document.getElementById('customDiscountInput').classList.add('hidden');
  document.querySelectorAll('#discountSelect button').forEach((b) => b.classList.remove('selected'));
  document.querySelector('#discountSelect button[data-discount="none"]').classList.add('selected');
}

function clearCart() {
  cart = [];
  resetDiscount();
  renderCart();
  refocusBarcodeInput();
}

function renderCart() {
  const container = document.getElementById('cartItems');
  const checkoutBtn = document.getElementById('checkoutBtn');

  if (cart.length === 0) {
    container.innerHTML = `<div class="cart-empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
      Cart is empty. Scan or tap a product to begin.
    </div>`;
    checkoutBtn.disabled = true;
  } else {
    container.innerHTML = cart
      .map(
        (item) => `<div class="cart-item">
          <div class="cart-item__info">
            <strong>${item.name}</strong>
            <span>${peso(item.price)} each</span>
          </div>
          <div class="qty-control">
            <button data-decr="${item.product_id}">−</button>
            <span>${item.quantity}</span>
            <button data-incr="${item.product_id}">+</button>
          </div>
          <button class="cart-item__remove" data-remove="${item.product_id}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14z"/></svg>
          </button>
        </div>`
      )
      .join('');

    container.querySelectorAll('[data-incr]').forEach((b) => b.addEventListener('click', () => { changeQty(b.dataset.incr, 1); refocusBarcodeInput(); }));
    container.querySelectorAll('[data-decr]').forEach((b) => b.addEventListener('click', () => { changeQty(b.dataset.decr, -1); refocusBarcodeInput(); }));
    container.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => { removeFromCart(b.dataset.remove); refocusBarcodeInput(); }));
    checkoutBtn.disabled = false;
  }

  const totalItems = cart.reduce((s, c) => s + c.quantity, 0);
  const { subtotal, discountPercent, discountAmount, total } = computeTotals();

  document.getElementById('summaryItems').textContent = totalItems;
  document.getElementById('summarySubtotal').textContent = peso(subtotal);
  document.getElementById('summaryTotal').textContent = peso(total);

  const discountRow = document.getElementById('discountRow');
  if (discountAmount > 0) {
    discountRow.style.display = 'flex';
    document.getElementById('discountLabel').textContent = `Discount (${discountPercent}%)`;
    document.getElementById('summaryDiscount').textContent = `-${peso(discountAmount)}`;
  } else {
    discountRow.style.display = 'none';
  }
}

async function checkout() {
  if (cart.length === 0) return;
  const checkoutBtn = document.getElementById('checkoutBtn');
  checkoutBtn.disabled = true;
  checkoutBtn.textContent = 'Processing…';

  const { subtotal, discountAmount, total } = computeTotals();

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .insert({
      cashier_id: currentUser.user.id,
      subtotal,
      discount_type: discountType,
      discount_amount: discountAmount,
      total,
      payment_method: paymentMethod,
    })
    .select()
    .single();

  if (orderError) {
    alert(`Could not create order: ${orderError.message}`);
    checkoutBtn.disabled = false;
    checkoutBtn.textContent = 'Complete Sale';
    return;
  }

  const items = cart.map((c) => ({
    order_id: order.id,
    product_id: c.product_id,
    product_name: c.name,
    quantity: c.quantity,
    unit_price: c.price,
    subtotal: c.quantity * c.price,
  }));

  const { error: itemsError } = await supabase.from('order_items').insert(items);

  checkoutBtn.disabled = false;
  checkoutBtn.textContent = 'Complete Sale';

  if (itemsError) {
    alert(`Order created, but items failed to save: ${itemsError.message}`);
    return;
  }

  showToast(`Sale #${String(order.order_number).padStart(4, '0')} completed — ${peso(total)}`);
  clearCart();
  await loadProducts();
}

function showToast(text) {
  const toast = document.getElementById('toast');
  document.getElementById('toastText').textContent = text;
  toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('show'), 3500);
}

init();
