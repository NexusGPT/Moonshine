/* Client logos. Each file was fetched from the client's own public site; no other service was called.
   A client with no entry shows a letter tile. In the build the domain comes from CRM, the firm's CRM. */
export let O01LOGOS: { [domain: string]: string };

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  O01LOGOS = {};
}
