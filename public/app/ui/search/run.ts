/* From what was written or picked to a search: the reading of a text by the AI, the count of people and its cost, and the one click that
   starts the run. The cost shows before that click, and a click while a text is being read starts nothing. */
import type { SearchCrit, SearchFieldState } from "../../../../src/screen-types-search.ts";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { critOf } from "../screen-search-read.ts";
import { O01SRGO } from "../screen-searches.ts";
import { notAsked, pdlBody } from "../searches/body.ts";
import { PSV, psVendor } from "../searches/why.ts";
import { AppStore } from "../store.ts";
import { parseB } from "./lists.ts";
import { newSession } from "./service.ts";
import { spFields, spKey, spS, spSaveUse, SPU, swOff } from "./similar.ts";
import { addRead, manWhen, readOf } from "./sentence.ts";
import { M, WAYS, asked, data, way } from "./state.ts";
import type { ReadOut } from "./types.ts";

/** the longest the page waits for the AI that reads a text: it answers in 19 to 25 s */
const WAIT_MS = 40000;
/** the longest sentence read-search takes: SENTENCE_MAX of server/app/routes/v3/ai-read-search.ts */
const READ_MAX = 1000;

type Fields = { [fieldId: string]: SearchFieldState };

/** the text of the job description the window shows */
export const jdText = (K: App, X: Needs) => (M.jdq != null ? M.jdq : X.real ? "" : String(K.D?.need?.text || ""));

/** whether the open window can start a search */
export const canRun = (K: App, st: string) => {
  const w = way(st);
  if (M.reading) return false;
  if (w === "similar") return !swOff(K);
  if (w === "jd") return M.jd !== "paste" || !!jdText(K, data(K)).trim();
  return WAYS.some(x => x[0] === w) || !!(st === "file" ? M.fq.trim() || M.file : M.q.trim());
};

/** what the people search's list does not hold is left out of the search, and named before the run, counted or not */
export const outLine = (c: SearchCrit[]) => {
  const out = notAsked({ crit: c });
  return out.length ? `Not searched, not a value of the people search's list: ${out.join(", ")}.` : "";
};

/** how many people the read search finds, and so its cost; asked once for each set of criteria */
export function askCount(K: App) {
  const R = M.read,
    X = data(K),
    off = !!AppStore.off || new URLSearchParams(location.search).get("nopdl") === "1";
  if (!R || (off && !window.__appPdlCountAsk) || asked() !== "people") return;
  const c = critOf(X, R.fields),
    { criteria } = pdlBody({ crit: c, kg: R.kg }),
    sig = JSON.stringify(criteria);
  if (R.count && R.count.sig === sig) return;
  R.count = { sig, wait: true };
  psVendor()
    .then(vendor =>
      vendor === "renidly" /* it has no count */
        ? { rn: true }
        : vendor == null /* not known which one: no count and no price */
          ? null
          : fetch("/api/v3/people-search/count", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ criteria })
            }).then(r => (r.ok ? r.json() : null))
    )
    .catch(() => null)
    .then(j => {
      if (M.read !== R || !R.count || R.count.sig !== sig) return;
      const line = j && typeof j.line === "string" ? j.line : "";
      R.count = j?.rn
        ? { sig, rn: true }
        : j && !j.unknown && j.total != null && Number.isFinite(+j.total)
          ? { sig, total: +j.total, line }
          : { sig, line, credits: j?.credits === true };
      K.redraw();
    });
}

const holds = (f: Fields) => Object.values(f).some(v => v && (v.inc?.length || v.range));

