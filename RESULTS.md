# Ricochet results

## What we found

**Ricochet found a real duplicate in `moleculerjs/moleculer-examples` at
`7f36e3518cd9e2f9afb5d708c82758fd2f30de67` when posting a comment after a lost
or slow acknowledgement.** The server saved one comment before the reply was
withheld; retrying the same text through the real UI saved a second comment.
Both comment fault scenarios reproduced in 10/10 fresh runs. Creating an
article after a lost reply also saved two articles in 10/10 fresh runs.
Favouriting an article after a lost reply remained idempotent: one saved
favourite and `article.favorited: true`, 1/1 run. The same duplicate-article
pattern reproduced in a second stack, Express + Sequelize + SQLite + Next.js
at `b7f8b80`: 10/10 FAIL with two saved articles after a lost reply.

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

The RealWorld README's Nitro + Prisma + Zod backend was screened and excluded:
its upstream package scripts use Bun for database setup and startup, and
its dependencies include the Prisma libSQL adapter. The Moleculer checkout
provided a single Node process with a bundled frontend and in-memory storage.

The CP6 quick-start launcher, from the Ricochet root, is
`npm run conduit:moleculer`. It fetches the exact revision above, installs
the dependencies in the sibling `ricochet-targets` folder, and starts
on `127.0.0.1:4300`. The original CP1 install from the target's `conduit`
folder was:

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

| App / journey | Baseline | Fault scenario | Verdict | Observed |
| --- | --- | --- | --- | --- |
| Moleculer Conduit — post comment | PASS (1 after reload) | lost-ack | FAIL | 2 comments |
| Moleculer Conduit — post comment | PASS (1 after reload) | slow-ack | FAIL | 2 comments |
| Moleculer Conduit — post comment | PASS (1 after reload) | intent-twice | PASS | 2 comments |
| Moleculer Conduit — favourite article | PASS (1, favorited true) | lost-ack | PASS | 1 favourite |
| Moleculer Conduit — create article | PASS (1 article) | lost-ack | FAIL | 2 articles |
| Express Conduit — publish article | PASS (1 article) | lost-ack | FAIL | 2 articles |
| Express Conduit — favourite article | PASS (1, favorited true) | lost-ack | PASS | 1 favourite |

The fault runs below use separate adapters and exports; this baseline alone
does not establish what the UI permits after a lost reply. No upstream
issues, PRs or comments were opened.

## CP4 fault runs: Moleculer Conduit

Local target: `https://github.com/moleculerjs/moleculer-examples` at
`7f36e3518cd9e2f9afb5d708c82758fd2f30de67`, subfolder `conduit`, served at
`http://127.0.0.1:4300` with in-memory NeDB. The exact start command is in
the Conduit section above; the target checkout was not modified.

Each reset registers a fresh user through `POST /api/users` using
`{{runId}}` as username/email, captures the returned JWT, and (for comment
and favourite) seeds an article through `POST /api/articles` using that
token. The browser logs in through the real sign-in form with the same
generated credentials. The observer reads the local API only.

| Action | Scenario | Verdict | Saved count | Retry path after fault |
| --- | --- | --- | --- | --- |
| Post comment | baseline | PASS | 1 | none |
| Post comment | lost-ack | **FAIL** | 2 | **2:** box was cleared; retype same text and click Post Comment |
| Post comment | slow-ack | **FAIL** | 2 | **2:** during held reply, box was cleared and Post Comment enabled; retype same text and click it |
| Post comment | intent-twice | PASS | 2 | none; two deliberate comments with distinct text |
| Favourite article | baseline | PASS | 1 (favorited true) | none |
| Favourite article | lost-ack | PASS | 1 (favorited true) | **1:** heart button remained clickable; click it again (API returned 400 already-favourited) |
| Publish article | baseline | PASS | 1 | none |
| Publish article | lost-ack | **FAIL** | 2 | **3:** editor stayed stuck with Publish disabled; reload editor, refill the same title/description/body, publish once |

Repeatability of every Conduit FAIL, 10 fresh runs each:

- `conduit-comment` lost-ack on `7f36e35`: **10/10 FAIL (2 saved comments)**.
- `conduit-comment` slow-ack on `7f36e35`: **10/10 FAIL (2 saved comments)**.
- `conduit-article` lost-ack on `7f36e35`: **10/10 FAIL (2 saved articles)**.
- `conduit-favorite` lost-ack: **1/1 PASS (1 saved favourite, favorited true)**.

