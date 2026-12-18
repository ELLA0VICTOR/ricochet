# Ricochet landing, design spec (Railway style)

Companion to `index.html` and `docs.html` in this folder, the working reference. Where this file and the reference disagree, the reference wins. Every Ricochet fact, command, run id and output line on the pages comes from the public repo (README.md, RESULTS.md, `adapters/*.json`, `exported/store-checkout-lost-ack.spec.ts`), read Dec 18, 2026. Do not add customers, usage numbers, quotes or claims that are not in the repo.

## 1. Source and what was copied

- Studied railway.com in a real browser at 1920 x 992 on Dec 18, 2026, plus Victor's 15 screenshots.
- The live page and his screenshots differ. Live: sans headings and a mountain-bridge hero. His screenshots: serif headings, a painted night sky with clouds, a purple primary button, a carriage-doors CTA and a halftone wordmark scene with a train. The reference follows his screenshots, because that is the version he asked for.
- Copied from Railway: layout, section order, spacing, colour values, type scale, card shapes, console chrome, the timeline rail and its traffic-light marker, the motion ideas and their timing.
- Not copied: no Railway image, illustration, logo, wordmark, customer logo or text. All art is original and drawn in code (section 5). The Ricochet mark is an original "M-peak with a bounce" glyph in an inline SVG symbol (`#logo`).

## 2. Tokens

```
--bg #13111c        page
--bg-2 #181622      footer, alt sections
--panel #1b1926     cards
--panel-2 #211f2d   raised cards
--line rgba(255,255,255,.08)   hairlines
--line-2 rgba(255,255,255,.14) console borders
--ink #f4f3f8  --ink-2 #c9c8d3  --mute #a3a2b2  --mute-2 #7d7b8d
--purple #8a43e1 (primary, active tab fill)  --purple-2 #6b3fb0  --purple-ink #c9a8ff
--green #3fb27f (PASS, online)  --red #e5484d (FAIL, cut)  --amber #e09a4a (retry)  --teal #5fb3bd
Section card tints (rail colour per section): teal, green (network), amber (retry), mint (observe), purple (export)
Proof band: wine #2a1620 to #1d1219
Radii: 16 (sections, hero), 12 (consoles, cards), 8 (buttons, chips)
Page inset: clamp(12px, 5.6vw, 108px); content wrap 1140px
```

## 3. Type

- Headings: Source Serif 4, 600, letter-spacing -0.022em. Hero h1 clamp(40px, 5.4vw, 78px)/1.06; section h2 about 52px at 1920.
- Body and UI: Inter 400/500/600, 16px/1.55; hero lede clamp(17px, 1.5vw, 22px).
- Console UI (chrome, chat, steps, tabs, nodes, tables): Inter 11 to 12px, the same face Railway uses in its consoles. Numbers use tabular figures.
- Mono (JetBrains Mono 12px, ligatures off) only in code, terminal and log panes and on the split-flap board.
- The reference loads these from Google Fonts. The real site self-hosts them (`@fontsource` or woff2 files in `public/fonts`).

## 4. Sections, top to bottom

1. Nav: logo, How it works, Scenarios, Results, Docs, GitHub, "Run a scan". Gets a dark blurred background after 8px of scroll.
2. Hero: painted sky (section 5), serif headline "Ricochet writes the test your checkout is missing", lede, purple "Run a scan" and dark "Read the docs".
3. Hero console (plays like a video): compact app chrome (38px top bar, 12px text) with a chat log on the left and a pane with Flow, Report and Spec tabs on the right. Five scenes of 10.5 s each (Scan, Drop, Retry, Observe, Export) under a tab bar whose active tab fills left to right as its progress bar. Clicking a tab jumps to that scene. A mouse pointer moves and clicks through each scene: it clicks the input, types, presses send, hovers the flow nodes, clicks the Report and Spec tabs and hovers the lost-ack row. Pressed controls dip slightly. It plays only while on screen. A one-line note under it says it is a replay of real runs.
4. "Tested against / built with" grid (12 cells, 6 x 2, 3 x 4 on phones): Playwright, Chromium, Node.js, TypeScript, Express, Zod, Moleculer, Sequelize, SQLite, Next.js, GitHub, npm. Each cell shows the project's official open-source mark in monochrome white (24px) beside its name in Inter. Marks come from simple-icons 16.41.0; Playwright's mark comes from the playwright-core package. NeDB and RealWorld have no marks, so they are not in the grid.
5. Timeline rail: a thin vertical rail inset inside the left of five section cards, as on Railway: about 90px left of the content, never on the card edge (`--rail-x`). Line #3a3f4e, filled part #596071, 4px wide. Stations are 13px white rings on a dark halo. A capsule marker (the "slim traffic light", five dots) follows scroll at 45% of the viewport, the rail fills behind it, and the marker takes the colour of the section it is in. Each station has a label chip.
   - Scan: canvas console that cycles the four real adapters every 4.8 s, with a pointer that presses Scan and then hovers the verdict node (page, operation, observer, verdict nodes with wires and moving packets).
   - Drop (network card): checkout page and store cards that move apart, a green pill "fetch | saved=1 | reply dropped | ECONNRESET", green request particles, replies cut at the midpoint into red scatter. 4.6 s loop.
   - Retry (scale card): "Place order" card; three retry-path copies rise 1, 2, 3, merge, split four ways into the four scenarios, merge again. 9 s loop.
   - Observe (mint monitor console): the pointer clicks the query field, types the real Conduit scan command, presses Run, then bars per scenario, a 4 x 10 grid filling to "40 of 40", an observer-count step graph (0, 1, 2) with the reply-drop marker, and the real log rows. 13 s loop.
   - Export: the real spec on the left; on the right stacked windows (spec, scan report, adapter excerpt, test output) that cycle like an app switcher every 2.6 s.
