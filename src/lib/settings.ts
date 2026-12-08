// The reader's settings (theme, motion, time zone): read from localStorage, applied to <html> as data-scheme and
// data-motion, and announced with a `settings-change` event. The head runs `boot` inline before first paint, so the
// page never flashes the wrong scheme; modules call the same function.

export type Theme = 'system' | 'light' | 'dark';
export interface Settings {
  theme: Theme;
  /** Animations on. Defaults to off when the device asks for reduced motion. */
  motion: boolean;
  /** 'local' (the browser's zone), 'UTC', or any IANA zone Intl accepts. */
  zone: string;
}
export type Scheme = 'light' | 'dark';

export const SETTINGS_KEY = 'ubs.settings';

/**
 * Reads, checks and applies the settings, or applies `given` without reading. Self-contained: the layout serialises
 * it with toString() into an inline head script, so it may use only globals (no imports, no outer names).
 */
export function boot(given?: Settings): Settings {
  let s = given;
  if (!s) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem('ubs.settings');
    } catch {
      raw = null;
    }
    let o: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(raw || 'null');
      o = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      o = null;
    }
    const zoneOk = (z: unknown): z is string => {
      if (typeof z !== 'string') return false;
      if (z === 'local') return true;
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: z });
        return true;
      } catch {
        return false;
      }
    };
    const theme = o && (o.theme === 'light' || o.theme === 'dark' || o.theme === 'system') ? o.theme : 'system';
    const motion = o && typeof o.motion === 'boolean' ? o.motion : !matchMedia('(prefers-reduced-motion: reduce)').matches;
    s = { theme, motion, zone: o && zoneOk(o.zone) ? o.zone : 'local' };
  }
  const light = s.theme === 'light' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  const root = document.documentElement;
  root.dataset.scheme = light ? 'light' : 'dark';
  root.dataset.motion = s.motion ? 'on' : 'off';
  root.style.colorScheme = light ? 'light' : 'dark';
  // The browser's own bar matches the top bar (--bar-bg in each scheme).
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#fbfaf5' : '#0b0e11');
  return s;
}

let current: Settings | null = null;

export const getSettings = (): Settings => (current ??= boot());

/**
 * Whether the reader set Animations themselves. Until they do, motion is not saved and keeps following the device's
 * reduced-motion preference, so changing only the theme or zone never pins it.
 */
let motionChosen: boolean | null = null;
const readMotionChosen = () => {
  try {
    const o: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    return !!o && typeof o === 'object' && typeof (o as Record<string, unknown>).motion === 'boolean';
  } catch {
    return false;
  }
};

const announce = () => dispatchEvent(new CustomEvent<Settings>('settings-change', { detail: current! }));

/** Changes, saves and applies settings, then tells every listener. */
export function setSettings(patch: Partial<Settings>) {
  motionChosen ??= readMotionChosen();
  if ('motion' in patch) motionChosen = true;
  current = boot({ ...getSettings(), ...patch });
  const { theme, zone, motion } = current;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(motionChosen ? { theme, motion, zone } : { theme, zone }));
  } catch {
    // Storage blocked: the change still holds for this page.
  }
  announce();
}

export function onSettings(fn: (s: Settings) => void) {
  addEventListener('settings-change', (e) => fn((e as CustomEvent<Settings>).detail));
}

export const scheme = (): Scheme => (document.documentElement.dataset.scheme === 'light' ? 'light' : 'dark');
export const motionOn = () => document.documentElement.dataset.motion !== 'off';

let following = false;
/**
 * Follow the device live: its light/dark switch while the theme is System, and its reduced-motion preference until
 * the reader sets Animations themselves. Neither saves anything. Safe to call more than once.
 */
export function followSystemScheme() {
  if (following) return;
  following = true;
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (getSettings().theme !== 'system') return;
    current = boot(getSettings());
    announce();
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
    motionChosen ??= readMotionChosen();
    if (motionChosen) return;
    current = boot({ ...getSettings(), motion: !e.matches });
    announce();
  });
}

/** The browser's own zone, e.g. "America/Toronto". */
export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** "Dec 8, 01:50 EST", or with `short` "01:50 EST", in the chosen zone ('local' is the browser's). */
export function formatClock(ms: number, zone: string, short = false): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone === 'local' ? undefined : zone,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  }).formatToParts(ms);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  const hm = `${get('hour')}:${get('minute')} ${get('timeZoneName')}`;
  return short ? hm : `${get('month')} ${get('day')}, ${hm}`;
}

/** formatClock in the reader's current zone. */
export const clock = (ms: number, short = false) => formatClock(ms, getSettings().zone, short);

/**
 * Writes every `<time data-clock>` (its datetime attribute in the reader's zone; `data-clock="short"` for the time
 * alone). Run after setting the datetime, and again on each settings change.
 */
export function renderClocks(root: ParentNode = document) {
  for (const t of root.querySelectorAll<HTMLTimeElement>('time[data-clock]')) {
    const ms = Date.parse(t.dateTime);
    if (Number.isFinite(ms)) t.textContent = clock(ms, t.dataset.clock === 'short');
  }
}
