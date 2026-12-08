// The settings panel's behaviour: placed under the gear, its controls mirror the settings and change them at once.
// A change of scheme, with motion on, is revealed as a circle growing from the gear (a view transition).
import { followSystemScheme, getSettings, localZone, motionOn, onSettings, renderClocks, scheme, setSettings, type Settings, type Theme } from './settings.ts';

export function mountSettings() {
  const gear = document.getElementById('settings-gear') as HTMLButtonElement | null;
  const panel = document.getElementById('site-settings');
  if (!gear || !panel) return;
  const form = panel.querySelector('form')!;
  const zone = form.elements.namedItem('zone') as HTMLSelectElement;
  const motion = form.elements.namedItem('motion') as HTMLInputElement;
  followSystemScheme();

  const show = (s: Settings) => {
    for (const r of form.querySelectorAll<HTMLInputElement>('input[name=theme]')) r.checked = r.value === s.theme;
    motion.checked = s.motion;
    if (![...zone.options].some((o) => o.value === s.zone)) zone.add(new Option(s.zone.replaceAll('_', ' '), s.zone));
    zone.value = s.zone;
  };

  // The zone list: Local (named), UTC, then every zone the browser knows, filled the first time the panel opens.
  let filled = false;
  const fillZones = () => {
    if (filled) return;
    filled = true;
    zone.options[0]!.text = `Local (${localZone()})`;
    const all = (Intl as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
    const group = document.createElement('optgroup');
    group.label = 'All zones';
    for (const z of all) if (z !== 'UTC') group.append(new Option(z.replaceAll('_', ' '), z));
    if (group.children.length) {
      // A saved zone was added on its own before the list existed; the list has it now, in its place.
      for (const o of [...zone.options].slice(2)) if (o.parentElement === zone) o.remove();
      zone.append(group);
    }
    show(getSettings());
  };

  const place = () => {
    const r = gear.getBoundingClientRect();
    panel.style.top = `${Math.round(r.bottom + 6)}px`;
    // Right-aligned to the gear, but never past either edge of the window. The panel is not laid out yet when this runs
    // (beforetoggle), so its width comes from the same rule as its CSS: min(320px, 100vw - 16px).
    const cw = document.documentElement.clientWidth;
    const width = Math.min(320, cw - 16);
    const right = Math.min(Math.max(8, Math.round(cw - r.right)), Math.max(8, cw - 8 - width));
    panel.style.right = `${right}px`;
    // The reveal grows from the gear, wherever it sits along the panel's top edge.
    panel.style.setProperty('--gear-x', `${Math.round(r.left + r.width / 2 - (cw - right - width))}px`);
  };
  panel.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState !== 'open') return;
    fillZones();
    show(getSettings());
    place();
  });
  panel.addEventListener('toggle', (e) => {
    const open = (e as ToggleEvent).newState === 'open';
    gear.setAttribute('aria-expanded', String(open));
    // A dialog takes focus: the chosen theme, so arrow keys change it at once. Esc hands focus back to the gear.
    if (open) form.querySelector<HTMLInputElement>('input[name=theme]:checked')?.focus();
  });
  addEventListener('resize', () => panel.matches(':popover-open') && place());

  const changeTheme = (theme: Theme) => {
    const before = scheme();
    const apply = () => setSettings({ theme });
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    // Only a change of the scheme on screen gets the reveal; System to Dark on a dark device just saves.
    const after = theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : theme;
    if (after === before || !motionOn() || !doc.startViewTransition) return apply();
    const r = gear.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    doc.startViewTransition(apply).ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(.16, 1, .3, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    }, () => {});
  };

  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    if (t.name === 'theme') changeTheme(t.value as Theme);
    else if (t.name === 'motion') setSettings({ motion: (t as HTMLInputElement).checked });
    else if (t.name === 'zone') setSettings({ zone: t.value });
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  onSettings((s) => {
    show(s);
    renderClocks();
  });
  show(getSettings());
}
