/* Whether a page may be read again now: what a person typed and nobody saved would be lost. */

const TEXT_BOXES = `textarea, [contenteditable="true"], ${["checkbox", "radio", "range", "color", "file", "button", "submit", "reset", "hidden"].reduce((s, t) => `${s}:not([type="${t}"])`, "input")}`;
/** Whether some box of the page holds text a person typed. */
export function typing(root: ParentNode = document): boolean {
  return [...root.querySelectorAll(TEXT_BOXES)].some(b => {
    const text = "value" in b ? b.value : b.textContent;
    return typeof text === "string" && text.trim() !== "";
  });
}

/** Reads the page again, unless a window is open or some box holds text. */
export function readPageAgain(): boolean {
  if (typing() || document.querySelector("[data-ck-veil]")) return false;
  location.reload();
  return true;
}
