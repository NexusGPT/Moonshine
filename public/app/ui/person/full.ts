/* "Get full info": the whole profile of a person from the people search, read once for a price that shows before the click and then kept
   for everyone. Offered when the profile address comes from the CRM or the search, never when it was read from a file.
   Never shown: a picture, a birth date, an age, a gender. */
import { APP } from "../../_kit/app.ts";
import type { App, Person } from "../../../../src/screen-types.ts";
import { webLink } from "../dom.ts";
import { O01SRP } from "../screen-searches-prof.ts";
import { APPSERVICE, plural } from "../words.ts";
import { changed } from "./live.ts";
import { copyOf } from "./record.ts";
import { txt } from "./text.ts";
import type { FxPanelPerson, FxState, FxWho } from "./types.ts";

const read = new Map<string, FxState>();
export const stateOf = (w: FxWho): FxState => read.get(w.key) ?? { k: "" };
export function whoOf(K: App, p: Person | FxPanelPerson): FxWho {
  const id = p.bo?.id,
    copy = copyOf(id),
    address = txt(copy?.linkedin || p.linkedin);
  return {
    key: id ? String(id) : p.id ? String(p.id) : `place:${K.idx(p)}`,
    li: webLink(address) ? address : null,
    lf: (copy?.linkedinFrom === undefined ? p.linkedinFrom : copy.linkedinFrom) || null,
    vendorId: p.id != null && p.vendor === "renidly" ? O01SRP.rnId(p) : null
  };
}
export const usable = (w: FxWho) => !!w.li && w.lf !== "file";
/** the price list the search read, else 1 credit for a record */
export function price() {
  const n = Number(O01SRP?.RN?.cost?.record);
  return plural(n > 0 ? n : 1, "credit");
}
export async function get(w: FxWho) {
  if (!usable(w) || ["ask", "ok"].includes(stateOf(w).k)) return;
  read.set(w.key, { k: "ask" });
  changed();
  const r = await fetch("/api/v3/person/full", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ personId: w.key, linkedin: w.li, linkedinFrom: w.lf, vendorId: w.vendorId })
    }).catch(() => null),
    j = await r?.json().catch(() => null);
  if (r?.ok && j?.person) {
    read.set(w.key, { k: "ok", person: j.person, readAt: j.readAt });
    APP.toast(
      j.credits
        ? `Full info read from ${APPSERVICE.search} · ${plural(j.credits, "credit")}`
        : "Full info was already stored · no credit used"
    );
  } else {
    const why = r
      ? `The server answered ${r.status}. Nothing was read.`
      : "The server could not be reached. Nothing was read and no credit was used.";
    read.set(w.key, { k: "fail", msg: txt(j?.error?.message) || why });
  }
  changed();
}
