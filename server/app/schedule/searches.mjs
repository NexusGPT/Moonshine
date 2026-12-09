/* The searches job: every search of x.searches whose schedule (set by a person: the item's f) has a time after its
   last scheduled run and at or before now starts its run on the people-search connector of the settings.

   A run is one search() of the connector with the values of the search (sections of "Select manually" and the
   keywords) and writes on the item: ranAt (the time of the schedule it ran for: the next tick finds nothing due
   until the schedule's next time), last, found, fresh (the people not found by the run before), ids, state.
   Left as they are: a search with no schedule of a person, a paused one, one of the CRM alone (the CRM copy
   holds its people), one with nothing to search. A search that fails is left as it was and named in the note. */

import { SECTIONS } from "../../connectors/contracts/people-search.mjs";
import { searchDue } from "./when.mjs";
import { readDoc, updateDoc } from "./docs.mjs";

export const KEY = "x.searches";
const KEYWORD_FIELDS = ["titles", "skills", "key", "comp", "pastco"];
const CRITERIA_WORDS = ["titles", "skills", "keywords", "companies"];

const valid = (d) => d instanceof Date && !Number.isNaN(d.getTime());
const words = (v) => (Array.isArray(v) ? v : []).map((x) => (typeof x === "string" ? x : x && typeof x === "object" ? x.label ?? x.value ?? x.name : null)).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim());
const pad = (n) => String(n).padStart(2, "0");
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The connector's input of a search: its fields (the screens' groups: inc lists) or its criteria. Null when nothing to search. */
export function searchInput(item) {
  const F = item.fields && typeof item.fields === "object" ? item.fields : {}, C = item.criteria && typeof item.criteria === "object" ? item.criteria : {};
  const sections = {};
  for (const s of SECTIONS) { const v = words(F[s]?.inc); if (v.length) sections[s] = v; }
  const kw = [...KEYWORD_FIELDS.flatMap((k) => words(F[k]?.inc)), ...CRITERIA_WORDS.flatMap((k) => words(C[k]))];
  const keywords = [...new Set(kw)].join(" ");
  if (!keywords && !Object.keys(sections).length) return null;
  return { sections, ...(keywords ? { keywords } : {}) };
}

/** The item's due time, or null. */
export function dueOf(item, now, periodMinutes) {
  if (!item || typeof item !== "object" || !item.f || item.paused) return null;
  if (/^\s*crm\s*$/i.test(String(item.src ?? ""))) return null;
  const ran = new Date(item.ranAt), made = new Date(item.at);
  const since = valid(ran) ? ran : valid(made) ? made : new Date(now.getTime() - (periodMinutes + 1) * 60000);
  return searchDue(item.f, { since, now, anchor: valid(made) ? made : undefined });
}

export async function runSearches({ db, peopleSearch, now, periodMinutes }) {
  const doc = await readDoc(db, KEY);
  const list = doc && Array.isArray(doc.value) ? doc.value : [];
  const results = new Map(), failed = [];
  let none = 0;
  for (const [i, item] of list.entries()) {
    const due = dueOf(item, now, periodMinutes);
    if (!due) continue;
    const input = searchInput(item);
    if (!input) { none++; continue; }
    try {
      const got = await peopleSearch.search(input);
      results.set(i, { name: item.name, due, ids: got.people.map((p) => p.id), found: got.total ?? got.people.length });
    } catch (e) {
      failed.push(`search ${i + 1}: ${String(e?.message ?? e).split("\n")[0]}`);
    }
  }
  if (results.size) {
    await updateDoc(db, KEY, (L) => {
      if (!Array.isArray(L)) return null;
      let changed = false;
      for (const [i, r] of results) {
        const it = L[i];
        if (!it || it.name !== r.name || (valid(new Date(it.ranAt)) && new Date(it.ranAt) >= r.due)) continue; /* moved, renamed, or run by another writer */
        const before = new Set(Array.isArray(it.ids) ? it.ids : []);
        Object.assign(it, { ranAt: r.due.toISOString(), last: stamp(now), found: r.found, fresh: r.ids.filter((x) => !before.has(x)).length, ids: r.ids,
          state: r.found === 0 ? "No result" : it.f.rep === "once" ? "Done" : "Scheduled" });
        changed = true;
      }
      return changed ? L : null;
    });
  }
  const note = `${results.size} search${results.size === 1 ? "" : "es"} run` + (none ? `, ${none} with nothing to search` : "") + (failed.length ? `; failed: ${failed.join("; ")}` : "");
  return { ok: failed.length === 0, note };
}
