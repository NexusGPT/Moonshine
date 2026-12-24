/* After the sentence is read, its criteria show inside the same box as rows, with the count of people
   and "Run the search"; no other page opens before the run. The reading (screen.ts) asks POST ai/write-search first, read-search only when it
   answers available: false. This file draws the box's read state and applies the edits of its rows. O01SREAD. */
import type { AiRead, App, KeywordOffer, Needs, SearchCrit, SearchFieldState } from "../../../src/screen-types.ts";
/** The writer's box state (screen.ts): what the sentence was read as. */
export type Writer = {
  fields: { [fieldId: string]: SearchFieldState };
  kg: string[][] | null;
  kgl?: (string | null)[];
  kgf?: boolean[];
  kgo?: KeywordOffer[];
  ui: { clAdd?: string | number | null; kwAdd?: number | null; kwAll?: Set<number>; offAll?: boolean };
  count?: { sig?: string; total?: number; rn?: boolean; wait?: boolean; line?: string } | null;
  max?: number;
  maxOver?: boolean;
  _mxShown?: number | null;
  unreach?: boolean;
  aiRead?: (AiRead & { tooLong?: { n: number; max: number }; via?: string }) | null;
  ask?: boolean;
  text?: string;
  label?: string;
};
import { APPBRAND, APPSERVICE } from "./words.ts";
import { O01WW } from "./writer-wait.ts";
import { O01SRL } from "./screen-searches-crit.ts";
import { O01PSVEND } from "./screen-searches.ts";
import type { RowKit } from "./connector-row.ts";
import { nothingConnected, partState } from "./not-connected.ts";

const closed = (kind: string) => (partState(kind)?.state ?? "ready") !== "ready";
/** Where a search is asked now, from the sources it names ("LinkedIn and CRM", "CRM"): the people search, the CRM alone, or nowhere
    (null). Both sources are the people search's while it is ready, as ever; without it, a search that names the CRM runs there. */
export function askedOf(sources: string): "people" | "crm" | null {
  if (sources !== "CRM" && !closed("people-search")) return "people";
  return /\bCRM\b/.test(sources) && !closed("crm") ? "crm" : null;
}
/** The sources that can be searched now, of the ones named "LinkedIn" (the people search) and "CRM". */
export const sourceReady = (source: string) => !closed(source === "CRM" ? "crm" : "people-search");
/** The sources a search runs in now, by name. */
export const sourceWords = (sources: string[]) =>
  sources
    .filter(sourceReady)
    .map(s => (s === "CRM" ? s : APPSERVICE.search))
    .join(" and ") || "no source";
/** What a search is missing, in one line with "Connect": the people search, or the CRM for a search of the CRM alone. "" when nothing is. */
export const missingLine = (K: RowKit, sources: string) =>
  nothingConnected(K, sources === "CRM" && !closed("people-search") ? "crm" : "people-search", "line");
/**
 * The end of the box: how many match, and the run. A search asked of the CRM alone is not counted and costs nothing; one that can be
 * asked nowhere says what is missing, with "Connect" where the run was.
 * @param paid of the people search: the count with "Take at most", and the question before a large run ("" when none is asked)
 */
export function endOfBox(K: RowKit, sources: string, paid: { count: string; question: string }) {
  const to = askedOf(sources),
    run = `<button class="btn pri o01s-go" data-s-go>${K.ic("play")}Run the search</button>`;
  if (!to) return missingLine(K, sources);
  return to === "people"
    ? paid.count + (paid.question || run)
    : `<span class="o01s-rn"><b>Ready to run</b></span>${run}`;
}
/** Beside the fields found in a text the AI did not read: they were found by this page, never invented. */
export const unreadLine = (K: RowKit) =>
  nothingConnected(K, "ai-steps", "line") ||
  `<span class="o01loc" data-s-ainote>${K.ic("info")}Read on this computer: the AI did not answer</span>`;

