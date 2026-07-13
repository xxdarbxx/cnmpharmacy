import { supabase, requireSession, signOut } from '/shared/supabase-client.js';

const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;

let isOwner = false;
let allProducts = [];

async function init() {
  const session = await requireSession();
  if (!session) return;
  const { profile } = session;
  isOwner = profile.role === 'owner';

  document.getElementById('userName').textContent = profile.full_name;
  document.getElementById('userRole').textContent = profile.role;
  document.getElementById('userInitials').textContent = profile.full_name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  if (!isOwner) {
    document.querySelectorAll('[data-owner-only]').forEach((el) => el.remove());
  }

  document.getElementById('logoutBtn').addEventListener('click', () => signOut());
  document.getElementById('searchInput').addEventListener('input', (e) => renderProducts(e.target.value));

  if (isOwner) {
    document.getElementById('addProductBtn').addEventListener('click', () => openModal());
    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('productModal').addEventListener('click', (e) => {
      if (e.target.id === 'productModal') closeModal();
    });
    document.getElementById('productForm').addEventListener('submit', saveProduct);
  }

  await loadProducts();
}

async function loadProducts() {
  const tbody = document.getElementById('productsBody');
  const { data, error } = await supabase.from('products').select('*').order('name', { ascending: true });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--red); padding:24px;">Failed to load products: ${error.message}</td></tr>`;
    return;
  }

  allProducts = data;
  renderProducts();
}

function renderProducts(filter = '') {
  const tbody = document.getElementById('productsBody');
  const q = filter.trim().toLowerCase();
  const rows = allProducts.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || (p.barcode ?? '').toLowerCase().includes(q)
  );

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
      No products found.
    </div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((p) => {
      const stockBadge =
        p.stock === 0
          ? `<span class="badge badge--red">Out of stock</span>`
          : p.stock <= p.low_stock_threshold
          ? `<span class="badge badge--amber">${p.stock} left</span>`
          : `<span class="badge badge--green">${p.stock} in stock</span>`;

      const actions = isOwner
        ? `<td style="text-align:right;">
            <button class="btn btn--outline btn--sm" data-edit="${p.id}">Edit</button>
            <button class="btn btn--danger btn--sm" data-delete="${p.id}">Delete</button>
          </td>`
        : '';

      return `<tr>
        <td style="font-weight:600;">${p.name}</td>
        <td>${p.barcode ?? '—'}</td>
        <td>${p.category ?? '—'}</td>
        <td style="text-align:right;">${peso(p.price)}</td>
        <td style="text-align:right;">${stockBadge}</td>
        ${actions}
      </tr>`;
    })
    .join('');

  if (isOwner) {
    tbody.querySelectorAll('[data-edit]').forEach((btn) =>
      btn.addEventListener('click', () => openModal(btn.dataset.edit))
    );
    tbody.querySelectorAll('[data-delete]').forEach((btn) =>
      btn.addEventListener('click', () => deleteProduct(btn.dataset.delete))
    );
  }
}

function openModal(productId = null) {
  const form = document.getElementById('productForm');
  form.reset();
  document.getElementById('productError').classList.remove('show');
  document.getElementById('productId').value = '';
  document.getElementById('lowStockThreshold').value = 10;

  if (productId) {
    const p = allProducts.find((x) => x.id === productId);
    document.getElementById('modalTitle').textContent = 'Edit Product';
    document.getElementById('productId').value = p.id;
    document.getElementById('name').value = p.name;
    document.getElementById('barcode').value = p.barcode ?? '';
    document.getElementById('category').value = p.category ?? '';
    document.getElementById('price').value = p.price;
    document.getElementById('stock').value = p.stock;
    document.getElementById('lowStockThreshold').value = p.low_stock_threshold;
  } else {
    document.getElementById('modalTitle').textContent = 'Add Product';
  }

  document.getElementById('productModal').classList.add('open');
}

function closeModal() {
  document.getElementById('productModal').classList.remove('open');
}

async function saveProduct(e) {
  e.preventDefault();
  const errorBox = document.getElementById('productError');
  errorBox.classList.remove('show');

  const id = document.getElementById('productId').value;
  const payload = {
    name: document.getElementById('name').value.trim(),
    barcode: document.getElementById('barcode').value.trim() || null,
    category: document.getElementById('category').value.trim() || null,
    price: Number(document.getElementById('price').value),
    stock: Number(document.getElementById('stock').value),
    low_stock_threshold: Number(document.getElementById('lowStockThreshold').value) || 10,
    updated_at: new Date().toISOString(),
  };

  const saveBtn = document.getElementById('saveProductBtn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  const { error } = id
    ? await supabase.from('products').update(payload).eq('id', id)
    : await supabase.from('products').insert(payload);

  saveBtn.disabled = false;
  saveBtn.textContent = 'Save Product';

  if (error) {
    errorBox.textContent = error.message.includes('duplicate')
      ? 'That barcode is already used by another product.'
      : `Could not save product: ${error.message}`;
    errorBox.classList.add('show');
    return;
  }

  closeModal();
  await loadProducts();
}

async function deleteProduct(id) {
  if (!confirm('Delete this product? This cannot be undone.')) return;
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) {
    alert(`Could not delete product: ${error.message}`);
    return;
  }
  await loadProducts();
}

init();
