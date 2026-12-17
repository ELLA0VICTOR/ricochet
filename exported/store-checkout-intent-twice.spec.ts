// Hand-written Ricochet CP1 export sample from run sc-20261218-cp1 (intent-twice), 2026-12-18.
// Invariant: Two deliberate checkouts create two saved orders for this test customer.
// Run: npx playwright test exported/store-checkout-intent-twice.spec.ts (store with TEST_HOOKS=1).
import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:4100';

test('two separate purchase intents must create two orders', async ({ page, request }) => {
  const runId = `intent-twice-${crypto.randomUUID()}`;
  expect(await request.post(`${BASE}/__test/reset`)).toBeOK();

  await page.goto(`${BASE}/?customer=${runId}`);
  const placeOrder = page.getByTestId('place-order');
  const status = page.getByTestId('status');
  await placeOrder.click();
  await expect(status).toHaveText(/^Order #\d+ confirmed$/);
  await page.getByTestId('buy-again').click();
  await placeOrder.click();
  await expect(status).toHaveText(/^Order #\d+ confirmed$|^An order was already placed in the last 60 seconds\.$/);

  const res = await request.get(`${BASE}/__test/orders?customer=${runId}`);
  expect(res).toBeOK();
  const body = await res.json();
  console.log(`intent-twice customer=${runId} final orders=${body.orders.length}`);
  expect(body.orders.length).toBe(2);
});
