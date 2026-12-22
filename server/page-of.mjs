/* Tests of a page in jsdom: its elements, checked to be there, and a fetch that keeps what it was asked. */
import assert from "node:assert/strict";

/** The HTML element that matches; the test fails when the page did not draw it. @param {Document | Element} root @param {string} sel */
export function el(root, sel) {
  const x = root.querySelector(sel),
    view = (root.ownerDocument ?? x?.ownerDocument)?.defaultView;
  assert.ok(view && x instanceof view.HTMLElement, `the page draws ${sel}`);
  return x;
}
/** The input that matches, the same way. @param {Document | Element} root @param {string} sel */
export function input(root, sel) {
  const x = el(root, sel);
  assert.ok(
    x.ownerDocument.defaultView && x instanceof x.ownerDocument.defaultView.HTMLInputElement,
    `${sel} is an input`
  );
  return x;
}
/** A fetch for a page: every call kept in `calls` as { url, method, body } (a JSON body parsed), each answered with what `answer` gives.
    @param {{ url: string, method: string | undefined, body: ReturnType<typeof JSON.parse> }[]} calls
    @param {() => unknown} answer @returns {typeof fetch} */
export const fetchInto = (calls, answer) => async (url, init) => {
  calls.push({
    url: String(url),
    method: init?.method,
    body: init?.body == null ? undefined : JSON.parse(String(init.body))
  });
  return Response.json(answer());
};
