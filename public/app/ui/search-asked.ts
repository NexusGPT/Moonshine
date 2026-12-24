/* Where a search is asked now, and what is missing when it can be asked nowhere: the New search screen and the searches of a need say
   the same. A source is named as a search keeps it: "LinkedIn" for the people search, "CRM", or both ("LinkedIn and CRM"). */
import type { SearchRec } from "../../../src/screen-types.ts";
import { nothingConnected, notReady, type Said } from "./not-connected.ts";
import { APPSERVICE } from "./words.ts";

/** The people search, the CRM alone, or nowhere (null). Both sources are the people search's while it is ready; without it, a search
    that names the CRM is asked there. */
export function askedOf(sources: string): "people" | "crm" | null {
  if (sources !== "CRM" && !notReady("people-search")) return "people";
  return /\bCRM\b/.test(sources) && !notReady("crm") ? "crm" : null;
}
/** Whether a source can be searched now. */
export const sourceReady = (source: string) => !notReady(source === "CRM" ? "crm" : "people-search");
/** The sources a search runs in now, by name. */
export const sourceWords = (sources: string[]) =>
  sources
    .filter(sourceReady)
    .map(s => (s === "CRM" ? s : APPSERVICE.search))
    .join(" and ") || "no source";
/** What a search is missing: the people search, or the CRM for a search of the CRM alone. Null when nothing is. */
export const missing = (sources: string) =>
  nothingConnected(sources === "CRM" && !notReady("people-search") ? "crm" : "people-search");
/** Beside the fields found in a text the AI did not read: they were found by this page, never invented. */
export const unread = (): Said =>
  nothingConnected("ai-steps") ?? { icon: "info", words: "Read on this computer: the AI did not answer" };

/** Nothing that this search names can be asked now: it does not run, whatever is pressed. One made for both is asked of the CRM since
    it was read (searches/model.ts), so any other than "CRM" means the people search here. */
export const closed = (S: Pick<SearchRec, "src">) =>
  S.src !== "Moonshine" && askedOf(S.src === "CRM" ? "CRM" : "people") === null;
/** For the button that waits: disabled, and described by the line that says what is missing. */
export function blocked(S: Pick<SearchRec, "src">) {
  if (!closed(S)) return {};
  const said = missing(S.src);
  return { isDisabled: true, "aria-describedby": said ? `nc-line-${said.kind}` : undefined };
}