Standalone exports (plain `npx playwright test`, `src/` temporarily renamed):
[comment lost-ack](exported/conduit-comment-lost-ack.spec.ts),
[comment slow-ack](exported/conduit-comment-slow-ack.spec.ts), and
[article lost-ack](exported/conduit-article-lost-ack.spec.ts). All three failed
on the expected count assertion (`Expected: 1`, `Received: 2`) with Ricochet
source unavailable. The [comment scan](reports/sample/scan-conduit-comment.html)
records all four comment scenarios.

General adapter support added for these runs: templated reset headers/bodies
with response captures (`{{token}}`, `{{slug}}`), observer headers and array
filtering (`contains` plus per-item `equals`), observer `equals` checks,
`reload` steps, and immediate fill during slow-ack holds. The browser runner
also waits for matching operations to settle before reading the observer.
These are covered by schema/export unit tests.

## CP4 fault runs: Express + Sequelize + Next.js Conduit

Second local target (different backend stack and database):
`https://github.com/cirosantilli/node-express-sequelize-nextjs-realworld-example-app`
at `b7f8b80dec84ec6472487fe11585bb3b99e0818e` (Express 4, Sequelize 6,
SQLite `db.sqlite3`, Next.js 12, bundled frontend/API on one process).
The upstream checkout was not edited. It declares Node 14 in `engines`, but
ran locally on Node v24.22.3; npm installed 1239 packages and the SQLite N-API
binding loaded without rebuilding.

The CP6 quick-start launcher, from the Ricochet root, is
`npm run conduit:express`. It fetches that exact revision, installs the
dependencies in the sibling `ricochet-targets` folder, and binds to
`127.0.0.1:4301`. The original CP4 manual setup was:

```sh
git clone --depth 1 https://github.com/cirosantilli/node-express-sequelize-nextjs-realworld-example-app.git ../ricochet-targets/express-sequelize-nextjs-realworld
cd ../ricochet-targets/express-sequelize-nextjs-realworld
npm install --no-audit --no-fund --legacy-peer-deps
```

Use the launcher above to start the app with the local UI/API origin
`http://127.0.0.1:4301`. It uses a SQLite file in the target checkout.

| Action | Scenario | Verdict | Saved count | Retry path after fault |
| --- | --- | --- | --- | --- |
| Publish article | baseline | PASS | 1 | none |
| Publish article | lost-ack | **FAIL** | 2 | **3:** editor stuck with Publish disabled; reload `/editor`, refill same title/description/body, publish once |
| Favourite article | baseline | PASS | 1 (favorited true) | none |
| Favourite article | lost-ack | PASS | 1 (favorited true) | **1:** heart button remained clickable; click again (server returned 200 and UI count updated) |

Repeatability of the second-app FAIL:

- `express-article` lost-ack on `b7f8b80`: **10/10 FAIL (2 saved articles)** in
  the stabilized run.
- An initial 10-run attempt before local-image handling gave 7 FAIL and
  3 UNVERIFIED: clicking `New Article` timed out while the dev server kept
  retrying a blocked remote avatar. The runner now serves a local 1x1 image
  for non-local image requests and waits for `domcontentloaded`; the rerun
  above produced 10/10 expected failures. The preliminary unverified results
  are retained in `reports/` and are not counted as failures.
- `express-favorite` lost-ack: **1/1 PASS (1 saved favourite, favorited true)**.

The generated [Express article lost-ack spec](exported/express-article-lost-ack.spec.ts)
failed standalone with `Expected: 1`, `Received: 2` while `src/` was renamed.
The Express adapters are `adapters/express-article.json` and
`adapters/express-favorite.json`.

<!-- ricochet-repeat:begin -->
## CP5: repeatability

Measured from 2026-12-18T07:57:00.423Z (UTC) using `npm run repeat` with the bundled fixture.
Every attempt reset the store and used a fresh run ID. This store repeatability script does not run third-party apps.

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

The padded buggy lost-ack run removed all three quantity-preview padding
steps and both waits in 30 replays. The separate unpadded store timing run
removed both waits in 15 replays. Replays start from reset, and a removal
must reproduce the same failure in all three checks. Both exports stayed red
on `buggy` and green on `fixed` in the local CI check. Padding steps live in
[`adapters/store-checkout-padded.json`](adapters/store-checkout-padded.json).

