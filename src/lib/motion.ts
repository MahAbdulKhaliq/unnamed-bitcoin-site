// Small motions shared by the pages. Each one ends on exactly the text or state it would have without motion, and
// with animations off (data-motion=off) it simply sets that state.
import { motionOn } from './settings.ts';

const EASE_OUT = 'cubic-bezier(.16, 1, .3, 1)';
const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));

/**
 * Sets `el`'s text to `text`; with motion on, the digits that changed (matched from the right, as prices grow on the
 * left) slide up into place one after another. The element ends holding the plain text.
 */
export function rollText(el: HTMLElement, text: string) {
  const old = el.textContent ?? '';
  if (!motionOn() || !old || old === text) {
    el.textContent = text;
    return;
  }
  el.textContent = '';
  let k = 0;
  const shift = text.length - old.length;
  for (const [i, ch] of [...text].entries()) {
    if (!/\d/.test(ch) || old[i - shift] === ch) {
      el.append(ch);
      continue;
    }
    const span = document.createElement('span');
    span.textContent = ch;
    span.style.display = 'inline-block';
    el.append(span);
    span.animate([{ transform: 'translateY(55%)', opacity: 0, filter: 'blur(2px)' }, { transform: 'none', opacity: 1, filter: 'none' }], { duration: 360, delay: k++ * 28, easing: EASE_OUT, fill: 'backwards' })
      .finished.then(() => span.isConnected && span.replaceWith(ch), () => {});
  }
}

/** Counts the first number in `text` up from zero (keeping its decimals and the words around it), ending on `text`. */
export function countUp(el: HTMLElement, text: string, duration = 1400, delay = 0) {
  const m = text.match(/\d+(?:\.\d+)?/);
  if (!motionOn() || !m) {
    el.textContent = text;
    return;
  }
  const target = Number(m[0]);
  const decimals = m[0].split('.')[1]?.length ?? 0;
  const [head, tail] = [text.slice(0, m.index), text.slice(m.index! + m[0].length)];
  const start = performance.now() + delay;
  el.textContent = `${head}${(0).toFixed(decimals)}${tail}`;
  const step = (now: number) => {
    const x = Math.max(0, (now - start) / duration);
    if (x >= 1 || !el.isConnected) {
      el.textContent = text;
      return;
    }
    el.textContent = `${head}${(target * easeOutExpo(x)).toFixed(decimals)}${tail}`;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const running = new WeakMap<HTMLElement, Animation>();

/**
 * Shows or hides `body` (its `hidden` attribute). With motion on, the height and the vertical padding ease between
 * closed (all zero) and natural while the content fades and rises a little. A toggle mid-way starts from the values
 * on screen at that moment, so it reverses without a jump.
 */
export function slide(body: HTMLElement, open: boolean) {
  const prev = running.get(body);
  if (!motionOn()) {
    prev?.cancel();
    body.hidden = !open;
    return;
  }
  // Where it is now: read before cancelling, while a running animation still shows its values.
  const now = getComputedStyle(body);
  const from = body.hidden
    ? { height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: '0', transform: 'translateY(-6px)' }
    : { height: `${body.getBoundingClientRect().height}px`, paddingTop: now.paddingTop, paddingBottom: now.paddingBottom, opacity: now.opacity, transform: now.transform === 'none' ? 'none' : now.transform };
  prev?.cancel();
  body.hidden = false;
  body.style.overflow = 'hidden';
  const rest = getComputedStyle(body);
  const shown = { height: `${body.getBoundingClientRect().height}px`, paddingTop: rest.paddingTop, paddingBottom: rest.paddingBottom, opacity: '1', transform: 'none' };
  const closed = { height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: '0', transform: 'translateY(-6px)' };
  const anim = body.animate([from, open ? shown : closed], { duration: open ? 380 : 300, easing: EASE_OUT });
  running.set(body, anim);
  anim.finished.then(
    () => {
      body.style.overflow = '';
      body.hidden = !open;
      running.delete(body);
    },
    () => {},
  );
}
