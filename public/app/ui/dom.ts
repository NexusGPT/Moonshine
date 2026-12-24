/* The page's elements by what they are: the checks a screen makes before it reads .value, .dataset or .hidden. */

/** the nearest ancestor of an event's target that matches, when it is an HTML element */
export const near = (e: Event, sel: string) => {
  const t = e.target instanceof Element ? e.target.closest(sel) : null;
  return t instanceof HTMLElement ? t : null;
};
/** the event's target when it is a text field that matches */
export const field = (e: Event, sel: string) => {
  const t = e.target;
  return (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) && t.matches(sel) ? t : null;
};
/** every HTML element under `root` that matches */
export const qsa = (root: ParentNode, sel: string) =>
  [...root.querySelectorAll(sel)].filter(x => x instanceof HTMLElement);
/** the element that matches under `root`, which the page drew itself: its absence is a bug, as it was when the next line read it */
export const must = <T extends HTMLElement>(root: ParentNode, sel: string, type: new () => T): T => {
  const t = root.querySelector(sel);
  if (!(t instanceof type)) throw new Error(`Missing ${sel}`);
  return t;
};
/** whether the event's target matches */
export const hit = (e: Event, sel: string) => e.target instanceof Element && e.target.matches(sel);
/** the HTML element that matches under `root`, or null when the page does not draw it now */
export const one = (root: ParentNode, sel: string) => {
  const t = root.querySelector(sel);
  return t instanceof HTMLElement ? t : null;
};
/** the same, of one kind (HTMLInputElement, HTMLButtonElement...) */
export const oneOf = <T extends HTMLElement>(root: ParentNode, sel: string, type: new () => T): T | null => {
  const t = root.querySelector(sel);
  return t instanceof type ? t : null;
};
/** Draws the screen again, then gives the box the person types in its focus and its caret back. The drawing puts a new box in its
    place, and without this the next letters would go to the page, whose shortcuts are single letters. */
export function keepBox(draw: () => void): void {
  const box = document.activeElement;
  const name = box?.getAttributeNames().find(n => n.startsWith("data-s-"));
  const typing = box instanceof HTMLInputElement || box instanceof HTMLTextAreaElement ? box : null;
  const { selectionStart = null, selectionEnd = null } = typing ?? {};
  draw();
  if (!name || !typing || typing.isConnected) return;
  const now = document.querySelector(`#view [${name}]`);
  if (!(now instanceof HTMLInputElement || now instanceof HTMLTextAreaElement)) return;
  now.focus({ preventScroll: true });
  if (selectionStart !== null) now.setSelectionRange(selectionStart, selectionEnd);
}
