# Design pass QA guide

For a reviewer with no memory of the build. Read [DESIGN.md](DESIGN.md) (the approved plan) first. Repo: G:\Work\bitcoin-site. Windows, Node only (use `node -e` for scripting). Never touch port 4321 (the owner's dev server) and never print `.env*`.

## Setup

1. `npm ci` if `node_modules` is missing.
2. Gate: `npx tsc --noEmit -p .`, `npm run lint`, `npm run depcruise`, `npm test`, `npm run check`, `npm run build`, `npx playwright test` (it builds and serves its own preview on 4322). All must pass.
3. For looking: `node .claude/skills/verify/scripts/verify.mjs launch` (preview on 4329), `... stop` when done. Astro allows one preview per project, so stop the 4329 preview before running `npx playwright test`. Screenshots of every page: `node .claude/skills/verify/scripts/shots.mjs` while 4329 runs.

## Requirements and how to check them

| ID | Requirement | How to check |
|---|---|---|
| S1 | One shared stylesheet; no page re-declares h1/h2/table/.lede/.note | `grep -rn "h1 {\|h2 {\|table {\|\.lede {\|\.note {" src/modules src/pages` finds only selector-scoped overrides (such as `.legend h2`, `.modules h2`, `.chart-notes .note`), never a bare re-declaration; `src/styles/site.css` has them |
| S2 | No hard-coded colours in `.astro` styles | `grep -rnE "#[0-9a-fA-F]{3,8}\b" src --include=*.astro` finds none in style rules |
| S3 | Dark background unchanged (#1a1a19) | layout.spec passes |
| S4 | Chart follows a scheme switch without reload | the theme e2e test; or by hand: open /power-law/, switch OS/devtools scheme, axis text colour changes |
| C1 | No overlapping chart labels at 1280, 375, 320 px | the label e2e test; screenshots of /power-law/ at each width |
| C2 | Every confirmed extreme labelled at 1280 px | label e2e test |
| C3 | Chart rules intact: tooltip by date, 1 Jan ticks (16/7/5), no shading, colour zones | chart-rules.spec, chart-drawing.spec pass |
| C4 | Legend and controls usable at 375 px; warnings visible in both themes | screenshot; controls.spec; enter `topC=-20` in the URL and see the warning |
| P1 | Two range charts on /percentile/, one row per table row, one latest-value line, a dashed 1× line on the ratio chart | percentile.spec; screenshot |
| P2 | Chart marks agree with the tables (p5, p25, median, p75, p95, latest) | for 2 rows, recompute each mark's left/width % from the table values with `rangeChart` and compare with the inline styles |
| P3 | The visual plot is aria-hidden with a text caption; tables remain as the data; axis labels never touch at 375 and 320 px | read `dist/percentile/index.html`; percentile.spec |
| H1 | Home lists each live module with link, summary, and a dated figure matching the module page | home e2e; compare figure to /power-law/ and /percentile/ |
| V1 | Validation page uses shared tables; validation.spec still passes | test + screenshot |
| A1 | axe clean in light, dark and stale on all pages; no overflow at 375 px | a11y.spec |
| D1 | `PRODUCT.md` and root `DESIGN.md` exist and describe the built system | read them; spot-check 3 tokens in DESIGN.md against site.css |

## Edge cases and failure paths

- 320 px wide: labels dropped rather than overlapping; nothing overflows.
- Uncertainty on (`?u=1`): extra dotted lines; labels still don't collide.
- Prototype preset: projected markers move; labels re-place.
- Stale state (clock 10 days past the data): notice styled with the warning token, contrast passes.
- A param that crosses lines (`?topC=-20`): warning colour readable in light and dark.

## Results

| ID | Result (pass/fail) | Evidence |
|---|---|---|
| S1 | | |
| S2 | | |
| S3 | | |
| S4 | | |
| C1 | | |
| C2 | | |
| C3 | | |
| C4 | | |
| P1 | | |
| P2 | | |
| P3 | | |
| H1 | | |
| V1 | | |
| A1 | | |
| D1 | | |