let turn = 0;
/** what is read, or being read, is left: its answer changes nothing any more */
export function dropRead() {
  turn++;
  M.reading = 0;
  M.read = null;
}
/** a text is read into criteria: write-search first, read-search when that one cannot, the marks of the box when neither answers in time */
export function readText(K: App, s: string, from?: string) {
  const X = data(K);
  const mine = ++turn;
  let over = false;
  const end = (r: ReadOut & { sample?: boolean }) => {
    /* one answer for each text, and none for a text that another one replaced */
    if (over || mine !== turn) return;
    over = true;
    clearTimeout(late);
    /* an answer that read nothing (the sample answer, no AI set) keeps what the box read itself */
    const kept = r.aiRead && r.aiRead.ok !== false && !holds(r.fields) ? readOf(X, s, null, "box").fields : r.fields;
    M.reading = 0;
    M.read = { text: s, ...(from ? { way: from } : {}), ...r, fields: kept, count: null };
    newSession();
    askCount(K);
    K.redraw();
  };
  const fail = () => end(readOf(X, s, null, "fail"));
  M.reading = 1;
  M.read = null;
  const late = setTimeout(() => end(readOf(X, s, null, "late")), WAIT_MS);
  K.redraw();
  if (AppStore.off) return end(readOf(X, s, null, "box"));
  const older = () => {
    if (s.trim().length > READ_MAX) return fail();
    AppStore.ai("read-search", { sentence: s }).then(
      b => (b && b.available === true ? end({ ...readOf(X, s, b, "read"), sample: b.sample === true }) : fail()),
      fail
    );
  };
  AppStore.ai("write-search", { sentence: s }).then(
    a => {
      if (over) return;
      if (a && a.available === true && a.fields && typeof a.fields === "object")
        end({ ...readOf(X, s, a, "write"), sample: a.sample === true });
      else older();
    },
    (e: { message?: string } | undefined) => {
      if (over) return;
      const long = /^sentence is at most (\d+) characters$/.exec(String(e?.message || ""));
      if (!long) return older();
      end({ ...readOf(X, s, null, "fail"), aiRead: { ok: false, tooLong: { n: s.trim().length, max: +long[1] } } });
    }
  );
}

/** a Boolean as groups of keywords: each part joined by AND is one group, a NOT part is left out */
function booleanFields(text: string): { fields: Fields; kg: string[][] | null } {
  const parts = parseB(text),
    kg = parts
      .filter(x => !x.not)
      .map(x => x.terms)
      .slice(0, 8),
    exc = parts.filter(x => x.not).flatMap(x => x.terms);
  if (!kg.length && !exc.length) return { fields: {}, kg: null };
  const key = { inc: [...new Set(kg.flat())], exc: [...new Set(exc)], range: null };
  return { fields: { key: kg.length ? { ...key, groups: kg } : key }, kg: kg.length ? kg : null };
}

/** the search is kept with its criteria and its page opens on the run */
export function start(K: App) {
  const at = addRead(data(K));
  M.read = null;
  O01SRGO(at);
  K.go("o01-searches", "s=" + at);
  K.setState("one");
}

/** Run search: of the sentence, of the file, or of the open window */
export function run(K: App) {
  const st = K.state(),
    w = way(st),
    X = data(K);
  if (!canRun(K, st) || (WAYS.some(x => x[0] === w) && w !== "similar" && !asked())) return;
  if (st === "loaded") return readText(K, M.q);
  const text =
    w === "jd" && M.jd === "paste"
      ? jdText(K, X)
      : st === "file"
        ? [M.file?.text ?? "", M.fq].filter(Boolean).join("\n")
        : "";
  newSession();
  if (text.trim()) {
    K.setState("loaded");
    return readText(K, text, w);
  }
  let fields: Fields = {},
    kg: string[][] | null = null;
  if (w === "boolean") ({ fields, kg } = booleanFields(M.bool));
  else if (w === "similar") fields = spFields(X, spSaveUse(K, spS(K)));
  else
    for (const g of X.groups)
      if (g.inc.length || g.exc.length)
        fields[g.id] = { inc: [...g.inc], exc: [...g.exc], range: g.range ? [...g.range] : null };
  const sim = w === "similar" ? SPU.last[spKey()] : null;
  M.read = {
    text: w === "boolean" ? M.bool : "",
    way: w,
    label: (WAYS.find(x => x[0] === w) ?? ["", "Select manually"])[1],
    fields,
    kg,
    kgl: [],
    kgf: [],
    kgo: [],
    aiRead: null,
    ...(w === "manual" ? { when: manWhen(X) } : {}),
    ...(sim ? { sim: structuredClone(sim), max: sim.max } : {}),

    count: null
  };
  /* "Use this search" of Find similar is the click that runs it: its cost stands in that window */
  if (sim) return start(K);
  K.setState("loaded");
  askCount(K);
  K.redraw();
}

/** Run the search. Over 250 people it asks once more; while it is not known which people search answers, it asks that again and starts nothing. */
export function go(K: App, sure = false) {
  const R = M.read,
    to = asked();
  if (!R || !to) return;
  /* the CRM is asked for nothing that costs */
  if (to === "crm") return start(K);
  if (!sure && (R.max || 100) > 250) {
    R.ask = true;
    return K.redraw();
  }
  if (PSV.fail) {
    R.ask = false;
    K.redraw();
    psVendor().then(vendor => {
      if (M.read !== R) return;
      R.unreach = vendor == null;
      if (vendor != null) {
        R.count = null;
        askCount(K);
      }
      K.redraw();
    });
    return;
  }
  start(K);
}
