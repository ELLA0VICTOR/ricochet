# Ricochet
Website and docs: https://ricochet-site-three.vercel.app

**Ricochet writes the test your checkout is missing.**

## Before and after

**Before:** In two local RealWorld apps, the browser could show success after a
retry even though the server had saved two records. Moleculer Conduit saved
two comments after a lost or slow acknowledgement and two articles after a
lost acknowledgement. A separate Express/Sequelize/SQLite implementation
also saved two articles after a lost acknowledgement.

**After:** The standalone Playwright regression checks the saved records,
not just the confirmation. On each of those cases it failed with
`Expected: 1` and `Received: 2`. The bundled store makes the comparison
reproducible: the same checkout spec is red on `buggy` and green on `fixed`.

![Moleculer Conduit scan: baseline and two deliberate comments pass; lost and slow acknowledgements each save two comments and fail](docs/conduit-comment-scan.png)

## Who it’s for

Ricochet is for engineers who ship apps that write data users expect to be saved once.
Think “the payment failed, but I was debited”: a success message tells you what the browser saw, not what the server saved.
Ricochet turns that ambiguous outcome into a saved-state assertion you can run in CI.

## Quick start: Windows PowerShell or Git Bash

Use Git and Node.js 22 or newer; this walkthrough was captured on Windows with
Node v24.22.3. Run the commands from the repo root. If PowerShell blocks the
npm PowerShell shims, use `npm.cmd` and `npx.cmd` in place of `npm` and `npx`
(including the `npm` after `cross-env`). In Git Bash, use the commands as shown.
The output below is excerpted from actual runs; run IDs and install durations
will differ. All test traffic stays on loopback.

### 1. Install

```sh
npm ci --no-audit --no-fund
```

```text
added 97 packages in 14s
```

```sh
npx playwright install chromium
```

This exited 0 with no output on the capture machine because Chromium was
already cached. Playwright downloads it if missing.

### 2. Scan the fixture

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

Open `reports/scan-store-checkout.html` locally to inspect individual runs.
A completed scan can exit 0 while reporting a failed invariant. Stop the
fixture in terminal A with Ctrl+C.

### 3. Scan Moleculer Conduit

In terminal A, start the pinned local checkout. The first launch clones and
installs the target under `../ricochet-targets/`; it does not use the hosted
demo or require Docker or PostgreSQL.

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

### 4. Export and run the regression

Keep Moleculer Conduit running. In terminal B, replace `RUN_ID` with the
`rc-…` ID from **your** `lost-ack: FAIL` line:

```sh
npx ricochet export RUN_ID --out exported/repro
```

```text
exported\repro\conduit-comment-lost-ack.spec.ts
```

```sh
npx playwright test exported/repro/conduit-comment-lost-ack.spec.ts --reporter=list
```

```text
Commit observed before abort: true (saved=1)
Saved results: 2
    Expected: 1
    Received: 2
  1 failed
```

Exit 1 is the expected regression verdict on this pinned, unmodified app.
The spec imports only `@playwright/test`; it does not need Ricochet to run.
Stop the app with Ctrl+C.

### Optional: start the Express implementation

Leave this running in terminal A:

```sh
npm run conduit:express
```

```text
Using express-sequelize-nextjs-realworld@b7f8b80dec84ec6472487fe11585bb3b99e0818e
Ricochet target express ready: http://127.0.0.1:4301
```

The two launchers bind to `127.0.0.1`. Moleculer uses in-memory NeDB;
the Express target uses a SQLite file in its separate checkout. Stop any
other process using port 4100, 4300, or 4301 before starting the corresponding
app. The Express target’s older dependencies can emit install or engine
warnings; see [RESULTS.md](RESULTS.md) for the tested runtime.

To check the Express startup before trying a fault, run in terminal B:

```sh
npx ricochet run --adapter adapters/express-article.json --scenario baseline
```

```text
baseline: PASS (expected 1, observed 1) rc-5f76dae7-2c1d-430d-80c8-e9446874f598
```

Stop the Express target with Ctrl+C.

## How it works

```text
Adapter → reset + browser steps → saved-state observer → verdict + Playwright spec
                                  ↑
                         reply dropped or held
```

For a lost acknowledgement, Playwright sends the original request with
`route.fetch()`, checks saved state through a separate read-only observer,
then drops the browser reply with `route.abort()`. The final verdict uses
the saved-state count, not a toast, status code, or request count. If the
observer cannot verify the first save, Ricochet does not count the run as a
lost-ack result.

| Scenario | What it checks |
| --- | --- |
| Baseline | One successful action saves one record. |
| Lost ack | One retry after the first reply is dropped does not save a second record. |
| Slow ack | A retry is attempted while the reply is held, only if the controls permit it. |
| Intent twice | Two deliberate actions save two records; rejecting all repeats fails this control. |

The retry represents a **person**, not code added to the app. Depending on
what the real UI permits, that person can (1) click again, (2) refill a
cleared form and submit, or (3) reload a stuck form, refill it, and submit.
The adapter records which path it uses. The minimizer is currently scoped to
the bundled store fixture.

## Writing an adapter

Use a local URL and choose an observer that reads persisted state. The
following JSONC illustrates the fields for a **fictional** loopback app;
save real adapters as plain JSON. See [schema](src/adapter-schema.ts) and
[store adapter](adapters/store-checkout.json) for the runnable example.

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

Reset entries can optionally send JSON bodies and headers and capture values
from a response for later steps. Observers can count a filtered array or
read a numeric path, and can require additional field values. Captured
values and auth headers are not recorded as report metadata.

## Results

| Local target and action | Lost ack | Slow ack | Intent twice |
| --- | --- | --- | --- |
| Moleculer Conduit — comment | FAIL (2), 10/10 | FAIL (2), 10/10 | PASS (2) |
| Moleculer Conduit — publish article | FAIL (2), 10/10 | — | — |
| Express/Sequelize — publish article | FAIL (2), 10/10 | — | — |
| Both implementations — favourite | PASS (1 each) | — | — |
| Fixture store — buggy / fixed / naive | FAIL (2) / PASS (1) / PASS (1) | PASS (1) in all modes | PASS (2) / PASS (2) / FAIL (1) |

The Express article check initially returned **7 FAIL and 3 UNVERIFIED**.
The browser kept retrying a blocked remote avatar. Serving a local 1×1
placeholder for non-local images and waiting for DOM readiness addressed
that test-harness issue. The repeat then produced **10/10 FAIL**. See
[RESULTS.md](RESULTS.md) for the full matrix, revisions, repeat counts,
retry paths, and timing.

## Limitations

- Browser-level fault simulation, not a replay of a real mobile network trace.
- The minimizer is minimal only over the recorded steps it could verify.
- A verified saved-state verdict needs a read-only observer.
- Ricochet checks the declared operation, not every endpoint.
- Use only local test apps with synthetic data. Reloading represents something
  a person might do, not what every real user does.

## Built with

Node.js 22+, Playwright Test **1.58.2**, Express **5.2.1**, Zod **4.3.6**,
tsx **4.21.0**, TypeScript **5.9.3**, and cross-env **10.1.0**. [MIT license](LICENSE).

## How Nexus was used

Victor used Codex through `nexus codex` with **Nexus Auto** (`nexus/auto`),
option **open + closed**, to build and test Ricochet.
[NEXUS-LOG.md](NEXUS-LOG.md) records that work. No AI runs at runtime.

See [AI disclosure](AI-DISCLOSURE.md).

**Team:** Victor (solo). Started December 17, 2026.