**Time to a failing regression test: tool** — a fresh-command measurement of
`ricochet scan` + `ricochet minimize` + `ricochet export` on the store took
**109.5 seconds** (fixture startup excluded; scan, minimization replays, and
report/export included). Raw evidence is in
`reports/cp5-tool-time.json` in the original workspace. **Manual baseline not
measured.** The minimizer supports the bundled store only; the separate CP6
Conduit scan-and-export timing below is not the same benchmark.

## CP5: local CI equivalent

`npm run build`, then `npm run ci:store -- buggy` (54.9 s) and
`npm run ci:store -- fixed` (51.8 s) both passed. Each run scans
`adapters/store-checkout.json`, asserts the exact scenario verdicts, runs all
three exported specs — including the minimized padded lost-ack spec — and
requires the buggy failures to be `Expected: 1 / Received: 2` count
assertions, not timeouts or setup errors. The GitHub workflow mirrors this in
`.github/workflows/ricochet.yml`, and a copy-paste template for other teams is
in `examples/ci-for-your-app.yml`.

## CP6: fresh-clone verification

On Windows with Node v24.22.3 and npm 11.19.1, cloned `origin/main` to an
empty folder outside the working tree. The PowerShell pass at `b88311e`
provisioned both pinned targets from scratch and reproduced the verdicts,
but npm rewrote the CRLF shebang in `bin/ricochet.cjs`, leaving the checkout
dirty. Commit `1989962` pins that launcher to LF. A second new clone at that
commit repeated the walkthrough in Git Bash, using the already-provisioned
target checkouts, and kept the tree clean. Chromium was cached for both.

| Command | PowerShell, cold targets (s) | Git Bash, warm targets (s) | Observed |
| --- | ---: | ---: | --- |
| `git clone --branch main https://github.com/ELLA0VICTOR/ricochet.git` | 3.43 | 2.86 | Checked out `main` |
| `npm ci --no-audit --no-fund` | 7.18 | 7.77 | Installed project packages |
| `npx playwright install chromium` | 4.91 | 5.22 | Exit 0 |
| `npx cross-env TEST_HOOKS=1 npm run store:buggy` | 5.21 | 5.50 | Store ready on port 4100 |
| `npx ricochet scan --adapter adapters/store-checkout.json` | 14.72 | 14.73 | PASS (1), FAIL (2), PASS (1), PASS (2) |
| `npm run conduit:moleculer` | 79.17 | 3.51 | Pinned target ready on port 4300 |
| `npx ricochet scan --adapter adapters/conduit-comment.json` | 22.28 | 16.72 | PASS (1), FAIL (2), FAIL (2), PASS (2) |
| `npx ricochet export RUN_ID --out exported/repro` | 7.04 | 5.41 | Exported lost-ack from that scan's run ID |
| `npx playwright test exported/repro/conduit-comment-lost-ack.spec.ts --reporter=list` | 12.52 | 10.63 | Exit 1 at `Expected: 1`, `Received: 2` |
| `npm run conduit:express` | 124.95 | 7.30 | Pinned target ready on port 4301 |
| `npx ricochet run --adapter adapters/express-article.json --scenario baseline` | 12.04 | 11.19 | PASS (1) |
| `npx tsc` | 11.52 | 12.01 | Exit 0 |
| `npm run build` | 8.64 | 9.63 | Exit 0 |

Scenario order in the scan outputs: baseline, lost ack, slow ack, intent
twice. The README walkthrough, including clone and the optional Express
check, took **294.77 s** on the cold-target pass and **90.85 s** on the
warm-target pass. The cold-target pass including build, tests, and shutdown
took **371.87 s**.

`npm test` passed 15 tests on the first clone (55.82 s) and on the post-fix
clone (55.38 s). The Git Bash verifier left its fixture process on port
4100; a 38.63 s test invocation failed with `EADDRINUSE`. After stopping
that process, the suite passed and the clone was clean. The post-fix clone,
walkthrough, build checks, and successful suite totalled **169.05 s**
across the timed steps, excluding that unsuccessful invocation.

The timed Conduit scan and export took **29.32 s** on the first pass; running
the generated Playwright assertion took another **12.52 s**. This measurement
excludes app startup and does not include minimization. See CP5 above for
the separate store benchmark. Manual baseline not measured.
