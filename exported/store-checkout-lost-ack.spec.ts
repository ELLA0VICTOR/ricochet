// Hand-written Ricochet CP1 export sample from run sc-20261218-cp1 (lost-ack), 2026-12-18.
// Invariant: One deliberate checkout creates exactly one saved order for this test customer.
// Run: npx playwright test exported/store-checkout-lost-ack.spec.ts (store with TEST_HOOKS=1).
// Optional BASE_URL override: npx cross-env BASE_URL=http://localhost:4100 playwright test exported/store-checkout-lost-ack.spec.ts
import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:4100';

test('lost confirmation + retry must not create a second order', async ({ page, request }) => {
  const runId = `lost-ack-${crypto.randomUUID()}`;
  const observer = `${BASE}/__test/orders?customer=${runId}`;
  expect(await request.post(`${BASE}/__test/reset`)).toBeOK();

  let n = 0;
  let countBeforeAbort = 0;
  await page.route(/\/api\/orders$/, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    if (++n === 1) {
      await route.fetch();
      const observed = await request.get(observer);
      if (observed.ok()) {
        const body = await observed.json();
        countBeforeAbort = body.orders.length;
      }
      console.log(`lost-ack customer=${runId} commit observed before abort: ${countBeforeAbort > 0} (orders=${countBeforeAbort}, observer HTTP ${observed.status()})`);
      return route.abort('connectionreset');
    }
    return route.continue();
  });

  await page.goto(`${BASE}/?customer=${runId}`);
  const placeOrder = page.getByTestId('place-order');
  const status = page.getByTestId('status');
  await placeOrder.click();
  await expect(status).toHaveText('Something went wrong. Try again.');
  expect(countBeforeAbort, 'commit must be observed before the reply is dropped').toBeGreaterThan(0);
  await placeOrder.click(); // The user retries the same intent.
  await expect(status).toHaveText(/^Order #\d+ confirmed$|^An order was already placed in the last 60 seconds\.$/);

  const res = await request.get(observer);
  expect(res).toBeOK();
  const body = await res.json();
  console.log(`lost-ack customer=${runId} final orders=${body.orders.length}`);
  expect(body.orders.length).toBe(1);
});
