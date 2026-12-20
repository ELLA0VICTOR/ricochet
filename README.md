<p align="center">
  <img src="docs/ricochet-logo.svg" width="96" height="96" alt="Ricochet logo" />
</p>

<h1 align="center">Ricochet</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-22%2B-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=5FA04E&labelColor=20232A" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=3178C6&labelColor=20232A" alt="TypeScript 5.9" />
  <img src="https://img.shields.io/badge/Playwright-1.58-2EAD33?style=for-the-badge&logo=playwright&logoColor=2EAD33&labelColor=20232A" alt="Playwright 1.58" />
  <img src="https://img.shields.io/badge/Express-5-FFFFFF?style=for-the-badge&logo=express&logoColor=FFFFFF&labelColor=20232A" alt="Express 5" />
  <img src="https://img.shields.io/badge/Zod-4-3E67B1?style=for-the-badge&logo=zod&logoColor=3E67B1&labelColor=20232A" alt="Zod 4" />
</p>
<p align="center">
  <img src="https://img.shields.io/badge/Built_with-Fireworks_Nexus-6D5BD0?style=for-the-badge&labelColor=20232A" alt="Built with Fireworks Nexus" />
  <img src="https://img.shields.io/badge/Model-Nexus_Auto-6D5BD0?style=for-the-badge&labelColor=20232A" alt="Nexus Auto" />
  <img src="https://img.shields.io/badge/Tested_on-Windows_11-0078D4?style=for-the-badge&labelColor=20232A" alt="Tested on Windows 11" />
  <img src="https://img.shields.io/badge/License-MIT-18764B?style=for-the-badge&labelColor=20232A" alt="MIT license" />
</p>

<p align="center"><strong>Ricochet writes the test your checkout is missing.</strong></p>

<p align="center">
  The payment "failed", you tapped again, and you were charged twice.<br />
  Ricochet finds that bug in your web app before your users do, and hands you a plain Playwright test that proves it.
</p>

<p align="center">
  <a href="https://ricochet-site-three.vercel.app/try">Try it in your browser</a> ·
  <a href="#try-it-in-two-minutes-for-judges">Run it in 2 minutes</a> ·
  <a href="#the-problem-in-plain-words">The problem</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#results">Results</a> ·
  <a href="https://ricochet-site-three.vercel.app">Website and docs</a> ·
  <a href="#license">License</a>
</p>

---

## Try it in two minutes (for judges)

You need **Git** and **Node.js 22 or newer**. Everything runs on your own machine against a small bundled store; no accounts, keys, Docker or database are needed.

```sh
git clone https://github.com/ELLA0VICTOR/ricochet.git
cd ricochet
npm ci
npx playwright install chromium
```

**1. Catch the bug (about 40 seconds).** This starts the store in its *buggy* mode, attacks the checkout, and runs the tests Ricochet wrote:

```sh
npm run ci:store -- buggy
```

Output (excerpt, run IDs removed):

```text
baseline: PASS (expected 1, observed 1)
lost-ack: FAIL (expected 1, observed 2)       <- one checkout, two saved orders
slow-ack: PASS (expected 1, observed 1)
intent-twice: PASS (expected 2, observed 2)
EXPECTED FAIL: store-checkout-lost-ack.spec.ts found two saved orders on the buggy fixture
EXPECTED FAIL: store-checkout-padded-lost-ack.spec.ts found two saved orders on the buggy fixture
CI fixture checks passed: buggy
```

**2. Look at the evidence.** Open `reports/scan-store-checkout.html` in your browser. Click the `lost-ack` run to see its timeline: the server saved the order, the reply was dropped, the customer retried, and the final saved count is **2**.

**3. See the fix go green.** The same scan and tests against the *fixed* store (this run replaces the report from step 2):

```sh
npm run ci:store -- fixed
```

Output (excerpt):

```text
lost-ack: PASS (expected 1, observed 1)
  1 passed
  1 passed
  1 passed
CI fixture checks passed: fixed
```

The last line in both runs means every verdict was the one expected: red on the buggy store, green on the fixed one. The command exits 0 in both cases.

