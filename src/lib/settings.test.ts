import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { boot, formatClock } from './settings.ts';

/** A browser-ish world: stored JSON, the device's scheme and motion preference, and an <html> to write to. */
function world(stored: string | null, opts: { light?: boolean; reduce?: boolean; storageThrows?: boolean } = {}) {
  const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
  vi.stubGlobal('document', { documentElement: root, querySelector: () => null });
  vi.stubGlobal('localStorage', {
    getItem: () => {
      if (opts.storageThrows) throw new Error('blocked');
      return stored;
    },
  });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('light') ? !!opts.light : q.includes('reduce') ? !!opts.reduce : false }));
  return root;
}

describe('boot', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  test('defaults: System theme, motion on, local zone; the scheme follows the device', () => {
    const root = world(null, { light: true });
    expect(boot()).toEqual({ theme: 'system', motion: true, zone: 'local' });
    expect(root.dataset).toEqual({ scheme: 'light', motion: 'on' });
    expect(root.style.colorScheme).toBe('light');
    world(null, { light: false });
    boot();
    expect((document.documentElement as unknown as typeof root).dataset.scheme).toBe('dark');
  });

  test('motion defaults to off when the device asks for reduced motion, unless the reader turned it on', () => {
    world(null, { reduce: true });
    expect(boot().motion).toBe(false);
    world(JSON.stringify({ motion: true }), { reduce: true });
    expect(boot().motion).toBe(true);
  });

  test('a stored choice wins over the device', () => {
    const root = world(JSON.stringify({ theme: 'dark', motion: false, zone: 'Asia/Tokyo' }), { light: true });
    expect(boot()).toEqual({ theme: 'dark', motion: false, zone: 'Asia/Tokyo' });
    expect(root.dataset).toEqual({ scheme: 'dark', motion: 'off' });
  });

  test('bad JSON, bad values, an unknown zone and blocked storage all fall back to the defaults', () => {
    for (const raw of ['{', '"x"', '[1]', JSON.stringify({ theme: 'blue', motion: 'yes', zone: 'Mars/Base' })]) {
      world(raw);
      expect(boot(), raw).toEqual({ theme: 'system', motion: true, zone: 'local' });
    }
    world('{"theme":"light"}', { storageThrows: true });
    expect(boot().theme).toBe('system');
  });

  test('given settings are applied without reading storage', () => {
    const root = world('{', { light: false });
    expect(boot({ theme: 'light', motion: true, zone: 'UTC' })).toEqual({ theme: 'light', motion: true, zone: 'UTC' });
    expect(root.dataset.scheme).toBe('light');
  });

  test('it serialises into a script that runs on its own', () => {
    const root = world(JSON.stringify({ theme: 'light' }));
    new Function(`(${boot.toString()})()`)();
    expect(root.dataset.scheme).toBe('light');
  });
});

describe('formatClock', () => {
  const at = Date.parse('2026-12-08T06:39:00Z');
  test('UTC', () => {
    expect(formatClock(at, 'UTC')).toBe('Dec 8, 06:39 UTC');
    expect(formatClock(at, 'UTC', true)).toBe('06:39 UTC');
  });
  test('a named zone, across midnight', () => {
    expect(formatClock(at, 'America/Toronto')).toBe('Dec 8, 01:39 EST');
    expect(formatClock(Date.parse('2026-12-08T02:05:00Z'), 'America/Toronto')).toBe('Dec 7, 21:05 EST');
    expect(formatClock(at, 'Asia/Tokyo', true)).toBe('15:39 GMT+9');
  });
  test('midnight is 00, not 24', () => {
    expect(formatClock(Date.parse('2026-12-08T00:05:00Z'), 'UTC', true)).toBe('00:05 UTC');
  });
  test("local is the runtime's zone", () => {
    expect(formatClock(at, 'local')).toBe(formatClock(at, Intl.DateTimeFormat().resolvedOptions().timeZone));
  });
});
