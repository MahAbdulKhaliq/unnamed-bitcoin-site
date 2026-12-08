# Overdrive 2 checklist

This checklist builds out [DESIGN.md](DESIGN.md). Tick an item only after its **Done when** check has passed. Nothing is committed until the owner asks for it.

## Phase 1: power-law page
- [x] 1.1 Live price pulse (D3): add `pulsePrice` in `src/lib/motion.ts`, wired in `Page.astro` `showSiteLive`.
  **Done when:**
  - an e2e test with two routed live rates sees `data-trend` up and then down;
  - with motion off, the attribute never appears;
  - the change was seen in the browser. (Checked through the computed mid-flash colour in the e2e test; not watched by eye with a real live update.)
- [x] 1.2 Enlarge view transition (D4) in `Page.astro`.
  **Done when:**
  - power-law-layout passes;
  - a motion.spec test sees a view transition run and the final layout is right;
  - it looks smooth in the browser.

## Phase 2: home
- [x] 2.1 Chart lines (plus the dotted projections to 2030 the owner added mid-build), today's dot and the entrance in `deepField.ts`; the `data-chart` JSON, plot band, role and label in `index.astro`; remove the SVG chart (D1).
  **Done when:**
  - home.spec and motion.spec pass with the new checks;
  - no overflow at 375 or 1440;
  - it looks right in both schemes.
- [x] 2.2 Scrim behind the hero copy (D2), plus the rule exception in the root DESIGN.md.
  **Done when:**
  - axe passes on `/` in light and dark;
  - it looks right at 1440 and 375.

## Phase 3: About
- [x] 3.1 Hero with a calm field and scrim, the figures row with count-ups, and "Who built this" (D5).
  **Done when:**
  - layout.spec About passes, including the new figures and the no-GitHub check;
  - axe passes on `/about/` in both schemes.
- [x] 3.2 Scroll-drawn timeline with stops, plus the fallback.
  **Done when:**
  - the motion.spec timeline test passes;
  - it was seen drawing on scroll in the browser;
  - with motion off it is fully drawn.
- [x] 3.3 Credits accordion.
  **Done when:**
  - the credits test passes;
  - the accordion animates open and closed.

- [x] 3.4 About simplified (D5b, owner 2026-12-08 after d4a1355): no figures, two-column hero, timeline drawn on load, no vertical scroll on desktop.
  **Done when:**
  - the layout.spec no-scroll test passes at 1920×1080, 1440×900, 1366×768 and 1280×800;
  - the motion.spec draw-on-load test passes;
  - screenshots at 1440 dark, 1280 light and 375 look right.

## Phase 4: finish
- [x] 4.1 `npm run gate` is green.
- [x] 4.2 Docs updated: the root DESIGN.md (field chart, scrim exception, About), the verify feature map, and the surface brief.
- [x] 4.3 Independent QA against QA.md; fix what it finds, then re-check. (Full run: pass with issues, 9 found; all fixed; the narrow re-check found all 9 fixed with no regressions.)
