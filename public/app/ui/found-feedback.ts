/* The people search is told whether someone it found fits, when it wants to know (boot.ts app.search.feedback): its next pages look
   for more like the ones who do. Said once, waited for by nobody: a failure changes nothing here. */
import type { App } from "../../../src/screen-types.ts";
import { per } from "./searches/base.ts";
import { AppStore } from "./store.ts";
import { APPSERVICE } from "./words.ts";

/** @param places the people as the screens number them (searches/base.ts per)
    @param fits null takes back what was said */
export function tellFits(K: App, places: number[], fits: boolean | null) {
  const said = places.map(i => String(per(K, i)?.id ?? "").replace(/^pdl-/, "")).filter(Boolean);
  if (!APPSERVICE.searchFeedback || AppStore.off || !said.length) return;
  for (let i = 0; i < said.length; i += 100)
    fetch("/api/v3/people-search/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids: said.slice(i, i + 100), fits })
    }).catch(e => console.info(`[app search] feedback: ${e}`));
}