> **Windows PowerShell:** if PowerShell blocks `npm`, use `npm.cmd` and `npx.cmd`. Git Bash works with the commands as shown.

Want to watch the store itself? Run `npx cross-env TEST_HOOKS=1 npm run store:buggy`, open <http://localhost:4100>, and in a second terminal run `npx ricochet scan --adapter adapters/store-checkout.json`. The [full walkthrough](#full-walkthrough) below also runs Ricochet on a real open-source app.

---

## Contents

- [The problem in plain words](#the-problem-in-plain-words)
- [What Ricochet does](#what-ricochet-does)
- [How it works](#how-it-works)
- [Results](#results)
- [Full walkthrough](#full-walkthrough)
- [Use it on your own app](#use-it-on-your-own-app)
- [Repository structure](#repository-structure)
- [Limitations](#limitations)
- [Built with](#built-with)
- [How Fireworks Nexus was used](#how-fireworks-nexus-was-used)
- [License](#license)

## The problem in plain words

1. You tap **Place order**.
2. The server saves the order, but the reply never reaches your phone (weak signal, a tunnel, a timeout).
3. The app says *"Something went wrong."* So you tap again.
4. Now there are **two orders**.

Normal tests never see this, because in a test the network never fails. The page says "confirmed", the test passes, and the bug ships.

## What Ricochet does

| Step | What happens |
| --- | --- |
| **Point** | You describe a journey you already test (open the page, fill the form, press the button) in a small JSON adapter. |
| **Attack** | Ricochet runs that journey in a real browser and breaks the network at the worst moment: the server saves, the reply is dropped or delayed, and a "person" retries. |
| **Check what was saved** | It ignores what the screen says and asks the app's own API how many records exist. |
| **Shrink** | It cuts the failing run down to the fewest steps that still break. |
| **Export** | It writes a standalone Playwright test. Drop it in your repo; it does not need Ricochet to run in CI. |

It also checks the **lazy fix**: if an app "solves" duplicates by blocking every repeat, a customer who really wants to buy twice can't. Ricochet tests that too, and that fix fails.

## How it works

```text
Adapter -> reset + browser steps -> saved-state observer -> verdict + Playwright spec
                                  ^
                         reply dropped or held
```

For a lost acknowledgement, Playwright sends the original request with `route.fetch()`, checks saved state through a separate read-only observer, then drops the browser reply with `route.abort()`. The final verdict uses the saved-state count, not a toast, status code, or request count. If the observer cannot verify the first save, Ricochet does not count the run as a lost-ack result.

| Scenario | What it checks |
| --- | --- |
| Baseline | One successful action saves one record. |
| Lost ack | One retry after the first reply is dropped does not save a second record. |
| Slow ack | A retry is attempted while the reply is held, only if the controls permit it. |
| Intent twice | Two deliberate actions save two records; rejecting all repeats fails this control. |

The retry represents a **person**, not code added to the app. Depending on what the real UI permits, that person can (1) click again, (2) refill a cleared form and submit, or (3) reload a stuck form, refill it, and submit. The adapter records which path it uses. The minimizer is currently scoped to the bundled store fixture.

## Results

**Before:** In two local RealWorld apps, the browser could show success after a retry even though the server had saved two records. Moleculer Conduit saved two comments after a lost or slow acknowledgement and two articles after a lost acknowledgement. A separate Express/Sequelize/SQLite implementation also saved two articles after a lost acknowledgement.

**After:** The standalone Playwright regression checks the saved records, not just the confirmation. On each of those cases it failed with `Expected: 1` and `Received: 2`. The bundled store makes the comparison reproducible: the same checkout spec is red on `buggy` and green on `fixed`.

| Local target and action | Lost ack | Slow ack | Intent twice |
| --- | --- | --- | --- |
| Moleculer Conduit — comment | FAIL (2), 10/10 | FAIL (2), 10/10 | PASS (2) |
| Moleculer Conduit — publish article | FAIL (2), 10/10 | — | — |
| Express/Sequelize — publish article | FAIL (2), 10/10 | — | — |
| Both implementations — favourite | PASS (1 each) | — | — |
| Fixture store — buggy / fixed / naive | FAIL (2) / PASS (1) / PASS (1) | PASS (1) in all modes | PASS (2) / PASS (2) / FAIL (1) |

The Express article check initially returned **7 FAIL and 3 UNVERIFIED**. The browser kept retrying a blocked remote avatar. Serving a local 1×1 placeholder for non-local images and waiting for DOM readiness addressed that test-harness issue. The repeat then produced **10/10 FAIL**. See [RESULTS.md](RESULTS.md) for the full matrix, revisions, repeat counts, retry paths, and timing.

![Moleculer Conduit scan: baseline and two deliberate comments pass; lost and slow acknowledgements each save two comments and fail](docs/conduit-comment-scan.png)

## Full walkthrough

Run the commands from the repo root. The output below is excerpted from actual runs on Windows with Node v24.22.3; run IDs and install durations will differ. All test traffic stays on loopback.

### 1. Scan the bundled store

Leave this running in terminal A:

```sh
npx cross-env TEST_HOOKS=1 npm run store:buggy
```

```text
Ricochet store (buggy) at http://localhost:4100; test hooks on
```

Run in terminal B:

```sh
npx ricochet scan --adapter adapters/store-checkout.json
```

```text
baseline: PASS (expected 1, observed 1) rc-a69d9e8b-030c-493d-a335-983706800c18
lost-ack: FAIL (expected 1, observed 2) rc-d9526ac8-5e8e-4626-838d-d97d960ac9a5
slow-ack: PASS (expected 1, observed 1) rc-c70d2bd5-5b56-4057-8602-875fb74b8d4e
intent-twice: PASS (expected 2, observed 2) rc-960af394-a59b-4aa8-92cf-dfd1e042d580
reports\scan-store-checkout.html
```

A completed scan can exit 0 while reporting a failed invariant. Stop the store in terminal A with Ctrl+C.

### 2. Scan a real app: Moleculer Conduit

In terminal A, start the pinned local checkout. The first launch clones and installs the target under `../ricochet-targets/`; it does not use the hosted demo or require Docker or PostgreSQL.

```sh
npm run conduit:moleculer
```

```text
Using moleculer-examples@7f36e3518cd9e2f9afb5d708c82758fd2f30de67
Ricochet target moleculer ready: http://127.0.0.1:4300
```

In terminal B:

```sh
npx ricochet scan --adapter adapters/conduit-comment.json
```

```text
baseline: PASS (expected 1, observed 1) rc-697a2a8b-25aa-499c-90f5-9f8aa42aa344
lost-ack: FAIL (expected 1, observed 2) rc-a058455f-81ab-49ad-a727-cf8f34dc4dbc
slow-ack: FAIL (expected 1, observed 2) rc-85b87f01-154c-4168-ac04-cc08f267ba67
intent-twice: PASS (expected 2, observed 2) rc-3c1c87bc-09b0-417b-9702-c6142e2e4ac8
reports\scan-conduit-comment.html
```

### 3. Export and run the regression

Keep Moleculer Conduit running. In terminal B, replace `RUN_ID` with the `rc-…` ID from **your** `lost-ack: FAIL` line:

```sh
npx ricochet export RUN_ID --out exported/repro
npx playwright test exported/repro/conduit-comment-lost-ack.spec.ts --reporter=list
```

```text
Commit observed before abort: true (saved=1)
Saved results: 2
    Expected: 1
    Received: 2
  1 failed
```

Exit 1 is the expected regression verdict on this pinned, unmodified app. The spec imports only `@playwright/test`; it does not need Ricochet to run. Stop the app with Ctrl+C.

### Optional: the Express implementation

```sh
npm run conduit:express
```

```text
Using express-sequelize-nextjs-realworld@b7f8b80dec84ec6472487fe11585bb3b99e0818e
Ricochet target express ready: http://127.0.0.1:4301
```

Then, in terminal B:

```sh
npx ricochet run --adapter adapters/express-article.json --scenario baseline
```

The two launchers bind to `127.0.0.1`. Moleculer uses in-memory NeDB; the Express target uses a SQLite file in its separate checkout. Stop any other process using port 4100, 4300, or 4301 before starting the corresponding app. The Express target's older dependencies can emit install or engine warnings; see [RESULTS.md](RESULTS.md) for the tested runtime.

## Use it on your own app

Write an adapter for a local URL and choose an observer that reads persisted state. The following JSONC illustrates the fields for a **fictional** loopback app; save real adapters as plain JSON. See the [schema](src/adapter-schema.ts) and the [store adapter](adapters/store-checkout.json) for a runnable example, and [examples/ci-for-your-app.yml](examples/ci-for-your-app.yml) for CI.

```jsonc
{
  "name": "example",
  "baseURL": "http://127.0.0.1:4100",
  "invariant": "One deliberate submission saves exactly one record.",
  "reset": [{ "method": "POST", "url": "/__test/reset" }],
  "operation": { "method": "POST", "urlPattern": "/api/items" },
  "steps": [
    { "id": "open", "action": "goto", "url": "/new" },
    { "id": "fill", "action": "fill", "selector": "#title", "value": "{{runId}}" },
    { "id": "save", "action": "click", "selector": "#save", "triggersOperation": true }
  ],
  "retry": [
    // Reload only if the app is stuck. Refilling uses the regular fill action.
    { "id": "reload", "action": "reload" },
    { "id": "refill", "action": "fill", "selector": "#title", "value": "{{runId}}" },
    { "id": "resave", "action": "click", "selector": "#save" }
  ],
  "observer": {
    "method": "GET",
    "url": "/api/items",
    "count": "items",
    "filter": { "path": "title", "contains": "{{runId}}" }
  },
  "expected": 1,
  "intentAgain": [
    { "id": "open-second", "action": "goto", "url": "/new" },
    { "id": "fill-second", "action": "fill", "selector": "#title", "value": "Second {{runId}}" },
    { "id": "save-second", "action": "click", "selector": "#save", "triggersOperation": true }
  ]
}
```

Reset entries can optionally send JSON bodies and headers and capture values from a response for later steps. Observers can count a filtered array or read a numeric path, and can require additional field values. Captured values and auth headers are not recorded as report metadata.

| Command | What it does |
| --- | --- |
| `npx ricochet scan --adapter <file>` | Runs all four scenarios and writes an HTML report to `reports/`. |
| `npx ricochet run --adapter <file> --scenario <name> [--runs N]` | Runs one scenario, optionally repeated. |
| `npx ricochet minimize <run-id>` | Shrinks a failing store run to the fewest steps that still fail. |
| `npx ricochet export <run-id> --out <dir>` | Writes a standalone Playwright spec for a run. |

## Repository structure

```text
src/            CLI, runner, scenarios, saved-state observer, minimizer, exporter, HTML report
adapters/       Ready-made adapters for the store and both RealWorld Conduit apps
fixtures/store/ The bundled store with buggy, fixed and naive checkout modes
exported/       Playwright specs exported by Ricochet
reports/        Sample HTML reports and run evidence
scripts/        One-command store checks, repeatability runs, pinned app launchers
tests/          Unit tests and the end-to-end matrix
examples/       A CI workflow for using Ricochet on your own app
site/           Source of the website and docs
RESULTS.md      Every measured result, with revisions and timing
NEXUS-LOG.md    The build log: every task done with Codex on Nexus Auto
```

## Limitations

- Browser-level fault simulation, not a replay of a real mobile network trace.
- The minimizer is minimal only over the recorded steps it could verify.
- A verified saved-state verdict needs a read-only observer.
- Ricochet checks the declared operation, not every endpoint.
- Use only local test apps with synthetic data. Reloading represents something a person might do, not what every real user does.

## Built with

Node.js 22+, Playwright Test **1.58.2**, Express **5.2.1**, Zod **4.3.6**, tsx **4.21.0**, TypeScript **5.9.3**, and cross-env **10.1.0**. No AI runs at runtime.

## How Fireworks Nexus was used

Victor used Codex through `nexus codex` with **Nexus Auto** (`nexus/auto`), option **open + closed**, to build and test Ricochet. [NEXUS-LOG.md](NEXUS-LOG.md) records that work. See the [AI disclosure](AI-DISCLOSURE.md).

**Team:** Victor (solo). Started December 17, 2026.

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Victor.
