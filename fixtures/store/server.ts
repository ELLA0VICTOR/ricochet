import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';

const port = 4100;
const mode = process.env.STORE_MODE ?? 'buggy';
if (mode !== 'buggy' && mode !== 'fixed' && mode !== 'naive') {
  throw new Error(`Unknown STORE_MODE: ${mode}`);
}
const testHooks = process.env.TEST_HOOKS === '1';
const publicDir = join(__dirname, 'public');
const index = readFileSync(join(publicDir, 'index.html'), 'utf8')
  .replace('__STORE_MODE__', mode)
  .replace('__TEST_HOOKS__', testHooks ? '1' : '0');

type Order = { id: number; customer: string; createdAt: number };
const orders: Order[] = [];
const ordersByIntent = new Map<string, Order>();
let nextId = 1;

const app = express();
app.use(express.json());
app.get(['/', '/index.html'], (_req, res) => {
  res.set('Cache-Control', 'no-store').type('html').send(index);
});
app.use(express.static(publicDir, { index: false }));

app.post('/api/orders', (req, res) => {
  const customer: unknown = req.body?.customer;
  if (typeof customer !== 'string' || !customer.trim()) {
    res.status(400).json({ error: 'A customer is required.' });
    return;
  }

  let intent: string | undefined;
  if (mode === 'fixed') {
    const key = req.get('Idempotency-Key');
    if (!key?.trim()) {
      res.status(400).json({ error: 'An Idempotency-Key is required.' });
      return;
    }
    intent = JSON.stringify([customer, key]);
    const existing = ordersByIntent.get(intent);
    if (existing) {
      res.status(200).json(existing);
      return;
    }
  }

  const now = Date.now();
  if (mode === 'naive' && orders.some((order) =>
    order.customer === customer && now - order.createdAt < 60_000
  )) {
    res.status(409).json({ error: 'An order was already placed in the last 60 seconds.' });
    return;
  }

  // Save the order before sending its acknowledgement.
  const order = { id: nextId++, customer, createdAt: now };
  orders.push(order);
  if (intent !== undefined) ordersByIntent.set(intent, order);
  res.status(201).json(order);
});

if (testHooks) {
  app.post('/__test/reset', (_req, res) => {
    orders.length = 0;
    ordersByIntent.clear();
    nextId = 1;
    res.sendStatus(204);
  });
  app.get('/__test/orders', (req, res) => {
    const customer = req.query.customer;
    if (typeof customer !== 'string' || !customer.trim()) {
      res.status(400).json({ error: 'A customer is required.' });
      return;
    }
    res.set('Cache-Control', 'no-store').json({
      orders: orders.filter((order) => order.customer === customer),
    });
  });
}

app.listen(port, '127.0.0.1').once('listening', () => {
  console.log(`Ricochet store (${mode}) at http://localhost:${port}; test hooks ${testHooks ? 'on' : 'off'}`);
});
