/* The first run of the search of the need just made. It starts at once when that was asked, and one the page was left before it answered is
   read again; its people join the need a page at a time, as they are read. In the sample nothing is asked. */
import type { App, Need, Needs, Person, Search, ServicePerson } from "../../../../src/screen-types.ts";
import type { RunAnswer } from "../../../../src/screen-types-answers.ts";
import { APP } from "../../_kit/app.ts";
import { O01X } from "../data.ts";
import { notReady } from "../not-connected.ts";
import { O01NEEDADD } from "../screen-searches.ts";
import { AppStore } from "../store.ts";
import { APPSERVICE } from "../words.ts";
import { bodyOf } from "./counts.ts";
import { fieldsOf } from "./search.ts";
import { S, again, asked, keepMade, real, shown } from "./state.ts";

/** a run is being read by this page: a redraw meanwhile reads it no second time */
let back = false;
const SILENT = "The people search did not answer";
export const made = (X: Needs): Search | undefined => (S.madeAt == null ? undefined : X.searches[S.madeAt]);

async function ask(route: string, body?: object): Promise<RunAnswer & { runId: string }> {
  const r = await fetch(`/api/v3/people-search/run${route}`, {
      credentials: "same-origin",
      ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {})
    }),
    a = await r.json().catch(() => null);
  if (!r.ok || !a?.runId) throw new Error(a?.error?.message || SILENT);
  return a;
}
const errorOf = (e: unknown) => (e instanceof Error && e.message ? e.message : SILENT);
const said = (e: RunAnswer["error"]) => (e ? (typeof e === "string" ? e : e.message || SILENT) : null);

/** what a run answered, kept with its search: the Searches screen goes on from it */
function note(X: Needs, s: Search, a: RunAnswer & { runId: string }) {
  const people = (a.people ?? []).filter(Boolean);
  Object.assign(s, {
    runId: a.runId,
    run: { id: a.runId },
    state: a.status !== "done" ? "Running" : s.f && s.f.rep !== "once" ? "Scheduled" : "Done",
    found: a.progress?.taken ?? people.length,
    last: new Date().toISOString()
  });
  X.save("searches");
  return people;
}
/** the answers of a run, page by page: a request reads one. A run that waits, or that another request reads, goes on at the server */
export async function* pages(a: Awaited<ReturnType<typeof ask>>) {
  yield a;
  while (a.status === "running" && !a.waiting) {
    const next = await ask("", { runId: a.runId });
    if (next.at === a.at) return;
    a = next;
    yield a;
  }
}
/** the people of one answer join the need */
async function join(K: App, X: Needs, n: Need, s: Search, at: number, people: ServicePerson[]) {
  const all = (await Promise.all(people.map(p => person(K, X, p, s.name)))).filter(p => p !== null);
  if (all.length) O01NEEDADD(n, all, { search: s.name, s: 0, sx: at, run: s.runId });
  await AppStore.flush();
  if (shown() || (all.length && document.body.dataset.cur === "o01-need")) APP.redraw();
}
/** every page is with the need: the search is marked, so its people join once */
function joined(X: Needs, s: Search) {
  s.runIn = true;
  X.save("searches");
}
export async function firstRun(K: App, n: Need) {
  const X = O01X,
    at = S.madeAt,
    s = made(X);
  if (!real() || at == null || !s || S.first !== "now" || !S.src.has("LinkedIn") || notReady("people-search")) return;
  const same = asked(),
    { criteria } = bodyOf(S.srch ? fieldsOf(S.srch) : {}, at, S.place || "");
  S.frun = { busy: true, source: "", found: 0, err: null };
  Object.assign(s, {
    runKey: `nn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    runCrit: criteria
  });
  X.save("searches");
  let done = S.frun;
  back = true;
  try {
    for await (const a of pages(await ask("", { criteria, key: s.runKey }))) {
      const people = note(X, s, a);
      done = { busy: false, source: a.source || "", found: s.found, err: said(a.error) };
      if (same()) S.frun = done;
      await join(K, X, n, s, at, people);
    }
    joined(X, s);
  } catch (e) {
    if (done.busy) done = { busy: false, source: "", found: 0, err: errorOf(e) };
  }
  back = false;
  /* another need may have been started meanwhile: the people joined this one all the same */
  if (!same()) return;
  S.frun = done;
  keepMade();
  again();
}
/** a page left before the first run answered reads that run: by its id, else by the key it was started with, which starts no second one */
export async function readRun(K: App) {
  const X = O01X,
    at = S.madeAt,
    s = made(X);
  if (!real() || at == null || !s || !(s.runId || s.runKey) || s.runIn || back || S.frun?.busy) return;
  const n = X.needs.find(x => x?.i === s.need);
  if (!n) return;
  back = true;
  const same = asked();
  try {
    const first = s.runId
      ? await ask(`/${encodeURIComponent(s.runId)}`)
      : await ask("", { criteria: s.runCrit, key: s.runKey });
    for await (const a of pages(first)) {
      const people = note(X, s, a);
      if (same()) S.frun = { busy: false, source: a.source || "", found: s.found, err: said(a.error) };
      await join(K, X, n, s, at, people);
    }
    joined(X, s);
  } catch {
    /* the need's own page shows its search, with "Run now" */
  }
  back = false;
}

/** a person the page holds already is that person; anyone else is kept as a found record */
async function person(K: App, X: Needs, p: ServicePerson, search: string): Promise<Person | null> {
  if (p?.id == null) return null;
  const id = String(p.id),
    had = K.P.find(q => String(q.id) === id || (p.source === "sample" && q.roster === id));
  if (had) return had;
  const name = p.name || "";
  return X.keepFound(
    {
      id,
      pdl: true,
      name,
      short: name,
      initials: name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0].toUpperCase())
        .join(""),
      headline: p.headline || "",
      location: p.location || "",
      current: [p.title, p.company].filter(Boolean).join(" at "),
      skills: p.skills ?? [],
      languages: (p.languages ?? []).map(l => ({ name: l })),
      positions: (p.experience ?? []).map(e => ({
        title: e.title || "",
        company: e.company || "",
        from: e.from || null,
        to: e.to || null
      })),
      education: p.education ?? []
    },
    { search }
  ).catch(() => null);
}

/** "the sample people search", "the people search": what the run went to, in the words of the screens */
export function ranOn(source: string) {
  const name = APPSERVICE.searchName,
    own = source && !/\s/.test(source) && source === source.toLowerCase() && !name.toLowerCase().includes(source);
  return `the ${own ? `${source} ` : ""}${name}`;
}
