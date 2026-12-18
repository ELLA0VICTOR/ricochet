const params = new URLSearchParams(location.search);
const customer = params.get('customer') || crypto.randomUUID();
const { mode, testHooks } = document.body.dataset;
if (testHooks === '1' && params.get('previewQuantity') === '1') {
  document.querySelector('#quantity-preview').hidden = false;
}
const placeOrder = document.querySelector('[data-testid="place-order"]');
const buyAgain = document.querySelector('[data-testid="buy-again"]');
const status = document.querySelector('[data-testid="status"]');
const newIntent = () => mode === 'fixed' ? crypto.randomUUID() : null;
let intentKey = newIntent();

function showStatus(text, kind) {
  status.textContent = text;
  status.dataset.kind = kind;
  status.hidden = false;
}

placeOrder.addEventListener('click', async () => {
  if (placeOrder.disabled || placeOrder.hidden) return;
  placeOrder.disabled = true;
  status.hidden = true;
  const headers = { 'Content-Type': 'application/json' };
  if (intentKey) headers['Idempotency-Key'] = intentKey;

  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers,
      body: JSON.stringify({ customer }),
    });
    if (response.status === 409) {
      const { error } = await response.json();
      showStatus(error, 'error');
      return;
    }
    if (!response.ok) throw new Error(`Order request returned ${response.status}`);
    const order = await response.json();
    showStatus(`Order #${order.id} confirmed`, 'success');
    placeOrder.hidden = true;
    buyAgain.hidden = false;
  } catch {
    // Preserve this intent when delivery of the acknowledgement is uncertain.
    showStatus('Something went wrong. Try again.', 'error');
  } finally {
    placeOrder.disabled = false;
    if (showOrderView) void refreshOrderList();
  }
});

buyAgain.addEventListener('click', () => {
  intentKey = newIntent();
  buyAgain.hidden = true;
  status.hidden = true;
  placeOrder.hidden = false;
  placeOrder.focus();
});

// Opt-in, test-only view of the independent observer, not of checkout responses.
const showOrderView = testHooks === '1' && params.get('showOrders') === '1';
async function refreshOrderList() {
  const count = document.querySelector('#order-count');
  const list = document.querySelector('#order-list');
  try {
    const response = await fetch(`/__test/orders?customer=${encodeURIComponent(customer)}`);
    if (!response.ok) throw new Error(`Observer returned ${response.status}`);
    const { orders } = await response.json();
    count.textContent = `${orders.length} saved ${orders.length === 1 ? 'order' : 'orders'}`;
    list.replaceChildren(...orders.map(({ id }) => {
      const item = document.createElement('li');
      const label = document.createElement('strong');
      label.textContent = `Order #${id}`;
      const product = document.createElement('span');
      product.textContent = 'Harmattan Lamp';
      item.append(label, product);
      return item;
    }));
  } catch {
    count.textContent = 'Could not read saved orders.';
    list.replaceChildren();
  }
}

if (showOrderView) {
  document.querySelector('#order-mode').textContent = `Mode: ${mode}`;
  document.querySelector('#order-customer').textContent = `Customer: ${customer}`;
  document.querySelector('#order-view').hidden = false;
  void refreshOrderList();
}