6. Proof band (wine): three cards (Moleculer Conduit, Express, store fixture) with the real results and commit ids, then a marquee of real output lines.
7. Split-flap board: small cells (about 27px wide, 4px gaps, 21 to 40 columns). The filled block sits in the middle, a little left of centre, and the blank cells around it fade out toward the edges with varied dark and darker tones. Headline "40 repeat runs. 40 double saves.", rows SCENARIOS 4, RETRY PATHS 3, APPS TESTED 3, DOUBLE SAVES 40, AI AT RUNTIME 0. Label letters mix bright and dim, numbers are white, one character per box, flips when it scrolls into view. A note under it says where each number comes from.
8. Doors CTA (headline 24 to 32px, 40px "All Aboard" button): two dark doors slide apart with scroll (eased over 70% of the section) to show "A safer checkout is now boarding", "All Aboard" and the copyable install command `git clone https://github.com/ELLA0VICTOR/ricochet && cd ricochet && npm ci`.
9. Halftone scene: dotted mountains, a large halftone "Ricochet" wordmark, a perspective ceiling grid, a halftone cloud that drifts, and a ball that skips along the ground line (Ricochet's version of the train). Then two footer cards and the link columns.

## 5. Original art

All drawn in code in `assets/art.js`; nothing is downloaded.
- Hero sky: SVG with turbulence and displacement filters for a painted look, built as four layers (sky and stars, clouds, brush strokes, ridges and haze). Each layer is rendered once to a canvas (device pixel ratio capped at 1.5). Only the cloud and stroke layers move, by CSS transform over 38 s and 47 s, alternating. Do not animate live SVG filters: that dropped frames in testing. With this approach the page held about 59 fps with everything running.
- Halftone scene: a grey-scale scene drawn off screen, then turned into dots (cell 4.2px, 3.2px on phones). The cloud is a separate halftone sprite that drifts; the ball is drawn on its own canvas each frame.

## 6. Motion rules

- Every loop runs only while its section is on screen (IntersectionObserver) and stops when it leaves.
- Easing: cubic-bezier(.2,.8,.2,1) for growth, cubic-bezier(.6,0,.2,1) for the window stack, ease-in-out for drift.
- Reveal on scroll: fade up 18px over 0.8 s.
- `prefers-reduced-motion: reduce`: no loops or drift; each animated block shows its final, readable state (console on its last line, scale card split, board filled, doors open, rail static).

## 7. Phones (390 wide)

Checked at 390 x 844 with motion on and off. One-column consoles; side rail of the console hidden; console titles and tabs that would crowd the top bar hidden; scene tabs show labels only; hero flow nodes at 44% width in two columns; the report table drops its bar column; chart labels wrap; the install command scrolls inside its box; the timeline rail sits 30px from the screen edge, inside the cards. No horizontal scroll anywhere.

## 8. Docs page (`docs.html`)

Same nav and footer. Sticky left sidebar (Get started, Concepts, Reference) and one long article: Install, Quick start, Real-app targets, Scenarios, Retry paths, Verdicts, Export, Writing an adapter (the full real store adapter), Commands, Limitations. Command blocks are solid; their real output sits under them in dashed blocks. On phones the sidebar becomes wrapped chips above the article.

## 9. Restyling the scan report later

`reports/scan-*.html` is generated by the frozen tool, so leave it alone for now. When code changes are allowed again, restyle the report template only (no logic change):
- Use the tokens in section 2 and the three fonts in section 3; dark page `--bg`, one console-style card per scenario.
- Header: adapter name, base URL, date, then a one-line verdict ("1 of 4 scenarios failed: lost-ack").
- Table like the hero Report pane: Scenario, Verdict chip (PASS green, FAIL red, FLAKY amber, UNVERIFIED grey), Expected, Observed, a bar for observed vs expected, run id in mono.
- Under a failing row: the step timeline (open, submit, wait, retry, wait2, observe) and the command to export it.
- Keep it one self-contained HTML file with inline CSS and no external requests, so it still opens from disk.

## 10. Content rules

- Name is always Ricochet. Never show `npm install ricochet` or `npx ricochet` as an install: the npm name belongs to someone else. Install is the git clone line.
- Output lines are copied from the README and the real exported spec, shortened only by cutting lines, never by rewriting them.
- No customer logos, testimonials, user counts or uptime numbers: Ricochet has none yet.
