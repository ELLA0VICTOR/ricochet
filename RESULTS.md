# Ricochet CP1 results

## What we found

Ricochet detects the duplicate checkout in its own fixture. On unmodified
Moleculer Conduit, the normal local browser check passed: a single comment
appeared and was still present once after reload. Third-party fault-injection
runs were not performed, so there is no real-app duplicate finding or any
evidence that those fault scenarios passed.

## Store: December 18, 2026

Run group `sc-20261218-cp1`, measured on Windows with Node v24.22.3 and
Playwright Chromium 145.0.7632.6.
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
To rerun the original CP1 specs, now archived under `exported/handwritten/`,
run `npx playwright test exported/handwritten`. On PowerShell systems that
block the npm PowerShell shims, use `npx.cmd cross-env TEST_HOOKS=1 npm.cmd run store:buggy`
and `npx.cmd playwright test exported/handwritten`. To inspect the saved list before the
next reset, open `http://localhost:4100/?customer=<logged-customer>&showOrders=1`.

## Conduit: December 18, 2026

**PASS.** The backend and its bundled React + Redux frontend came from the
same [`moleculerjs/moleculer-examples`](https://github.com/moleculerjs/moleculer-examples)
checkout at `7f36e3518cd9e2f9afb5d708c82758fd2f30de67` (subfolder `conduit`).
The frontend was served at `http://127.0.0.1:4300/` and the backend at
`http://127.0.0.1:4300/api`, with NeDB in memory. No Docker, Postgres or
native Node addons were used. The upstream checkout was left unmodified.

| Playwright Chromium check | Observed |
| --- | --- |
| Register a fresh user | PASS: local `POST /api/users` returned 200 and the signed-in username appeared |
| Create an article, then open it from Global Feed | PASS: local create and article reads returned 200 and the title appeared |
| Post a comment | PASS: local POST returned 200; a local GET on reload returned the same comment and the UI showed it |

The browser allowed only the local origin. It blocked the upstream page's
external CSS/font requests; the public hosted demo API was never used. This
was a happy-path smoke check, not a Conduit lost-ack run.

The RealWorld README's Nitro + Prisma + Zod backend was screened, not run:
its upstream package scripts use Bun for database setup and startup, and
its dependencies include the Prisma libSQL adapter. The Moleculer checkout
provided a single Node process with a bundled frontend and in-memory storage.

Clone from the Ricochet root and install from the target's `conduit` folder:

```sh
git clone --depth 1 https://github.com/moleculerjs/moleculer-examples.git ../ricochet-targets/moleculer-examples
cd ../ricochet-targets/moleculer-examples/conduit
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
```

In PowerShell, use `npm.cmd` if the npm PowerShell shim is blocked. Confirm
`git rev-parse HEAD` matches the tested SHA above before reproducing.

Exact start command, from the target's `conduit` folder:

```sh
node -e "
delete process.env.MONGO_URI;
const util = require('node:util');
util.isArray = Array.isArray;
util.isDate = util.types.isDate;
util.isRegExp = util.types.isRegExp;
const Db = require('moleculer-db');
const Adapter = Db.MemoryAdapter;
Db.MemoryAdapter = class extends Adapter { constructor() { super({ inMemoryOnly: true }); } };
const { ServiceBroker } = require('moleculer');
const broker = new ServiceBroker({ ...require('./moleculer.config'), tracing: false });
broker.loadServices('./services');
Object.assign(broker.getLocalService('api').settings, { ip: '127.0.0.1', port: 4300 });
broker.start().catch(error => { console.error(error); process.exit(1); });
"
```

The launcher selects in-memory NeDB rather than the checkout's default
file-backed storage and binds both UI and API to loopback. The first
registration attempt on Node v24.22.3 returned 500 because legacy NeDB called
the removed `util.isDate`; the process-local compatibility shim above resolved
it. The smoke server was stopped after verification.

## Notes on the CP1 instructions

- The section 10 sample's `status.waitFor()` checks visibility, not which
  request finished. The tests wait for the specific network error before
  retrying and for the terminal status before the final observer read.
- Section 7's illustrative `reply-dropped` event precedes its observer read
  and abort. CP1 measures the actual order: fetch, observe, then abort.
- Section 10's inline `BASE_URL=...` prefix is shell-specific. The optional
  override in the spec uses `cross-env`; the default needs no override.
- The 45-minute CP1 Conduit smoke timebox superseded section 9's two-hour
  adapter checkpoint. No Conduit adapters or later checkpoint features were built.

## CP2: adapter-driven store scan

Measured with `npx ricochet scan --adapter adapters/store-checkout.json` on
Windows. Each cell gives the verdict and final observer count. A completed
scan can report failed invariants without itself exiting with an error.

| Store mode | Baseline | Lost ack | Slow ack | Intent twice |
| --- | --- | --- | --- | --- |
| `buggy` | PASS (1) | FAIL (2) | PASS (1) | PASS (2) |
| `fixed` | PASS (1) | PASS (1) | PASS (1) | PASS (2) |
| `naive` | PASS (1) | PASS (1) | PASS (1) | FAIL (1) |

All three lost-ack runs show a fetched response, then the saved order
observed before abort, then the reply-drop event. With slow ack, all three
show the retry click blocked before delivery and one saved order.
The [buggy sample scan](reports/sample/scan-store-checkout.html) links to
execution JSON, per-step screenshots, and the individual timelines.

## CP3: generated standalone specs

- [Lost ack](exported/store-checkout-lost-ack.spec.ts) was generated from the
  buggy scan run `rc-bd5d1f6c-8897-4cfe-82f8-8817e84f1c15`.
- [Intent twice](exported/store-checkout-intent-twice.spec.ts) was generated
  from the buggy scan run `rc-6659f08d-6bef-4899-b0a0-0dddbdd6b108`.

Both generated files ran directly via `npx playwright test <spec-path>`
while the `src/` directory was temporarily renamed. The source was restored
after all six invocations. Both files import only `@playwright/test`.

| Store mode | Generated lost ack | Generated intent twice |
| --- | --- | --- |
| `buggy` | FAIL (2; exit 1) | PASS (2; exit 0) |
| `fixed` | PASS (1; exit 0) | PASS (2; exit 0) |
| `naive` | PASS (1; exit 0) | FAIL (1; exit 1) |

The generated lost-ack spec logged one order before the abort in every mode.
The failure on buggy came from the final `expected 1, received 2` assertion,
not a timeout or Ricochet import. The intentionally wrong naive fix failed
the generated negative control because it saved only one of two intended orders.

## CP4: real-app baseline

The local Conduit checkout at `7f36e3518cd9e2f9afb5d708c82758fd2f30de67`
was restarted using the exact command in the Conduit section above. With its
frontend and API on `127.0.0.1:4300`, `npx playwright test tests/conduit-baseline.spec.ts`
passed. The test signed up a fresh user, published a fresh article, posted one
comment and confirmed that it appeared once after reload. This was a normal
browser check, not API reset machinery or a fault-injection run. The browser
blocked nonlocal requests and the server was stopped after the test.

| App / journey | Baseline | Lost ack | Slow ack | Intent twice |
| --- | --- | --- | --- | --- |
| Moleculer Conduit — post comment | PASS (1 visible after reload) | Not run | Not run | Not run |
| Moleculer Conduit — favourite article | Not run | Not run | Not run | Not run |
| Moleculer Conduit — create article | PASS (article visible; setup for comment smoke) | Not run | Not run | Not run |

No third-party reproduction adapters or exports were written, and no second
third-party app was tested. No upstream issues, PRs or comments were opened.
The baseline does not establish what the UI permits after a lost reply.
Ricochet's retry can be a manual UI action; automatic retry is not a
prerequisite. No manual retry path after a fault was measured for Conduit.

<!-- ricochet-repeat:begin -->
## CP5: repeatability

Measured from 2026-12-18T07:57:00.423Z (UTC) using `npm run repeat` with the bundled fixture.
Every attempt reset the store and used a fresh run ID. No third-party fault attempts were run.

| Store mode | Scenario | PASS | FAIL | UNVERIFIED | Aggregate | Observed order counts |
| --- | --- | --- | --- | --- | --- | --- |
| `buggy` | `baseline` | 10/10 | 0/10 | 0/10 | PASS | 1 |
| `buggy` | `lost-ack` | 0/10 | 10/10 | 0/10 | FAIL | 2 |
| `buggy` | `slow-ack` | 10/10 | 0/10 | 0/10 | PASS | 1 |
| `buggy` | `intent-twice` | 10/10 | 0/10 | 0/10 | PASS | 2 |
| `fixed` | `baseline` | 10/10 | 0/10 | 0/10 | PASS | 1 |
| `fixed` | `lost-ack` | 10/10 | 0/10 | 0/10 | PASS | 1 |
| `fixed` | `slow-ack` | 10/10 | 0/10 | 0/10 | PASS | 1 |
| `fixed` | `intent-twice` | 10/10 | 0/10 | 0/10 | PASS | 2 |
| `naive` | `baseline` | 10/10 | 0/10 | 0/10 | PASS | 1 |
| `naive` | `lost-ack` | 10/10 | 0/10 | 0/10 | PASS | 1 |
| `naive` | `slow-ack` | 10/10 | 0/10 | 0/10 | PASS | 1 |
| `naive` | `intent-twice` | 0/10 | 10/10 | 0/10 | FAIL | 1 |

<!-- ricochet-repeat:end -->

## CP5: minimizer and tool time

Starting from a padded buggy lost-ack run, `ricochet minimize` replayed each
candidate removal three times and reported **"Minimal over the recorded
steps"** after removing the two wait steps. In a stricter run against the
padded adapter it also removed the quantity preview steps before reaching the
30-replay cap; both exports stayed red on `buggy` and green on `fixed` in the
local CI check. Padding steps live in
[`adapters/store-checkout-padded.json`](adapters/store-checkout-padded.json).

**Time to a failing regression test: tool** — a fresh-command measurement of
`ricochet scan` + `ricochet minimize` + `ricochet export` on the store took
**109.5 seconds** (fixture startup excluded; scan, minimization replays, and
report/export included). Raw evidence is in
`reports/cp5-tool-time.json`. Manual row: pending: Victor's self-benchmark.
No real-app FAIL existed to time.

## CP5: local CI equivalent

`npm run build`, then `npm run ci:store -- buggy` (54.9 s) and
`npm run ci:store -- fixed` (51.8 s) both passed. Each run scans
`adapters/store-checkout.json`, asserts the exact scenario verdicts, runs all
three exported specs — including the minimized padded lost-ack spec — and
requires the buggy failures to be `Expected: 1 / Received: 2` count
assertions, not timeouts or setup errors. The GitHub workflow mirrors this in
`.github/workflows/ricochet.yml`, and a copy-paste template for other teams is
in `examples/ci-for-your-app.yml`.
