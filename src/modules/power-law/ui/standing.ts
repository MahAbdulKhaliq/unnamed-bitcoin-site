// "Where Bitcoin stands": the headline, the detail line and the two tables, rebuilt from a Standing each time it changes.
import { formatDate, formatPrice } from '../../../lib/chart/format.ts';
import { tOf, type UtcDate } from '../../../lib/time.ts';
import type { Share, Standing } from '../model/standing.ts';

/** One decimal, but never "100.0%" unless every day counts: 5,983 of 5,985 reads 99.9%, which is still true. */
export const pct = ({ n, count }: Share) => (n ? `${count < n ? Math.min((count / n) * 100, 99.9).toFixed(1) : '100.0'}%` : 'n/a');
const place = (x: number) => `${Math.round(x * 100)}%`;
/** Two places in one sentence, with as many decimals as it takes (from one, up to four) for them to read differently. */
export const placePair = (a: number, b: number): [string, string] => {
  let d = 1;
  while (d < 4 && (a * 100).toFixed(d) === (b * 100).toFixed(d)) d++;
  return [`${(a * 100).toFixed(d)}%`, `${(b * 100).toFixed(d)}%`];
};
const place1 = (x: number) => `${(x * 100).toFixed(1)}%`;

/** Where a band position sits, in words. */
function placeWords(x: number): string {
  if (x < 0) return `below the bottom line, at ${place(x)} of the band`;
  if (x > 1) return `above the top line, at ${place(x)} of the band`;
  return `${place(x)} of the way from the bottom line to the top line`;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, attrs: Record<string, string> = {}) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

function table(name: string, head: [string, boolean][], rows: { cells: string[]; attrs?: Record<string, string> }[]) {
  const t = el('table', undefined, { 'data-table': name });
  const hr = el('tr');
  for (const [h, num] of head) hr.append(el('th', h, num ? { class: 'num' } : {}));
  const body = el('tbody');
  for (const r of rows) {
    const tr = el('tr', undefined, r.attrs);
    r.cells.forEach((c, i) => tr.append(el('td', c, head[i]![1] ? { class: 'num' } : {})));
    body.append(tr);
  }
  t.append(el('thead'), body);
  t.firstElementChild!.append(hr);
  const wrap = el('div', undefined, { class: 'table-wrap' });
  wrap.append(t);
  return wrap;
}

/** The time of a live price, for the detail line ("live price at Dec 7, 06:39 UTC"). */
export type LiveLabel = (ms: number) => string;

/**
 * Where the tables and the gauge go when the page gives them sections of their own: the era table into `eras`, the
 * cycle table into `extremes` with its title written into `extremesTitle` and the link `extremesLink`, and today's place onto `gauge`
 * (as `--pos`, clamped to the band, with the exact place in its label). Without them, the tables follow the detail line.
 */
export interface StandingParts {
  eras: HTMLElement;
  extremes: HTMLElement;
  extremesTitle: HTMLElement;
  /** The readout's link to the cycle table, named as the table is. */
  extremesLink: HTMLElement;
  gauge: HTMLElement;
}

/** Today's place on the gauge: 0 at the bottom line, 1 at the top line, clamped so the tick stays on the bar. */
export const gaugePos = (position: number) => Math.min(1, Math.max(0, position));

/**
 * Fills the section. `headline` is the live region: it is touched only when its text changes, so a screen reader
 * hears a new figure, not every minute's refresh.
 */
