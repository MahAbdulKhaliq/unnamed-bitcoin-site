# Overdrive checklist

See [DESIGN.md](DESIGN.md). Tick an item only after its **Done when** check has passed. Nothing is committed until the owner reviews it.

## Phase 1: settings core (no visible change yet)
- [x] 1.1 Add `src/lib/settings.ts`: types, `boot` (which parses and checks the stored JSON itself, since it runs inline), `getSettings`, `setSettings`, `onSettings`, `scheme`, `motionOn` and `formatClock`, plus `settings.test.ts`.
  **Done when:** vitest passes the parse, defaults, reduced-motion default, bad JSON, bad zone and formatClock cases (UTC, America/Toronto, local).
- [x] 1.2 Add `PALETTES` (dark and light), `colors()` and `paletteCss()` to `theme.ts`, and extend `theme.test.ts` to check both palettes.
  **Done when:** every series in each palette has at least 3:1 contrast against its plot (unit test).

## Phase 2: theme across the site
- [x] 2.1 Base: the boot inline script, the injected palette CSS, `color-scheme` from the scheme, light tokens in `site.css`, the hard-coded header and hover colours made into tokens.
  **Done when:** with `emulateMedia` set to light, pages render light (`data-scheme=light`); with dark, they render dark. Checked in the browser.
- [x] 2.2 Static markup uses `var(--c-*)`: legend chips, lede words, gauge, home chart.
  **Done when:** grep finds no `COLORS.` in `.astro` files, and the legend colours change with the scheme in the browser.
- [x] 2.3 The chart takes its colours from `colors()` and repaints on `settings-change` or a scheme change.
  **Done when:** after a theme switch, the canvas price colour at a known day equals the palette for the new scheme (e2e).

## Phase 3: gear and panel
- [x] 3.1 Gear button and popover panel (theme segmented control, animation switch, zone select), positioned under the gear, with entry and exit motion.
  **Done when:** `settings.spec` passes on open and close, persistence, System following the device, and motion off; the panel looks right at 1440 and 375 in both schemes.
- [x] 3.2 Circular view-transition reveal on a theme change. (The reveal was seen running in the browser; no automated check of the circle mid-way.)
  **Done when:** it looks right in the browser with motion on, and the change is instant with motion off.
- [x] 3.3 Time zone applied to every live time and rewritten on change.
  **Done when:** the `settings.spec` zone test passes and `live.spec` passes pinned to UTC.

## Phase 4: motion
- [x] 4.1 Motion tokens and the global off switch.
  **Done when:** computed transitions are `none` under `data-motion=off` (e2e).
- [x] 4.2 Animated accordions.
  **Done when:** the `motion.spec` accordion test passes and power-law-layout still passes.
- [x] 4.3 Live price digit roll, the readout share count-up and the gauge slide on the power-law page. The panel entrance was dropped (DESIGN D5). The digit roll is not yet seen with a real live update.
  **Done when:** they look right in the browser and the final text equals the plain value (e2e).

## Phase 5: home Deep field
- [x] 5.1 Hero slot in Base, hero layout, big chart, keeping every home hook.
  **Done when:** home.spec passes, and there is no overflow at 375 or 1440.
- [x] 5.2 Deep-field canvas: layers, parallax, drift, pausing off-screen and in hidden tabs, one still frame with motion off.
  **Done when:** the `motion.spec` field tests pass, and it looks smooth in the browser at 1440 and 375 in both schemes.
- [x] 5.3 Entrance choreography: draw-in, dot landing with a pulse, share count-up, copy stagger.
  **Done when:** the `motion.spec` end-state test passes and the timing looks right in the browser.

## Phase 6: finish
- [x] 6.1 `playwright.config` set to reduced motion; specs updated for palettes and zones; `npm run gate` green.
  **Done when:** the gate passes.
- [x] 6.2 Update the root DESIGN.md (light returns, motion tokens, settings, deep field) and the surface brief, and add the settings and motion notes to the verify feature map.
  **Done when:** the docs name the new tokens and rules.
- [x] 6.3 Independent QA against QA.md. (Full run: pass with issues, 9 found; all fixed; the narrow re-check found all 10 items fixed with no regressions.)
  **Done when:** the qa-reviewer has run, and its findings are fixed and re-checked.
