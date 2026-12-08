# Overdrive: "Deep field", plus site settings

Owner's request (2026-12-08): make the site more remarkable. Add a settings gear at the top right with the theme (System, Light or Dark), animations on or off, and a time zone for the live price times. Use animation on the home page and on accordions, dropdowns and similar controls.

## Owner decisions (2026-12-08)

| Decision | Choice |
|---|---|
| Direction | **Deep field**: a full-width home hero. A canvas field of faint log-scale grid lines, halving markers and specks drifts with the cursor, behind a large chart that draws itself in. Settings, accordions and numbers move as well. |
| Time zone default | **The visitor's local zone.** The choices are Local, UTC, or any IANA zone. Daily closes stay dated by UTC day, because that is how the data is cut. |
| Theme default | **System.** Light returns with its own warm-paper palette. This replaces "dark only" from 2026-12-07. |

## What stays

- Every page, control, data hook and test contract.
- The chart rules: tooltip by date, year ticks, no fill, price colour zones.
- The rules: data owns colour, one palette, tabular numbers, no kickers, amber only for today.
- WCAG 2.1 AA (axe) in light and dark.
- No horizontal overflow at 375 px.
- No new runtime dependencies.

## D1 Settings: data and persistence

`src/lib/settings.ts` is the single owner of the settings.

```ts
type Theme = 'system' | 'light' | 'dark';
type Zone = 'local' | 'UTC' | string;   // string: an IANA zone accepted by Intl
interface Settings { theme: Theme; motion: boolean; zone: Zone }
```

- **Storage.** Settings live in `localStorage['ubs.settings']` as JSON. `boot()` validates each field and falls back to the default for anything bad.
- **Defaults.** Theme `system`. Motion is on unless the device asks for reduced motion. Zone `local`. Motion is saved only once the reader sets the switch; until then it follows the device live, so changing only the theme or zone never pins it.
- **First paint.** `boot()` is self-contained and serialised with `toString()` into an inline `<head>` script. It sets `data-scheme` (light or dark, with system resolved) and `data-motion` (on or off) on `<html>` before first paint, so nothing flashes. The head script and the modules run the same code.
- **API.**
  - `getSettings()` reads the current settings.
  - `setSettings(patch)` saves the change, reapplies the attributes and dispatches `settings-change` on `window` with the new settings.
  - `scheme()` returns the resolved light or dark.
  - `motionOn()` says whether animation is on.
  - `onSettings(fn)` subscribes to changes.
  - A `matchMedia` listener reapplies the theme when it is `system` and the device scheme changes.

## D2 Theme: two palettes, one source

