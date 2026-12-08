// Collapsible panels: a button inside each panel's heading (so the heading keeps its role) shows or hides the body
// its aria-controls names. A link to a panel, or a hash on load, opens it first.

import { slide } from './motion.ts';

const bodyOf = (button: HTMLButtonElement) => document.getElementById(button.getAttribute('aria-controls')!)!;

function setOpen(button: HTMLButtonElement, open: boolean) {
  button.setAttribute('aria-expanded', String(open));
  slide(bodyOf(button), open);
  button.closest('.panel')?.classList.toggle('closed', !open);
}

/** Opens the panel with this id, if it is a collapsible one that is closed. */
export function openPanel(id: string) {
  const button = document.getElementById(id)?.querySelector<HTMLButtonElement>('button.acc');
  if (button && button.getAttribute('aria-expanded') === 'false') setOpen(button, true);
}

export function mountAccordions(root: ParentNode = document) {
  for (const button of root.querySelectorAll<HTMLButtonElement>('button.acc')) {
    button.addEventListener('click', () => setOpen(button, button.getAttribute('aria-expanded') !== 'true'));
  }
  const fromHash = () => location.hash && openPanel(decodeURIComponent(location.hash.slice(1)));
  addEventListener('hashchange', fromHash);
  fromHash();
  // A link to the panel already in the address fires no hashchange, so links open their panel on click too.
  for (const a of root.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', () => openPanel(a.hash.slice(1)));
}
