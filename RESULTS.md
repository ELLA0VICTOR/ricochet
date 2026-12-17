# Ricochet CP1 results

## Store: December 18, 2026

Measured on Windows with Node v24.22.3 and Playwright Chromium 145.0.7632.6.
Each table cell shows the Playwright verdict and the final saved-order count
observed for that run's customer.

| Store mode | Lost acknowledgement + retry | Two deliberate purchases |
| --- | --- | --- |
| `buggy` | FAIL (2) | PASS (2) |
| `fixed` | PASS (1) | PASS (2) |
| `naive` | PASS (1) | FAIL (1) |

In all three lost-ack runs, the observer returned one order (HTTP 200) after
`route.fetch()` and **before** `route.abort('connectionreset')`. Chromium
displayed the network error, then the user could retry. No fallback reply-drop
switch was needed. In `naive`, HTTP 409 keeps the lost-ack count at one, but
also rejects the second deliberate purchase.

- [Buggy: two saved orders](reports/sample/store-buggy-lost-ack.png)
- [Fixed: one saved order](reports/sample/store-fixed-lost-ack.png)

In one terminal, start a mode with `npx cross-env TEST_HOOKS=1 npm run store:buggy`
(substitute `store:fixed` or `store:naive` after stopping the previous server).
In another, run `npx playwright test exported`. On PowerShell systems that
block the npm PowerShell shims, use `npx.cmd cross-env TEST_HOOKS=1 npm.cmd run store:buggy`
and `npx.cmd playwright test exported`. To inspect the saved list before the
next reset, open `http://localhost:4100/?customer=<logged-customer>&showOrders=1`.