/** The most people one run reads. */
export let O01RUNMAX: number;
/** The click key of one press: the server starts one run a key, however often it is sent. */
export const pressKey = () => "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
/** Tells the server to stop a run: it asks the paid search for nothing more. key: the press's click key, while no answer named its run. */
export function tellStop(runId: string | undefined, key?: string) {
  if (runId || key)
    fetch("/api/v3/people-search/run/stop", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(key ? { key } : { runId })
    }).catch(() => {});
}
export let O01SREAD: {
  box: (K: App, X: Needs, R: Writer, src: string[][]) => string;
  wait: (K: App) => string;
  people: (K: App) => string;
  edit: (
    X: Needs,
    R: Writer,
    a: {
      del?: [string, string];
      add?: [string, string[]];
      kwdel?: [number, string];
      kwadd?: [number, string[]];
      offer?: number;
      gdel?: number;
    }
  ) => void;
  critOf: (X: Needs, f: { [fieldId: string]: SearchFieldState }) => SearchCrit[];
};

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function () {
    const str = (v: unknown) => (v == null ? "" : String(v).trim());
    /* the criteria of the box, in the shape the rows read: [{ id, l, ic, inc, exc, range }] and the keyword groups */
    const critOf = (X: Needs, f: { [fieldId: string]: SearchFieldState }) =>
      X.groups
        .filter(g => f[g.id] && ((f[g.id].inc || []).length || (f[g.id].exc || []).length))
        .map(g => ({
          id: g.id,
          l: g.l,
          ic: g.ic,
          inc: [...f[g.id].inc],
          exc: [...(f[g.id].exc || [])],
          range: f[g.id].range || null
        }));
    const psOf = (X: Needs, R: Writer) => ({
      crit: critOf(X, R.fields),
      kg: R.kg,
      kgl: R.kgl,
      kgf: R.kgf,
      kgo: R.kgo
    });
    const n = (v: unknown) => Number(v || 0).toLocaleString("en-US");
    /* renidly-full G4: the highest number of people of one run, the one copy the screens read (screen.ts, screen-searches.ts); it is the server's
     RUN_MAX_LIMIT in server/app/routes/v3/people-run.ts (docs/CONSTANTS.md row 18): change both together */
    O01RUNMAX = 10000;
    /* long-text F3: the length from which the stored text is folded, and the texts unfolded by "Show all" (kept across redraws) */
    const LONG_AT = 280,
      OPEN = new Set();
    document.addEventListener(
      "click",
      e => {
        const b = e.target instanceof Element ? e.target.closest("[data-lt-more]") : null;
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        const w = b.closest(".o01lt-sent"),
          t = w && w.querySelector("[data-s-sent]");
        if (!w || !t) return;
        const op = !w.classList.contains("o01lt-open");
        if (op) OPEN.add(t.textContent);
        else OPEN.delete(t.textContent);
        w.classList.toggle("o01lt-open", op);
        b.textContent = op ? "Show less" : "Show all";
        b.setAttribute("aria-expanded", String(op));
      },
      true
    );
    function box(K: App, X: Needs, R: Writer, src: string[][]) {
      const E = K.esc,
        ps = psOf(X, R),
        c = R.count;
      /* change 3: a run takes at most R.max people (100 by default); the sentence says how many match and how many this run takes */
      const mx = R.max || 100,
        take = c && typeof c.total === "number" && Number.isFinite(c.total) ? Math.min(c.total, mx) : mx,
        rn = !!(c && c.rn),
        cr = Math.ceil(mx / 50); /* renidly-run A2: renidly has no count; a call of up to 50 people costs one credit */
      const bump = R._mxShown != null && R._mxShown !== mx ? " o01s-bump" : "";
      R._mxShown = mx;
      const menu = `<label class="o01s-max" data-tip="${rn ? "The most people this run reads: one credit a call of up to 50 people" : "The most people this run takes: each costs one credit"}">Take at most<input class="o01s-maxin num" data-s-max type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="7" value="${n(mx)}" aria-label="The most people this run takes">people</label>${R.maxOver ? `<span class="o01s-maxover" data-s-maxover role="status">A run takes at most ${n(O01RUNMAX)} people.</span>` : ""}`;
      const sources = src.map(([l]) => l).join(" and ");
      const unk =
        !rn &&
        !!(
          O01PSVEND &&
          O01PSVEND.st &&
          O01PSVEND.st.fail
        ); /* fix-batch S1c: the status call failed: no number of credits */
      const cnt = unk
        ? `<span class="o01s-rn" data-count-state="unknown">${R.unreach ? `<b data-s-unreach role="status">The people search could not be reached</b>` : ""}<small data-s-costwait>The cost shows when the people search answers</small></span>`
        : rn
          ? `<span class="o01s-rn" data-count-state="rn" data-s-rn>Read up to <b class="num${bump}">${n(mx)}</b> people (about ${n(cr)} ${cr === 1 ? "credit" : "credits"} for the search and ${n(mx)} for their full records)</span>`
          : c && Number.isFinite(c.total) && !c.wait
            ? `<span class="o01s-rn" data-count-state="fresh"><b class="num" data-s-count3>${c.total ? `${n(c.total)} ${c.total === 1 ? "person matches" : "people match"}.` : "Nobody matches."}</b><small data-s-take>${!c.total ? "Change a criterion, then run" : c.total > mx ? `This run takes the first ${n(mx)}: ${n(mx)} credits.` : `A run takes all of them: ${n(c.total)} credits.`}</small>${c.line ? `<small data-run-place>${E(c.line)}</small>` : ""}</span>`
            : `<span class="o01s-rn" data-count-state="${c && c.wait ? "stale" : "none"}"><b>${c && c.wait ? "Counting the people" : "Ready to run"}</b><small>${c && c.wait ? "The people search answers in a moment" : "The people are counted when the search runs"}</small></span>`;
      /* long-text F2: write-search's 400 for the length says so in plain words (screen.ts readRun sets aiRead.tooLong) */
      const tl = R.aiRead && R.aiRead.ok === false && R.aiRead.tooLong;
      const via =
        R.aiRead && R.aiRead.via === "write-search"
          ? ""
          : tl
            ? `<p class="o01s-rv o01lt-long" data-s-readvia="long" role="status">This text is too long: ${n(tl.n)} characters, at most ${n(tl.max)}. Shorten it or start a need from the job description.</p>`
            : R.aiRead && R.aiRead.ok === false
              ? `<p class="muted o01s-rv" data-s-readvia="box">The AI reading was not available; the marks of the box were used.</p>`
              : "";
      const question = !R.ask
        ? ""
        : `<span class="o01s-ask" data-s-ask role="alertdialog" aria-label="Confirm the run"><span>${unk ? `Run the search for up to ${n(mx)} people? The cost shows when the people search answers.` : rn ? `Read up to ${n(mx)} people for about ${n(cr + mx)} credits (${n(cr)} for the search and ${n(mx)} for their full records)?` : `Take ${n(take)} people for ${n(take)} credits?`}</span><button class="btn sm" data-s-cancel>Cancel</button><button class="btn pri sm" data-s-gook>${K.ic("play")}Run</button></span>`;
      /* long-text F3: a text over LONG_AT characters is drawn in the page's body size, folded to 4 lines with "Show all" and "Show less" */
      const tx = String(R.text || R.label || ""),
        lg = tx.trim().length > LONG_AT,
        op = lg && OPEN.has(tx);
      return `<div class="o01s-read" data-s-read><div class="o01s-sent${lg ? ` o01lt-sent${op ? " o01lt-open" : ""}` : ""}"><span data-s-sent>${E(tx)}</span>${lg ? `<button type="button" class="o01lt-more" data-lt-more aria-expanded="${op}">${op ? "Show less" : "Show all"}</button>` : ""}<button class="o01s-chg" data-s-edit data-tip="Change the sentence">${K.ic("pencil")}Change</button></div>
      ${O01SRL.rows(K, X, ps, { R: R.ui, bare: true })}${via}
      <div class="o01s-run">${src.map(([l, i]) => `<span class="chip" data-tip="${E(l)}" aria-label="${E(l)}">${K.ic(i)}${E(l)}</span>`).join("")}<span class="sp"></span>${endOfBox(K, sources, { count: cnt + menu, question })}</div></div>`;
    }
    /* the box's own waiting state, up to 40 seconds: the line scene of board 32 (writer-wait W4; writer-wait.ts), the grey bars when the module is absent */
    const wait = (K: App) =>
      O01WW
        ? `<div class="o01s-wait2" data-s-wait>${O01WW.line("box")}</div>`
        : `<div class="o01s-wait" data-s-wait role="status"><span>${K.ic("loader-circle", "o01sl-spin")}${K.esc(APPBRAND.name)} is reading your sentence</span><i></i><i></i><i></i></div>`;
    const people = () =>
      `<section class="card o01s-pph" data-s-people><div class="mh"><h3>People</h3><span class="muted">The results come here, on this screen, when the search runs.</span></div><div class="o01s-sk"><i></i><i></i><i></i><i></i></div></section>`;
    /* one edit of the rows: a value removed or added, a keyword removed or added (a new group when i is past the last) */
    function edit(
      X: Needs,
      R: Writer,
      a: {
        del?: [string, string];
        add?: [string, string[]];
        kwdel?: [number, string];
        kwadd?: [number, string[]];
        offer?: number;
        gdel?: number;
      }
    ) {
      const f = R.fields,
        slot = (id: string) => f[id] || (f[id] = { inc: [], exc: [], range: null }),
        gs = () =>
          (Array.isArray(R.kg) && R.kg.length ? R.kg : f.key && f.key.inc.length ? [f.key.inc.slice()] : []).map(g =>
            g.slice()
          );
      const L = O01SRL,
        apply = (st: import("./screen-searches-crit.ts").KwState) => {
          L.norm(st);
          R.kg = st.kg;
          R.kgl = st.kgl;
          R.kgf = st.kgf;
          R.kgo = st.kgo;
          if (R.kg.length) {
            const k = slot("key");
            k.inc = [...new Set(R.kg.flat())];
            k.groups = R.kg;
            k.labels = R.kgl;
          } else delete f.key;
          if (f.key) {
            if (R.kgo.length) f.key.more = R.kgo;
            else delete f.key.more;
          }
        };
      const setKg = (kg: string[][]) => {
        const st = L.kst(psOf(X, R));
        st.kg = kg;
        apply(st);
      };
      if (a.del) {
        const [id, v] = a.del,
          c = f[id];
        if (!c) return;
        c.inc = c.inc.filter(x => x !== v);
        c.exc = (c.exc || []).filter(x => x !== v);
        if (!c.inc.length) c.range = null;
        if (id === "key") {
          R.kg = null;
          delete c.groups;
        }
        if (!c.inc.length && !c.exc.length) delete f[id];
      }
      if (a.add) {
        const [id, vs] = a.add,
          c = slot(id);
        vs.forEach(v => {
          if (!c.inc.some(x => x.toLowerCase() === v.toLowerCase())) c.inc.push(v);
        });
      }
      if (a.kwdel) {
        const kg = gs(),
          [i, v] = a.kwdel;
        if (kg[i]) kg[i] = kg[i].filter(w => w !== v);
        setKg(kg);
      }
      if (a.kwadd) {
        const kg = gs(),
          [i, vs] = a.kwadd;
        kg[i] = [...(kg[i] || []), ...vs];
        setKg(kg);
      }
      if (a.offer != null) apply(L.offer(L.kst(psOf(X, R)), a.offer));
      if (a.gdel != null) apply(L.gdel(L.kst(psOf(X, R)), a.gdel));
    }
    O01SREAD = { box, wait, people, edit, critOf };
  })();
}
