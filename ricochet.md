# Ricochet: full build document

**Name:** Ricochet (chosen by Victor on Dec 17; formerly the working title Replay Receipt). Repo and folder: `ricochet`.
**Event:** Fireworks Ultra-fast Buildathon, run with HackerSquad
**Track:** Indie. **Model option:** open + closed (Nexus Auto)
**Hard stop:** Mon Dec 21, 07:59 UTC = **08:59 WAT**. Internal finish: Sun Dec 20, 18:00 WAT.
**Builder:** Victor, solo, Windows. Codex builds through Fireworks Nexus. Victor records the demo in his own voice.
**Written:** Dec 17 2026. Research only so far: nothing has been registered, redeemed, posted or submitted.

This file is meant to be enough on its own. Codex can build the whole entry from it, and Victor can run every step that is his.

---

## 0. Read first: sign-up, cards and Nigeria (checked Dec 17 on primary sources)

| Question | What the official pages say | Verdict |
|---|---|---|
| Is Nigeria excluded from entering? | The [waiver](https://ultra-fast-buildathon.fireworks.ai/waiver) opens entry worldwide except Belarus, Russia, Ukraine, Syria, Crimea/Donetsk/Luhansk, Cuba, North Korea, Iran and sanctioned persons. Nigeria is not named. | Not excluded |
| Are prize locations confirmed? | The [rules](https://ultra-fast-buildathon.fireworks.ai/rules) say Fireworks "will confirm the eligible locations for participation and for receiving prizes" and list prize locations as pending. | **Open.** Ask in writing (step V3 below). |
| Does Nexus block Nigeria at sign-up? | [nexus.fireworks.ai](https://nexus.fireworks.ai) and the [Nexus quickstart](https://docs.fireworks.ai/nexus/quickstart) list no countries or regions at all. | No restriction published |
| Does the buildathon pass need a card? | The pass arrives by email after you register: 7 days of Nexus Pro for a new account, or $40 credits for an existing one. No public page says whether redeeming it asks for a card. Pro normally costs $8/month and includes $40 of open-model usage ([plans](https://docs.fireworks.ai/nexus/plans.md)). | **Unknown until you open the pass.** |
| Do Fireworks models need separate billing? | With Nexus connected, Fireworks model turns run on the Nexus account's included usage. No separate Fireworks platform billing is needed ([Codex setup](https://docs.fireworks.ai/nexus/harnesses/codex.md)). | No separate billing |
| Does Codex need a new subscription? | No. The OpenAI turns use your existing Codex sign-in (ChatGPT plan). Some models, such as gpt-5.5, need a Provider Key instead and will fail without one. | Use what you have |
| Is Nebius / Token Factory involved? | No. Nothing in this event uses Nebius. It came up only in the brief's section on a different event. | Not used |

**Rule for Victor:** if any page while registering or redeeming asks for a card, or says your country is not supported, **stop and don't enter a card.** Tell Claude. The entry isn't worth spending money on.

---

## 1. What it is, in plain words

**One line:** "Your checkout test passed. The customer still got two orders."

When a shopper taps **Place order**, the server can save the order while the confirmation never reaches the phone, for example on a weak mobile connection. The shopper sees "Something went wrong", taps again, and the store saves a second order. Normal end-to-end tests miss this. They only check that one confirmation appeared, and on a good connection it always does.

Ricochet takes a small browser journey you already have. It:

1. lets the server save the order, then drops the reply before the browser sees it;
2. lets the user retry, the way a real person does;
3. counts the real result (orders saved) without trusting any HTTP reply;
4. shrinks the failing sequence to the fewest steps that still break it;
5. **exports a normal Playwright test file** that fails on the buggy app and passes once it is fixed. The file runs in CI with no Ricochet installed.

It also runs a **negative control.** Two deliberate purchases must still make two orders. That catches the lazy "fix" of blocking every repeat.

**Who it's for:** a product engineer on a team shipping a transactional web app (checkout, booking, payment, sign-up) to users on unreliable networks.

**What saves them work:** going from a vague bug report ("a customer says she was charged twice") to a failing regression test in CI, without hand-writing network interception code.

---

## 2. Why this idea, and what we checked

- **Nearest rival:** [BROWNOUT](https://www.testmuai.com/kane-cli/showcase/brownout/), a community showcase submitted Nov 19 2026. Its proxy drops a response, and it reported the app "held 2 orders". So the two-orders moment alone is **not new.** Don't claim to be the first to show it.
- **Second rival:** [playwright-network-chaos-mcp](https://mcpservers.org/servers/vola-trebla/playwright-network-chaos-mcp). It drops requests mid-flight, but it doesn't check saved state, shrink sequences or export tests.
- **What only we do:**
  - commit-then-drop with an independent check of saved state;
  - a shrunk sequence;
  - an exported test that runs on its own;
  - the negative control;
  - **results on real open-source apps (RealWorld Conduit), not only on a store we built ourselves.**
- **Challenger rejected:** an "agent receipt" tool that checks a coding agent's "done" claims. That space is crowded, and the tool would need a paid model at runtime. It scored about 64 against about 74 for this.
- **No AI runs inside the product.** It costs nothing to run, and it shows no rival model to Fireworks judges. Nexus is used to *build* it, which is what the rules require.

---

## 3. Rules that bind this entry (checked Dec 17)

Sources: [homepage](https://ultra-fast-buildathon.fireworks.ai/), [rules](https://ultra-fast-buildathon.fireworks.ai/rules), [kickoff slides](https://ultra-fast-buildathon.fireworks.ai/slides/12-14-26-kickoff), [prize](https://ultra-fast-buildathon.fireworks.ai/prize), [what to submit](https://ultra-fast-buildathon.fireworks.ai/what-to-submit), [waiver](https://ultra-fast-buildathon.fireworks.ai/waiver).

- **Who can enter:** 18+. Register individually with the **same email** for registration, Nexus and HackerSquad. You must be approved before competing.
- **New work:** start a new project during build week (Dec 14 to 20). Starting Dec 17 is fine. Credit any prior work and third-party code.
- **Nexus is required:** use it for meaningful work on the project. Include a redacted **Analytics and Savings** dashboard screenshot from your registered account. Activating the account alone fails verification.
- **AI help:** disclose material AI assistance and be ready to explain the implementation.
- **Video:**
  - It needs a **human speaker.** "AI-generated voiceovers are strictly prohibited and make your submission ineligible." The slides add: "AI-generated video and voices are prohibited", "Record the demo yourself."
  - Required sections: the problem, your walkthrough (design, how you used Nexus, coding agent and models), a working demo with a real input, and the sentence **"My favorite feature about Fireworks Nexus is…"** finished with a real example from your build.
  - **Video length is not published anywhere.** Prepare a 3:00 cut and a 2:00 trim.
- **Indie judging weights (slide 13; the rules page still says final weights are pending):**
  - user value 40%
  - technical execution 30%
  - presentation and demo 25%
  - documentation 5%
  - The homepage also names Nexus use, originality, ambition and working end to end.
  - Token count, spend and estimated savings earn no points.
- **Prizes:** Indie $11,000 / $4,000 / $3,000 in each model lane, plus $10,000 in extra awards not yet allocated. Paid in USD, target within 30 days, and you never pay to claim. The payer may ask for tax forms.
- **Key times in WAT:**

| When (WAT) | What |
|---|---|
| Thu Dec 17, 18:00 | Optional Booster challenge posts |
| Fri Dec 18, 17:00 | Submissions open on HackerSquad |
| Sat Dec 19, 04:00 | Submission walkthrough (Discord) |
| Sun Dec 20, 19:00–20:00 | Submission office hours (Discord) |
| **Mon Dec 21, 08:59** | **Project and video due** |
| Mon Dec 21, 19:00 / 19:30 | Wrap-up, then judging |

- **Docs mismatch:** the slides call Nexus Desktop macOS-only, but the docs say it also runs on **Windows x64.** The CLI on Windows runs **only from Git Bash** (PowerShell breaks the install script). Node 22+ is required.

---

## 4. Victor's steps (only he can do these)

- **V1 Register** at <https://ultra-fast-buildathon.fireworks.ai/>.
  - Use the email you will use for Nexus and HackerSquad.
  - Track: **Indie.** Model option: **Open + closed.** Solo.
  - Country: Nigeria (be accurate).
  - Read the waiver before accepting. Accepting it is your decision.
- **V2 Redeem the Nexus pass** from the email.
  - If it asks for a card or rejects Nigeria, **stop** (see section 0).
- **V3 Ask about Nigeria in writing** on Fireworks Discord (<https://discord.gg/fireworks-ai>) or by replying to the approval email. Paste:
  > Hi, I'm a solo Indie builder based in Nigeria. Can you confirm that Nigeria is an eligible location both for taking part and for receiving a prize, and which payout method you use? Thanks.
- **V4 Install and connect Nexus** in **Git Bash** (not PowerShell):
  ```bash
  node -v                      # must be 22 or higher
  curl -fsSL https://nexus.fireworks.ai/install.sh | bash
  nexus login                  # pick your Nexus account, finish in the browser
  nexus codex                  # close Codex and the ChatGPT desktop app first
  nexus codex status           # should say connected
  ```
  Start a new Codex session in the project folder. `/model` should show **Nexus Auto** (`nexus/auto`).
- **V5 Keep other projects out of Nexus.** `nexus codex` rewrites the global `~/.codex/config.toml`, so every Codex session routes through Nexus while it is on.
  - Before working on any other project: `nexus codex off`.
  - Back on this one: `nexus codex`.
  - This keeps the Analytics screenshot about this entry only, and saves the Pro usage.
- **V6 Check approval.** Check the registration dashboard. A receipt alone means pending.
- **V7 Make the repo public** (Codex can prepare it, but going public is your call) before you submit.
- **V8 Record the video** in your own voice (script in section 13).
- **V9 Take the Analytics and Savings screenshots** from your Nexus account. Redact keys, billing and unrelated activity.
- **V10 Submit on HackerSquad** from the event dashboard (opens Fri Dec 18, 17:00 WAT). Then check every link while signed out and save the receipt.

Optional, no points: the daily Booster challenges need a public post. Skip them unless you want faster inference. A public post is your decision.

---

## 5. Architecture

```
            adapter.json  (data only: steps, operation, observer, reset)
                 │
        ┌────────▼─────────┐       Playwright (Chromium)
        │ ricochet runner  │──────► page.route() on the declared operation
        └────────┬─────────┘          │  baseline: continue
                 │                    │  lost-ack: route.fetch() → server commits
                 │                    │            → route.abort('connectionreset')
                 │                    │  slow-ack: fetch → hold N ms → fulfill
                 │                    ▼
                 │              app under test (fixture store / Conduit)
                 │                    ▲
                 │  observer: read-only HTTP GET, counts saved results,
                 │  independent of what the browser saw
                 ▼
   timeline (UI actions, request IDs, commit observed, reply delivered/dropped,
   screenshots) → verdict → minimizer → exporter → standalone .spec.ts
                                                 → report/index.html + execution.json
```

**Stack:** TypeScript, Node 22+, `@playwright/test` (Chromium only), `zod` (adapter schema), `express` (fixture store), `tsx` (run TS). The store is in-memory with an optional JSON file. **No native modules**: no better-sqlite3 and no Docker, so it works on Windows. No AI at runtime. No outbound network calls except to the local apps.

**Verdicts:**
- `FAIL`: the invariant broke in every rerun.
- `PASS`: it held in every rerun.
- `FLAKY`: mixed results; report the counts.
- `UNVERIFIED`: no observer configured.

---

## 6. Adapter format: the key design choice

An adapter is **plain data.** The runner can replay it, the minimizer can drop steps from it, and the exporter can turn it into code. A new flow means a new JSON file, never new runner code.

```jsonc
// adapters/store-checkout.json
{
  "name": "store-checkout",
  "baseURL": "http://localhost:4100",
  "invariant": "One deliberate checkout creates exactly one saved order for this test customer.",
  "reset":   [{ "method": "POST", "url": "/__test/reset" }],
  "operation": { "method": "POST", "urlPattern": "/api/orders" },
  "steps": [
    { "id": "open",   "action": "goto",  "url": "/?customer={{runId}}" },
    { "id": "submit", "action": "click", "selector": "[data-testid=place-order]", "triggersOperation": true },
    { "id": "wait",   "action": "waitFor", "selector": "[data-testid=status]" }
  ],
  "retry": [
    { "id": "retry", "action": "click", "selector": "[data-testid=place-order]" },
    { "id": "wait2", "action": "waitFor", "selector": "[data-testid=status]" }
  ],
  "observer": {
    "method": "GET",
    "url": "/__test/orders?customer={{runId}}",
    "count": "orders.length"
  },
  "expected": 1,
  "intentAgain": [   // used only by the negative control: a second deliberate purchase
    { "id": "again", "action": "click", "selector": "[data-testid=buy-again]" },
    { "id": "submit2", "action": "click", "selector": "[data-testid=place-order]", "triggersOperation": true },
    { "id": "wait3", "action": "waitFor", "selector": "[data-testid=status]" }
  ]
}
```

**Step actions:** `goto`, `click`, `fill` (selector + value), `press`, `waitFor` (selector, or `text`), `wait` (ms, discouraged).

Use `text` (optionally with `selector`) when the adapter declares the exact expected text. The unchanged store adapter above supplies only a status selector, so Ricochet waits for visible, non-empty status text that differs from the text shown before the preceding action, not just a visible status element.

**Template variable:** `{{runId}}`, a fresh id for each run. Data from different runs never mixes.

The `count` expression is a dotted path into the observer's JSON, so the runner never needs `eval`. Validate every adapter with zod at load time. On a bad adapter, print a clear error.

---

## 7. Scenarios

| Scenario | What happens | Expected on a correct app |
|---|---|---|
| `baseline` | No fault. Run the steps once. | count = expected (1). Proves the journey and observer work. |
| `lost-ack` | The first matching request goes to the server (`route.fetch()`). The runner checks with the observer that the commit happened, then calls `route.abort('connectionreset')` so the browser never sees the reply. Then the `retry` steps run (up to `maxRetries`, default 2). | count = 1 |
| `slow-ack` | The reply is held for `holdMs` (default 4000) while the retry steps run, then delivered. | count = 1 |
| `intent-twice` (negative control) | No fault. Steps, then `intentAgain`. | count = 2 |

**Cut:** "cancel before send" and "refresh before confirmation". Add them only if everything in section 10 is done.

**Lost-ack core (reference for Codex):**
```ts
let seen = 0;
await page.route(globToRegex(adapter.operation.urlPattern), async (route) => {
  const req = route.request();
  if (req.method() !== adapter.operation.method) return route.continue();
  seen++;
  const requestId = `${runId}-${seen}`;
  const headers = { ...req.headers(), 'x-ricochet-request-id': requestId };
  if (seen === 1 && scenario === 'lost-ack') {
    await route.fetch({ headers });          // server receives and may commit
    const after = await observe();
    timeline.add(after > before ? 'commit-observed' : 'commit-not-observed', { requestId, count: after });
    timeline.add('reply-dropped', { requestId });
    return route.abort('connectionreset');
  }
  if (seen === 1 && scenario === 'slow-ack') {
    const resp = await route.fetch({ headers });
    timeline.add('reply-held', { requestId, holdMs });
    await sleep(holdMs);
    timeline.add('reply-delivered', { requestId });
    return route.fulfill({ response: resp });
  }
  timeline.add('request', { requestId });
  return route.continue({ headers });
});
```

**Checks:**
- If the observer does not see the commit before the abort, mark the run "commit not observed" and don't count it as a lost-ack result.
- Take a screenshot after every step. Save it in the run folder.
- Every scenario starts with `reset` and a fresh `runId` (allocate it earlier only when reset itself templates it).
- During slow-ack, try the retry click while the reply is still held. If the control is disabled, record the blocked attempt; do not let Playwright queue a click after delivery.

---

## 8. Fixture store (our own demo app)

Folder `fixtures/store/`: Express on port 4100, one HTML page, fictional goods (for example "Harmattan Lamp, ₦18,000"), **no payments of any kind.**

**Page:**
- one product, a **Place order** button (`data-testid=place-order`) and a status line (`data-testid=status`);
- on success: "Order #<id> confirmed" and a **Buy again** button (`data-testid=buy-again`);
- on a network error: "Something went wrong. Try again." and the button is enabled again. This is the realistic behaviour that causes the bug.
- The page disables the button while a request is pending (so `slow-ack` tests the real case).

**Modes** (env `STORE_MODE`):
- `buggy`: every POST creates a new order.
- `fixed`:
  - The page makes an intent key with `crypto.randomUUID()` when the order form is shown, and makes a new one after **Buy again.**
  - It sends the key as the `Idempotency-Key` header.
  - The server keeps key → order. A repeated key returns the **original** order (200) instead of creating a new one. This is reconciliation.
- `naive`: the server refuses any second order from the same customer within 60 s (409). This is the wrong fix. It passes `lost-ack` and **fails** the negative control.

**Test hooks** (only when `TEST_HOOKS=1`):
- `POST /__test/reset` clears all orders.
- `GET /__test/orders?customer=` returns `{ "orders": [...] }`, read-only.

**Scripts:** `npm run store:buggy`, `store:fixed`, `store:naive`.

**Expected results matrix (this is the acceptance test for the whole tool):**

| Store mode | baseline | lost-ack | slow-ack | intent-twice |
|---|---|---|---|---|
| buggy | PASS (1) | **FAIL (2)** | PASS (1) | PASS (2) |
| fixed | PASS (1) | PASS (1) | PASS (1) | PASS (2) |
| naive | PASS (1) | PASS (1) | PASS (1) | **FAIL (1)** |

---

## 9. Real-world proof: RealWorld "Conduit"

**Why:** a store we built ourselves looks like a planted bug. RealWorld ("the mother of all demo apps") has many full-stack implementations people learn from. Repo: <https://github.com/realworld-apps/realworld>. Implementations are listed at <https://codebase.show/projects/realworld>.

**Plan for Codex:**
1. **Pick the app.** Choose one backend and one frontend that run **locally on Windows without Docker or Postgres**: SQLite or in-memory preferred. Try in this order:
   - the spec-compliant TypeScript backend the RealWorld README mentions (Nitro + Prisma + Zod);
   - then any CodebaseShow full-stack implementation that uses SQLite.

   Timebox: **2 hours.** Record the exact repos and commit SHAs in `RESULTS.md`. Never point the tool at the public hosted demo (api.realworld.show); local only.
2. **Write three adapters,** with no new runner code:
   - `conduit-comment.json`: post a comment on an article. Observer: `GET /api/articles/:slug/comments` and count the comments whose body contains `{{runId}}`. **Hypothesis: FAIL on lost-ack.**
   - `conduit-favorite.json`: favourite an article. Observer: the article's `favoritesCount`. Favouriting is idempotent by design in the spec. **Hypothesis: PASS.** This is our built-in false-positive check.
   - `conduit-article.json` (stretch): create an article. Observer: count articles by this author whose title contains `{{runId}}`. Hypothesis: FAIL.
3. **Reset:** use a fresh user per run (register through the API inside `reset`) and a seeded article. Document this.
4. **Baseline comparison:** also run the implementation's own test suite, or a normal "comment appears" Playwright test, and record that it passes. That is the "your test passed" half of the story.
5. **Report the results honestly** in `RESULTS.md`, whatever they are. If comments do not duplicate, say so; that is still a valid finding (the app is robust).

**Disclosure:** don't file bug reports or issues on those repos during the event unless Victor asks. If a real bug turns up, the README can say "found in <repo>@<sha>, reproduced locally".

**Fallback if no Conduit app runs within 2 hours:**
- add `fixtures/store` route `/seats` (reserve 1 of 10 seats) as the second flow, written as a JSON adapter only;
- say in the README that the real-app run is future work. Expect a lower user-value score.

---

## 10. Minimizer and exporter

**Minimizer** (`ricochet minimize <runId>`):
- Input: the recorded step list of a FAIL run (steps, retry steps, fault position).
- Try removing each step that does not trigger the operation, one at a time.
- Replay from `reset` 3 times. Keep the removal only if all 3 still FAIL.
- Hard cap: 30 replays in total. Print what was removed and how many replays were used.
- Never claim the result is globally minimal. Say "minimal over the recorded steps".

**Exporter** (`ricochet export <runId> --out exported/`) writes `exported/<adapter>-<scenario>.spec.ts`. The file:
- imports only `@playwright/test`;
- has the minimized steps inlined as plain Playwright calls;
- has the route interception inlined;
- calls the observer with `request.get` and asserts the count;
- has `BASE_URL` overridable by env;
- opens with a header comment: invariant, scenario, source run id, date, generated by Ricochet, and how to run it.

Example of the shape:
```ts
// Generated by Ricochet from run sc-20261218-0912 (lost-ack).
// Invariant: One deliberate checkout creates exactly one saved order for this test customer.
// Run: npx cross-env BASE_URL=http://localhost:4100 playwright test exported/store-checkout-lost-ack.spec.ts
import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:4100';

test('lost confirmation + retry must not create a second order', async ({ page, request }) => {
  const runId = `ricochet-${Date.now()}`;
  await request.post(`${BASE}/__test/reset`);
  let n = 0;
  await page.route(/\/api\/orders$/, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    if (++n === 1) { await route.fetch(); return route.abort('connectionreset'); }
    return route.continue();
  });
  await page.goto(`${BASE}/?customer=${runId}`);
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('status')).toHaveText('Something went wrong. Try again.');
  await page.getByTestId('place-order').click();   // the user retries
  await expect(page.getByTestId('status')).toHaveText(/^Order #\d+ confirmed$|^An order was already placed in the last 60 seconds\.$/);
  const res = await request.get(`${BASE}/__test/orders?customer=${runId}`);
  const body = await res.json();
  expect(body.orders.length).toBe(1);
});
```

**Acceptance:**
- The exported file fails on `STORE_MODE=buggy` and passes on `fixed`;
- it runs with plain `npx playwright test`, with Ricochet uninstalled;
- the same holds for a Conduit export if section 9 worked.

---

## 11. Report

`ricochet run` and `ricochet scan` write `reports/<runId>/` containing:
- `index.html`: a single static page, no framework. It shows:
  - the verdict banner (FAIL/PASS/FLAKY/UNVERIFIED);
  - the invariant in plain English;
  - expected vs observed count;
  - one vertical timeline with UI actions, request ids, "commit observed", "reply dropped / held / delivered" and screenshot thumbnails;
  - the minimized steps;
  - the path of the exported test.

  Keep the labels legible at 1080p for the video.
- `execution.json`: the same data, redacted (no cookies, no auth tokens, no headers beyond `x-ricochet-request-id`).
- `screens/*.png`.

`ricochet scan` also writes `reports/scan-<adapter>.html`: a table of every scenario with its verdict. This is the screen to show in the demo.

Cut: any live dashboard app, a trace scrubber or animations.

---

## 12. Repo layout and commands

```
ricochet/
  README.md            # see section 14
  RESULTS.md           # measured results tables, exact app SHAs
  NEXUS-LOG.md         # dated log of Nexus/Codex work (see section 15)
  AI-DISCLOSURE.md
  LICENSE              # MIT
  package.json
  tsconfig.json
  playwright.config.ts
  src/
    cli.ts             # ricochet run | scan | minimize | export | bench
    adapter-schema.ts  # zod schema + loader + template vars
    runner.ts          # reset → runId → steps → scenario → observe → verdict
    scenarios.ts       # baseline, lost-ack, slow-ack, intent-twice
    observer.ts        # dotted-path count, polling helper
    timeline.ts
    minimize.ts
    export.ts          # spec generator
    report.ts          # static HTML + execution.json
  adapters/
    store-checkout.json
    conduit-comment.json
    conduit-favorite.json
    conduit-article.json   # stretch
  fixtures/store/
    server.ts
    public/index.html
    public/app.js
  exported/            # committed sample exports (generated, then committed)
  reports/sample/      # one committed sample report; other reports gitignored
  scripts/
    repeatability.ts   # 10 fresh runs × modes → RESULTS.md table
  tests/
    adapter-schema.test.ts
    minimize.test.ts
    export.test.ts     # generated file compiles and contains the right steps
    e2e-matrix.spec.ts # the section 8 matrix, end to end
```

**Commands** (they must work in PowerShell and Git Bash; use `cross-env` for env vars):
```bash
npm install
npx playwright install chromium
npx cross-env TEST_HOOKS=1 npm run store:buggy  # terminal 1
npx ricochet scan --adapter adapters/store-checkout.json
npx ricochet minimize <runId>
npx ricochet export <runId> --out exported/
npx playwright test exported/store-checkout-lost-ack.spec.ts   # FAILS on buggy
npx cross-env TEST_HOOKS=1 npm run store:fixed  # restart terminal 1
npx playwright test exported/store-checkout-lost-ack.spec.ts   # PASSES
npx cross-env TEST_HOOKS=1 npm run store:naive
npx ricochet run --adapter adapters/store-checkout.json --scenario intent-twice   # FAIL: wrong fix caught
npm test                                # unit + matrix
npm run repeat                          # 10 runs per mode → RESULTS.md
```

Package name: the name `ricochet` on npm already belongs to an unrelated old package, so:
- set `"name": "ricochet-cli"` and `"private": true` in `package.json` (never publish during the event);
- keep the local bin named `ricochet` (`"bin": { "ricochet": "./dist/cli.js" }`, or run it through `tsx`);
- always run it from inside the repo after `npm install`, so `npx ricochet` resolves the local bin and never downloads the unrelated package. Also add `"ricochet": "tsx src/cli.ts"` to `scripts`, so `npm run ricochet -- scan ...` works too.

Repo hygiene:
- no `.env`, no keys, no private screenshots;
- `reports/` gitignored except `reports/sample/`;
- pin dependency versions;
- write the Node version in `package.json` `engines` (`>=22`).

---

## 13. Demo video script (Victor's own voice; target 3:00, trimmable to 2:00)

Record the screen at 1080p and speak live, or record the voice yourself afterwards. **No AI voice, no AI video.** Any language is fine.

| Time | Screen | Victor says (adapt freely) |
|---|---|---|
| 0:00–0:12 | Split: a green Playwright test on the left; the store's order list with **two orders** on the right | "This checkout test is green. And this customer has two orders. Here's why normal tests miss it." |
| 0:12–0:35 | Store page; tap Place order; "Something went wrong"; tap again | "The server saved the order, but the confirmation never reached the phone. On a weak network that happens. The shopper taps again, and the store saves a second one. That's who I built this for: engineers shipping checkout or booking flows to people on bad connections." |
| 0:35–1:15 | Terminal: `ricochet scan`; open the scan report; click the lost-ack row; timeline with "commit observed" then "reply dropped" | "Ricochet runs your existing journey under controlled faults. It lets the server commit, drops the reply, lets the user retry, and counts what was actually saved, not what the browser saw." |
| 1:15–1:45 | `ricochet minimize`, `ricochet export`, open the exported spec, run it: red. Switch to the fixed store, run again: green | "It shrinks the failure to the fewest steps and exports a plain Playwright test. No Ricochet needed in CI. Red on the bug, green on the fix." |
| 1:45–2:05 | Naive store: intent-twice FAIL | "And it catches the wrong fix. If you just block repeat orders, a customer who really wants two can't buy two. The negative control fails." |
| 2:05–2:30 | Conduit scan table: comment FAIL / favourite PASS (use whatever was really measured) | "This isn't a planted bug. I ran it on RealWorld Conduit, an app thousands of people learn from. [Say the real result.]" Then the RESULTS.md numbers. |
| 2:30–2:50 | NEXUS-LOG.md, Nexus Analytics (redacted), Codex `/model` showing Nexus Auto | "I built it with Codex through Fireworks Nexus on Nexus Auto. [One concrete thing Nexus did, from the log.]" |
| 2:50–3:00 | Your face or the logo | "My favorite feature about Fireworks Nexus is… [finish with a true example from this build]." |

**Rule:** only say results that RESULTS.md shows. The favourite-feature sentence must describe something you actually experienced. Pick it on Saturday from NEXUS-LOG.md.

**2:00 trim:** drop the slow-ack mention, shorten the Conduit part to one line, and shorten the Nexus part to one line plus the sentence.

---

## 14. README content (documentation is 5%, and judges reproduce from it)

1. Title and one-line pitch.
2. **Before:** a passing test while the store holds two orders. **After:** a failing exported test that turns green on the fix. Include one screenshot of the scan report.
3. Who it's for, and the problem in 3 sentences.
4. Quick start for Windows PowerShell and Git Bash (the section 12 commands, in order), with **expected output** after each command.
5. How it works: the section 5 diagram plus the four scenarios.
6. Writing an adapter: the annotated JSON from section 6.
7. Results: link to RESULTS.md (matrix, repeatability, Conduit, timing).
8. Limitations:
   - simulated lost replies through browser interception, not a real mobile network trace;
   - minimal only over the recorded steps;
   - needs a read-only observer;
   - local test environments only;
   - checks the one declared operation, not every endpoint.
9. Built with: Playwright, Express, zod, tsx (versions); MIT licence.
10. **How Nexus was used:** coding agent Codex, model `nexus/auto` (Nexus Auto), option open + closed, and a link to NEXUS-LOG.md. No AI at runtime.
11. AI disclosure: link to AI-DISCLOSURE.md.
12. Team: Victor (solo). Prior work: none; started Dec 17 2026.

---

## 15. Making Nexus use count (verification is pass/fail)

- Do all build work for this repo in Codex sessions connected through `nexus codex` with Nexus Auto.
- **NEXUS-LOG.md:** after each real task, add one line:
  - date and time;
  - the task in one sentence;
  - the model Nexus showed for that turn, if visible (write only what you actually saw);
  - the commit SHA;
  - the test result.

  Good tasks to log:
  - designing the timeline event format;
  - implementing the lost-ack route handler;
  - generating the Conduit adapters from the adapter interface alone;
  - diagnosing a flaky replay;
  - writing the exporter.
- Keep private screenshots out of the public repo. Submit the Analytics and Savings screenshots privately through the HackerSquad form.

---

## 16. Measurement (user value is 40%: show measured work saved against a baseline)

1. **Detection matrix:** the section 8 table, measured, plus the Conduit results. The baseline column shows the conventional success test or the app's own test suite passing.
2. **Repeatability:** 10 fresh runs per store mode and per scenario. Report the counts (for example "lost-ack on buggy: 10/10 FAIL"). Nothing made up.
3. **Time to a failing regression test** (label it honestly):
   - **Manual:** Victor, or a friend if one is willing, writes a Playwright test reproducing "customer charged twice" from a one-line bug report, using only the Playwright docs. Time it.
   - **Tool:** `ricochet scan` + `minimize` + `export`, timed from the same starting point.
   - Report the raw times and who did each. With one person it is a **self-benchmark**; say so.
   - Never present a target as a result.
4. Put the numbers on screen in the video and in RESULTS.md.

---

## 17. Build order with checkpoints

| # | When (WAT) | Codex builds | Done when |
|---|---|---|---|
| **CP1: 90-minute proof** | Thu Dec 17, right after V4 | Repo skeleton; fixture store (buggy/fixed modes, test hooks); a hardcoded Playwright script doing lost-ack on the store | Buggy store shows **2 orders** after the retry, and the observer saw the commit before the abort. Fixed store shows 1. Screenshot both. If route.fetch+abort misbehaves, add a test-only "drop reply after commit" switch in the fixture and disclose it. |
| **CP2: core tool** | Fri Dec 18 | Adapter schema; runner; 4 scenarios; observer; timeline; HTML report; `ricochet run` / `ricochet scan` | The section 8 matrix passes for buggy and fixed, driven by `store-checkout.json` alone. |
| **CP3: export + negative control** | Fri Dec 18 | Exporter, naive mode, `intent-twice` | The exported spec is red on buggy, green on fixed, and runs standalone. Naive fails `intent-twice`. |
| **CP4: real app** | Sat Dec 19, morning | Conduit setup (2 h timebox), the three adapters | Real verdicts recorded with SHAs, or the fallback taken and disclosed. |
| **CP5: minimizer + evidence** | Sat Dec 19, afternoon | Minimizer; `npm run repeat`; unit tests; RESULTS.md | Minimizer removes at least one padding step from a padded run. Repeatability table filled. `npm test` green. |
| **CP6: docs + freeze** | Sat Dec 19, evening | README, AI-DISCLOSURE, NEXUS-LOG tidy, sample report and exports committed; fresh-clone test | A fresh clone in a new folder follows the README to the same results. **Code freeze.** |
| **CP7: record** | Sun Dec 20, by 15:00 | Victor records; Codex helps prepare the screens | A 3:00 cut and a 2:00 trim exist; the voice is Victor's. |
| **CP8: submit** | Sun Dec 20, by 18:00 | Victor submits; office hours 19:00 if stuck | HackerSquad receipt saved, links checked signed out. Buffer until Mon 08:59. |

Claude checks each checkpoint with Victor. Nothing in judged code changes after CP6 except fixes to blocking bugs, each committed separately.

---

## 18. Cut list (do not build)

- A live dashboard, trace scrubber or animations.
- The "cancel before send" and "refresh" scenarios (unless everything is done by CP6).
- A hosted deployment. Everything runs locally; judges reproduce from the README.
- Any AI at runtime, or any payment code or real payment providers.
- Accounts, logins and a cloud service for Ricochet itself.
- Auto-generating adapters from recorded clicks (future work).
- Firefox and WebKit (Chromium only).

---

## 19. Risks and what reverses the plan

| Risk | Early sign | Response |
|---|---|---|
| A card or a country block at Nexus sign-up | Seen at V2 | Stop. Don't enter a card. Drop the event. |
| Organizers say no prizes to Nigeria | Answer to V3 | Drop the event, or continue only if Victor wants it for the tech. |
| Real apps block the retry after a lost reply (no duplicate) | CP4 | Report it honestly as a robust result; the fixture carries the story; user value drops to about 3/5 (about 70/100). |
| Conduit won't run on Windows within 2 h | CP4 | Seats fallback, disclosed. |
| route.fetch + abort behaves differently than expected | CP1 | Test-only reply gate in the fixture, disclosed. |
| Nexus Pro usage runs out (turns pause) | Codex turns pause | Keep tasks small, keep other projects off Nexus (V5); OpenAI turns use the Codex sign-in. |
| Nexus Auto picks a model that needs a Provider Key | Codex error on a turn | Retry the turn; log it; mention it on Discord if it repeats. |
| Video length limit turns out short | The HackerSquad form, Fri | Use the 2:00 trim. |
| Judges see it as "just Playwright" | n/a | Lead with the exported test, the negative control and the real-app result, never only the two-orders moment. |

---

## 20. Honest scores (Indie weights)

| Criterion | Weight | Score /5 | Why |
|---|---|---|---|
| User value | 40% | 3.5 | A clear user and a real bug class; real-app results lift it; developer-only audience |
| Technical execution | 30% | 4 | Commit-then-drop, independent observer, minimizer, standalone export, negative control |
| Presentation | 25% | 3.5 | The two-orders opening is strong but was shown before (BROWNOUT); depends on Victor's delivery |
| Documentation | 5% | 4.5 | Reproducible, local, no keys |
| **Weighted** | | **≈3.7/5 ≈ 74/100** | Fixture-only version ≈ 70 |

Kept separate from the scores: prize payout to Nigeria (unconfirmed), the card question at pass redemption (unknown) and video length (unpublished).

---

## 21. Submission checklist (HackerSquad, opens Fri Dec 18, 17:00 WAT)

- [ ] Registration approved (V6). The same email on registration, Nexus and HackerSquad.
- [ ] Track Indie, model option open + closed, solo, coding agent Codex, model Nexus Auto.
- [ ] Overview, target user, problem, what was built, limitations.
- [ ] Public GitHub URL: README, setup, versions, model settings, sample data, test commands and expected output. Keep that exact revision live through judging.
- [ ] Prior work: none. Third-party: Playwright, Express, zod, tsx. AI disclosure (Codex via Nexus wrote most of the code; Victor directed it, reviewed it and can explain it).
- [ ] Demo video: human voice (Victor's); problem, walkthrough, real input and result, the Nexus sentence; within the form's time limit.
- [ ] Redacted Analytics and Savings screenshots, submitted privately, showing dates, models and savings, plus a one-line note linking them to this repo.
- [ ] All links checked signed out; screenshot of the receipt; commit SHA saved.
- [ ] If the upload fails, report it in Discord immediately with a screenshot, before the deadline.