- **Series colours.** `theme.ts` holds `PALETTES = { dark, light }` with the same keys as today's `COLORS`. `COLORS` stays as `PALETTES.dark`, so existing imports keep compiling. `colors()` returns the palette for the current scheme.
- **One palette rule.** `paletteCss()` turns `PALETTES` into CSS custom properties (`--c-price`, `--c-top`, …). The rule set is `:root` for dark and `:root[data-scheme=light]` for light. Base injects it, so static markup (legend chips, lede words, the home chart, the gauge) uses `var(--c-*)` and follows the theme with no script.
- **UI tokens.** `site.css` holds the dark tokens on `:root` and the light overrides on `:root[data-scheme=light]`. The header colour (`--bar-bg`) and the button hover colour (`--hover`) become tokens.
- **Light palette.** A warm-paper ground (#f6f4ee), ink #16181b and a darker, gold-leaning amber for today (#8a6500), so text passes AA and today stays distinct from the top line's orange (#c2410c). The series colours are darkened to keep 3:1 against the light plot. `theme.test.ts` checks both palettes.
- **Canvas labels.** Axis tags and crosshair labels pick near-black or white ink per fill (`inkOn` in `theme.ts`), whichever contrasts more, so they pass AA in both schemes.
- **Browser bar.** `boot()` sets `theme-color` to the top bar's colour in the applied scheme.
- **Repainting the chart.** The chart takes colours from `colors()` when it builds datasets. On `settings-change` or a device scheme change, it rereads the theme and rebuilds through its own `refresh()`. This replaces the bare `prefers-color-scheme` listener.
- **Theme switch.** When the theme changes from the gear with motion on, `document.startViewTransition` reveals the new scheme as a circle that grows from the gear (`clip-path` on `::view-transition-new(root)`, 650 ms, ease-out). Where the API is missing, or motion is off, the change is instant.

## D3 The gear and the settings panel

- **Placement.** The gear sits in the top bar, at the far right after the price. It is an icon button (`aria-label="Settings"`, `aria-expanded`) with `popovertarget="site-settings"`.
- **Panel.** A native `popover="auto"`, which closes on Esc or an outside click. It is `role="dialog"` with `aria-labelledby` pointing at its heading. It is placed under the gear (fixed, right-aligned to it) and is never wider than `100vw - 16px`.
- **Theme.** A fieldset "Theme" with a segmented radio group: System, Light, Dark. A sliding thumb shows the selected option.
- **Animations.** A checkbox styled as a switch (`role="switch"`). Its note says it is off by default when the device asks for reduced motion.
- **Time zone.** A `<select>` listing "Local (America/Toronto)", "UTC", then every zone from `Intl.supportedValuesOf('timeZone')`. Where that API is missing, it lists only Local and UTC.
- **Motion.** The panel enters from the gear with `@starting-style`: a clip-path circle opens from the gear's corner while the panel settles 6 px and fades in (280 ms fade, 480 ms circle and settle). It exits the same way with `allow-discrete`. The gear turns 60° while the panel is open.
- **Focus.** Opening the panel focuses the chosen theme, so arrow keys change it at once. Esc closes the panel and focus returns to the gear.
- **Saving.** Changes apply and save immediately; there is no Save button.

## D4 Time zone for live times

- **Formatter.** `formatClock(ms, zone)` in `src/lib/settings.ts` returns "Dec 8, 01:50 EST" via `Intl.DateTimeFormat` with `timeZoneName: 'short'`. For UTC it returns "Dec 8, 01:50 UTC".
- **Where it applies.**
  - the live time in the top bar, which keeps its short form "01:50 EST";
  - `statusText` under the chart: live price, checked at, site data updated;
  - the readout's "live price at …" label.
- **Daily closes** keep their UTC-day dates.
- **On change.** Every live time is rewritten in place when the zone changes.
- **Phones.** Up to 480 px, the top bar shows only the live price, so the name, price and gear fit one row. The time is still in the status line and the readout. (Changed during the build, 2026-12-08.)

## D5 Motion system

- **Off switch.** `html[data-motion=off]` turns off every transition and animation (`transition: none !important; animation: none !important`). Scripts check `motionOn()` before starting Web Animations or view transitions.
- **Tokens.** `--ease-out: cubic-bezier(.16,1,.3,1)`. `--ease-spring` uses `linear()` for a small overshoot and falls back to `--ease-out`. Durations are `--dur-1` 160 ms, `--dur-2` 280 ms and `--dur-3` 480 ms.
- **Accordions** (`src/lib/accordion.ts`). Opening unhides the body, then animates its height and vertical padding from 0 to their natural values while the content fades and rises 6 px (380 ms open, 300 ms close, ease-out). Closing reverses this and sets `hidden` at the end. A toggle during an animation starts from the values on screen, so it reverses without a jump. The chevron rotates with the spring.
- **Live price roll.** `rollText(el, text)` rewrites the top bar's live price. Only the digits that changed slide up from below with a brief blur (360 ms, staggered 28 ms). The final text is the plain string, so screen readers and tests read the price.
- **Power-law page.** The readout's share counts up from 0 on the first reading, and the gauge tick slides to each new place (settings changes included). No panel entrance: the craft floor asks for one authored moment, not the same entrance on every section, and the home page has that moment. (Changed during the build, 2026-12-08.)

## D6 Home: Deep field hero

- **Structure.** The hero moves out of the panel into a full-width `section.hero[data-home-summary]`, rendered through a new `hero` slot in Base (between the header and main), so it can span the window without overflowing.
- **Layers, back to front:**
  1. `canvas.field` (aria-hidden), the deep field. Its x axis runs from 2009 to 2033 and its y axis is log from $0.01 to $10M, across the whole hero. It draws:
     - faint decade lines, each labelled ($0.01 to $10M) just left of the chart like an outer scale, or at the right edge when the hero stacks;
     - the four past halvings as solid hairlines and the next estimated halving dashed, with year labels;
     - about 160 specks at three depths.
     Each layer drifts by depth × 18 px toward the pointer, eased with a lerp of 0.06, plus a slow sine drift. Colours come from `--grid`, `--muted` and `--text`, so the field has no hue. The bottom edge is masked so the field fades into the page.
  2. `.hero-in`, a two-column grid (max 1440 px, the page's padding). On the left:
     - the h1 site mark at display size;
     - h2 "Where Bitcoin stands" with its date aside;
     - the headline sentence at 40 px with the share in amber;
     - the facts (close, fair price, place in band);
     - the link to the chart.
     On the right is the large chart (the same `sparkline()` at 720×380), with its existing hooks: `svg[data-spark]`, four paths, `data-spark-price`, `data-spark-today`, and the link name.
- **Entrance** (motion on, once per load):
  - the field fades in over 1.6 s and the chart's axes over 0.5 s;
  - the top, fair and bottom lines draw left to right (`pathLength=1`, `stroke-dashoffset` 1 to 0, 1.1 s, starting at 0.15 s and staggered 120 ms);
  - the price traces from 0.45 s to 2.2 s;
  - today's amber dot scales in with the spring at 2.1 s, and one ring pulses out and fades (1.2 s, from 2.3 s);
  - the headline share counts up from 0 to its value over 1.5 s, after 0.25 s;
  - the copy column rises in with a slight blur, staggered 80 ms.
- **Motion off.** The field draws one still frame and everything shows in its final state.
- **Below the hero.** `main` keeps the lede and the module list, unchanged.
- **Performance.**
  - Canvas 2D, with the device pixel ratio capped at 2.
  - `requestAnimationFrame` runs only while the hero is in view (IntersectionObserver) and the tab is visible.
  - Resizes go through a ResizeObserver.
  - The specks are precomputed; a frame allocates only a few small tuples and label strings.
  - Target 60 fps: the frame budget is a few hundred strokes.

## D7 Tests

- **Reduced motion by default.** `playwright.config` sets `reducedMotion: 'reduce'`, so existing specs see final states with no timing. A new `motion.spec.ts` turns motion back on (`no-preference`) and checks:
  - the home draw-in ends with the dashoffset at 0 and the share at its value;
  - the field canvas paints, and stops painting when the hero is off-screen;
  - an accordion animates its height and ends hidden;
  - the gear panel opens and closes.
- **New `settings.spec.ts`:**
  - the gear opens the panel, and Esc and an outside click close it;
  - Light and Dark set `data-scheme` and persist across a reload;
  - System follows `emulateMedia`;
  - the chart repaints its axis and series colours on a theme switch;
  - Animations off sets `data-motion=off`;
  - the zone select rewrites the top bar's live time (with a routed live rate), and the default local zone follows the context's `timezoneId`;
  - nothing flashes: `data-scheme` is set before `DOMContentLoaded`.
- **Unit tests.** `settings.test.ts` covers `boot` (parsing, defaults, fallbacks, serialisation) and `formatClock`. `theme.test.ts` covers both palettes against their plots.
- **Existing specs.** Specs that compare against `COLORS` use the palette for the scheme they emulate. `live.spec` pins `timezoneId: 'UTC'` for its time check. a11y runs in both schemes, as now.
