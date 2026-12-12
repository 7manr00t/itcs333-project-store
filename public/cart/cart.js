'use strict';

const cartState = {
  products: new Map(),
  lines: [],
};

function money(n) {
  return '$' + Number(n).toFixed(2);
}

function showNotice(html) {
  const el = document.getElementById('notice');
  el.innerHTML = html;
  el.style.display = 'block';
}

function hideNotice() {
  document.getElementById('notice').style.display = 'none';
}

async function readJson(res) {
  try {
    return await res.json();
  } catch (e) {
    return {};
  }
}

function jsonOptions(method, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' };
  if (body !== undefined) opts.body = JSON.stringify(body);
  return opts;
}

function productName(id) {
  const p = cartState.products.get(id);
  return p ? p.name : 'Product #' + id;
}

async function loadCatalog() {
  const res = await apiFetch('/api/catalog/products');
  const select = document.getElementById('add-product');
  if (!res || !res.ok) {
    select.innerHTML = '<option value="">Catalog unavailable</option>';
    select.disabled = true;
    return;
  }
  const body = await readJson(res);
  (body.data || []).forEach((p) => cartState.products.set(Number(p.id), p));
  select.disabled = false;
  select.innerHTML = (body.data || []).map((p) =>
    `<option value="${Number(p.id)}">${escapeHtml(p.name)} — ${money(p.price)}</option>`
  ).join('');
}

async function loadCart() {
  const res = await apiFetch('/api/cart', { credentials: 'same-origin' });
  if (!res) {
    renderCart([], 0);
    return;
  }
  if (res.status === 401) {
    showNotice('Please <a href="/auth/">log in</a> to view your cart.');
    document.getElementById('add-form').hidden = true;
    renderCart([], 0);
    return;
  }
  const body = await readJson(res);
  hideNotice();
  document.getElementById('add-form').hidden = false;
  renderCart(body.data || [], body.total || 0);
}

function renderCart(lines, total) {
  cartState.lines = lines;
  const table = document.getElementById('cart-table');
  const empty = document.getElementById('cart-empty');
  const tbody = document.getElementById('cart-body');

  table.hidden = lines.length === 0;
  empty.hidden = lines.length !== 0;
  document.getElementById('cart-total').textContent = money(total);
  document.getElementById('checkout-btn').disabled = lines.length === 0;

  tbody.innerHTML = lines.map((l) => `
    <tr data-id="${Number(l.id)}">
      <td>${escapeHtml(productName(Number(l.product_id)))}</td>
      <td class="num">${money(l.unit_price)}</td>
      <td class="num"><input type="number" min="1" value="${Number(l.qty)}" class="qty-input" aria-label="Quantity"></td>
      <td class="num">${money(l.subtotal)}</td>
      <td class="num"><button type="button" class="danger remove-btn">Remove</button></td>
    </tr>`).join('');
}

async function addToCart(event) {
  event.preventDefault();
  const errorEl = document.getElementById('add-error');
  errorEl.textContent = '';
  const productId = Number(document.getElementById('add-product').value);
  const qty = Number(document.getElementById('add-qty').value);

  const res = await apiFetch('/api/cart', jsonOptions('POST', { product_id: productId, qty }));
  if (!res) return;
  const body = await readJson(res);
  if (res.status === 422) {
    errorEl.textContent = Object.values(body.fields || {}).join(', ') || 'Invalid input';
    return;
  }
  if (res.status === 404) {
    errorEl.textContent = 'Product not found';
    return;
  }
  if (res.status === 401) {
    showNotice('Please <a href="/auth/">log in</a> to add items.');
    return;
  }
  document.getElementById('add-qty').value = 1;
  await loadCart();
}

async function updateQty(lineId, qty) {
  if (!Number.isInteger(qty) || qty < 1) {
    await loadCart();
    return;
  }
  const res = await apiFetch(`/api/cart/${lineId}`, jsonOptions('PATCH', { qty }));
  if (!res) return;
  await loadCart();
}

async function removeLine(lineId) {
  const res = await apiFetch(`/api/cart/${lineId}`, jsonOptions('DELETE'));
  if (!res) return;
  await loadCart();
}

async function checkout() {
  const btn = document.getElementById('checkout-btn');
  btn.disabled = true;
  const res = await apiFetch('/api/orders', jsonOptions('POST'));
  if (!res) {
    btn.disabled = false;
    return;
  }
  const body = await readJson(res);
  if (res.status === 201) {
    window.location.href = '/orders/';
    return;
  }
  if (res.status === 409) {
    showNotice(`Not enough stock for ${escapeHtml(productName(Number(body.product_id)))}.`);
  } else {
    showNotice('Checkout failed. Please try again.');
  }
  btn.disabled = false;
}

function bindCartEvents() {
  document.getElementById('add-form').addEventListener('submit', addToCart);
  document.getElementById('checkout-btn').addEventListener('click', checkout);

  const tbody = document.getElementById('cart-body');
  tbody.addEventListener('change', (e) => {
    if (!e.target.classList.contains('qty-input')) return;
    const lineId = Number(e.target.closest('tr').dataset.id);
    updateQty(lineId, Number(e.target.value));
  });
  tbody.addEventListener('click', (e) => {
    if (!e.target.classList.contains('remove-btn')) return;
    const lineId = Number(e.target.closest('tr').dataset.id);
    removeLine(lineId);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  bindCartEvents();
  await loadCatalog();
  await loadCart();
});
