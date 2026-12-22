/* The page's elements by what they are: the checks a screen makes before it reads .value, .dataset or .hidden. */

/** the nearest ancestor of an event's target that matches, when it is an HTML element */
export const near = (/** @type {Event} */ e, /** @type {string} */ sel) => {
  const t = e.target instanceof Element ? e.target.closest(sel) : null;
  return t instanceof HTMLElement ? t : null;
};
/** the event's target when it is a text field that matches */
export const field = (/** @type {Event} */ e, /** @type {string} */ sel) => {
  const t = e.target;
  return (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) && t.matches(sel) ? t : null;
};
/** every HTML element under `root` that matches */
export const qsa = (/** @type {ParentNode} */ root, /** @type {string} */ sel) =>
  [...root.querySelectorAll(sel)].filter(x => x instanceof HTMLElement);
/** the element that matches under `root`, which the page drew itself: its absence is a bug, as it was when the next line read it */
/**
 * @template {HTMLElement} T
 * @param {ParentNode} root
 * @param {string} sel
 * @param {new () => T} type
 * @returns {T}
 */
export const must = (root, sel, type) => {
  const t = root.querySelector(sel);
  if (!(t instanceof type)) throw new Error(`Missing ${sel}`);
  return t;
};
/** whether the event's target matches */
export const hit = (/** @type {Event} */ e, /** @type {string} */ sel) =>
  e.target instanceof Element && e.target.matches(sel);
/** the HTML element that matches under `root`, or null when the page does not draw it now */
export const one = (/** @type {ParentNode} */ root, /** @type {string} */ sel) => {
  const t = root.querySelector(sel);
  return t instanceof HTMLElement ? t : null;
};
/**
 * the same, of one kind (HTMLInputElement, HTMLButtonElement...)
 * @template {HTMLElement} T
 * @param {ParentNode} root @param {string} sel @param {new () => T} type
 * @returns {T | null}
 */
export const oneOf = (root, sel, type) => {
  const t = root.querySelector(sel);
  return t instanceof type ? t : null;
};
