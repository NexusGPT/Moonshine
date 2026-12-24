/* Tests without a build draw what a screen says of a missing part as plain HTML, with the attributes missing.tsx gives it. Only
   the words, the focus and the presses are looked at. */
import type { Said } from "../../public/app/ui/not-connected.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/** @param said null draws nothing */
export function saidHtml(said: Said | null): string {
  if (!said) return "";
  const { act } = said;
  const connect = act?.connect ? ` data-nc-connect="${act.connect}"` : "";
  const button = act
    ? `<button type="button" data-said-act${connect}${act.busy ? " aria-busy" : ""} aria-label="${esc(act.name ?? act.says)}">${esc(act.says)}</button>`
    : "";
  return `<div data-nc><span${said.kind ? ` id="nc-line-${said.kind}"` : ""}>${esc(said.words)}</span>${button}</div>`;
}