export function renderStanding(headline: HTMLElement, root: HTMLElement, s: Standing | null, live: { at: number; label: LiveLabel } | null, parts?: StandingParts) {
  const say = (side: string, nodes: (Node | string)[]) => {
    const next = el('p');
    next.append(...nodes);
    if (headline.dataset.standingHeadline === side && headline.textContent === next.textContent) return;
    headline.dataset.standingHeadline = side;
    headline.replaceChildren(...next.childNodes);
  };
  if (!s) {
    say('none', ['No ranking with these settings: the top and bottom lines must sit either side of a positive fair price, at prices a computer can hold.']);
    root.replaceChildren();
    if (parts) {
      parts.eras.replaceChildren();
      parts.extremes.replaceChildren();
      parts.extremesTitle.textContent = parts.extremesLink.textContent = 'Cycle extremes on these lines';
      parts.gauge.hidden = true;
    }
    return;
  }
  const below = s.now.side === 'below';
  const verb = below ? 'worse' : 'better';
  const Verb = below ? 'Worse' : 'Better';

  // The headline ranks against the last few halving eras; every day since the data begins follows under the gauge.
  const halving = s.recent.from.slice(0, 4);
  say(s.now.side, [`Based on this fit, Bitcoin is currently ${verb} than `, el('strong', pct(s.recent), { 'data-share': '' }), ` of days since the ${halving} halving.`]);
  const allDays = el('p', `Against every day since ${formatDate(tOf(s.all.from))}: ${verb} than ${pct(s.all)}.`, { class: 'note', 'data-standing-all': '' });

  const what = s.now.source === 'live' && live ? `live price at ${live.label(live.at)}` : `the ${formatDate(s.now.t)} close`;
  const detail = el(
    'p',
    `At ${formatPrice(s.now.price)} (${what}), it sits ${placeWords(s.now.position)}, ${below ? 'below' : 'above'} the fair price. ` +
      `${s.now.count.toLocaleString('en-US')} of ${s.now.n.toLocaleString('en-US')} days since ${formatDate(tOf(s.now.from))} sat ${below ? 'higher' : 'lower'} in the band.`,
    { class: 'note', 'data-standing-detail': '' },
  );

  const r = s.record;
  const date = (d: UtcDate) => formatDate(tOf(d));
  // "Dec 4, Dec 5 and Dec 6, 2026": the year once when the days share it.
  const oneYear = r && new Set(r.apart.map((d) => d.slice(0, 4))).size === 1;
  const days = r?.apart.map((d, i, all) => (oneYear && i < all.length - 1 ? date(d).replace(/, \d{4}$/, '') : date(d))) ?? [];
  const apart = r && (days.length > 3 ? `${days.length} later days` : days.length === 3 ? `${days[0]}, ${days[1]} and ${days[2]}` : days.join(' and '));
  // "Today's 7.7% is the lowest place in the band since Mar 24, 2017, when it sat at 6.5%. That earlier low spell went down
  // to -9.8%, on Aug 24, 2015." The since day is often a shallow edge of the spell, so its depth is named too.
  const sinceText = () => {
    if (!r) return null;
    if (r.since === null) return `${apart ? `Apart from ${apart}, no` : 'No'} day since ${formatDate(tOf(s.now.from))} sat ${below ? 'lower' : 'higher'} in the band.`;
    const [today, then] = placePair(s.now.position, r.since.position);
    const head = `${apart ? `Apart from ${apart}, today's` : "Today's"} ${today} is the ${below ? 'lowest' : 'highest'} place in the band since ${date(r.since.date)}, when it sat at ${then}.`;
    return r.deepest ? `${head} That earlier ${below ? 'low' : 'high'} spell went ${below ? 'down' : 'up'} to ${place1(r.deepest.position)}, on ${date(r.deepest.date)}.` : head;
  };
  const text = sinceText();
  const since = text && el('p', text, { 'data-standing-since': '' });

  const eras = table(
    'standing-eras',
    [['Era', false], ['From', false], ['To', false], ['Days', true], [`Today is ${verb} than`, true]],
    [...s.eras, s.all].map((e) => ({ cells: [e.label, e.from, e.to, e.n.toLocaleString('en-US'), pct(e)], attrs: { 'data-era': e.label, ...(e === s.all ? { class: 'total' } : {}) } })),
  );

  const kind = below ? 'bottom' : 'top';
  const extremes = table(
    'standing-extremes',
    [[below ? 'Bottom' : 'Top', false], ['Close', true], ['Place in band', true], [`${Verb} than, of days to now`, true], [`${Verb} than, of days up to then`, true]],
    s.extremes.map((e) => ({
      cells: [e.status === 'provisional' ? `${e.date} (provisional)` : e.date, formatPrice(e.price), place(e.position), pct(e.toNow), pct(e.toThen)],
      attrs: { 'data-date': e.date },
    })),
  );

  const extremesTitle = `Cycle ${kind}s on these lines`;
  if (!parts) {
    root.replaceChildren(allDays, ...(since ? [since] : []), detail, el('h3', 'By halving era'), eras, el('h3', extremesTitle, { 'data-standing-extremes': kind }), extremes);
    return;
  }
  root.replaceChildren(allDays, ...(since ? [since] : []), detail);
  parts.eras.replaceChildren(eras);
  parts.extremes.replaceChildren(extremes);
  parts.extremesTitle.textContent = parts.extremesLink.textContent = extremesTitle;
  parts.extremesTitle.dataset.standingExtremes = kind;
  parts.gauge.hidden = false;
  parts.gauge.style.setProperty('--pos', String(gaugePos(s.now.position)));
  parts.gauge.setAttribute('aria-label', `Today sits at ${place1(s.now.position)} of the band, from the bottom line (0%) to the top line (100%)`);
  parts.gauge.dataset.position = String(s.now.position);
}
