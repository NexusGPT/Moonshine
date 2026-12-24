/* What Moonshine reads: the job description (the criteria, the questions for the team and the search), and a sentence (a search, or a change
   of the one there). An answer for a text that is no longer there is dropped, and what the person wrote or changed stays. */
import type {
  NewNeedCriterion,
  NewNeedSearch,
  ReadNeedAnswer,
  ReadNeedBody,
  ReadNeedCriterion
} from "../../../../src/screen-types-answers.ts";
import { APP } from "../../_kit/app.ts";
import { notReady } from "../not-connected.ts";
import { AppStore } from "../store.ts";
import { APPBRAND } from "../words.ts";
import { O01WW } from "../writer-wait.ts";
import { questions } from "./clarify.ts";
import { SAMPLE, askedFields, countPeople } from "./counts.ts";
import { changes, isEmpty, readSearchForm, required, searchOf, withMore, wordsOf } from "./search.ts";
import { S, again, asked, putText, real, set } from "./state.ts";
import { localSearch } from "./text.ts";
import type { Brief } from "./types.ts";
import { even } from "./weights.ts";

/* On this computer nothing is read by itself in the sample, so a test starts no reading: autoread=1 in the address turns it on, 0 off. */
const alone = () => {
  const asks = new URLSearchParams(location.search).get("autoread");
  if (real()) return true;
  return asks ? asks === "1" : !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
};

/* ---- the wait: the scene in the card of the search ends as the real words arrive ---- */

const CARD = "#view [data-s-scard]";
let height = 0;
/** the height the card had when its scene came in: it keeps it */
export const waitHeight = () => height;
const measure = () => {
  height = document.querySelector(CARD)?.getBoundingClientRect().height ?? 0;
};
async function handOver(s: NewNeedSearch | null, end: () => void) {
  if (!s) {
    O01WW.stop("nn");
    return end();
  }
  const must = required(s);
  await O01WW.handover(
    "nn",
    {
      place: s.location.map(x => x.value),
      lang: s.languages.map(x => x.value),
      kw: (must.length ? must : s.keywords).flatMap(g => wordsOf(g).map(x => x.word))
    },
    end,
    CARD
  );
}

/* ---- the job description ---- */

/* the database gives the keys of a stored search back in another order: the form puts them in one */
const snap = (s: NewNeedSearch | null = null) => JSON.stringify(readSearchForm(s ?? {}));
export const handEdited = () => !!S.srch && (S.boolTxt != null || snap(S.srch) !== (S.rsnap ?? snap()));
/** the text is not the one the search and the criteria were read from */
export const changed = () => !!S.jd.trim() && S.srchFor != null && S.srchFor.trim() !== S.jd.trim();
/** the reading that starts by itself on the step Criteria: the first of a text, or again when nothing of the last one was touched */
export function readAlone() {
  if (!alone() || S.reading || S.writing || !S.jd.trim() || S.autoRead === S.jd) return;
  /* an AI connected over this step reads the text when it is asked to, not by itself */
  if (notReady("ai-steps")) return void set({ autoRead: S.jd });
  const untouched = !S.dtouch && S.ac.every(c => c.drafted);
  if ((!S.srch && !S.snull) || (changed() && untouched)) {
    S.autoRead = S.jd;
    read();
  }
}

/* the fields of an answer that say a field was found in the text */
const FOUND = {
  title: "jobTitles",
  loc: "location",
  years: "years",
  ind: "industries",
  lang: "languages",
  key: "skills"
};
function drafted(c: ReadNeedCriterion, name: string, id: string): NewNeedCriterion {
  const assess = String(c.assess || "");
  return {
    id,
    name,
    must: c.type === "hard",
    def: assess,
    drafted: true,
    what: c.what?.trim() ?? "",
    quote: c.quote?.trim() ?? /^Stated in the need: "([\s\S]*)"$/.exec(assess)?.[1] ?? "",
    origin: c.origin === "assumed" || (!c.origin && /^Assumed/.test(assess)) ? "assumed" : "stated"
  };
}
/** the drafted criteria take the place of the ones drafted before; those of the person stay */
function takeCriteria(list: ReadNeedCriterion[]) {
  const mine = S.ac.filter(c => c.isNew),
    held = [...mine, ...S.calls],
    named = list.filter(c => c?.name && !held.some(h => h.name === c.name)),
    from = Math.max(0, ...held.map(c => Number(/^a(\d+)$/.exec(c.id)?.[1] ?? 0)));
  const was = Object.fromEntries(mine.filter(c => !c.must).map(c => [c.id, S.w[c.id] || 0])),
    now = named.map((c, i) => drafted(c, String(c.name), `a${from + i + 1}`));
  S.ac = [...now, ...mine];
  S.w = { ...was };
  now.forEach((c, i) => {
    if (!c.must) S.w[c.id] = Math.max(0, Number(named[i].weight) || 0);
  });
  even();
  S.drafted = now.length > 0;
  if (!now.length) return;
  S.wby = named.some(c => Number(c.weight) > 0) ? "draft" : null;
  const moved = mine.filter(c => !c.must && was[c.id] !== S.w[c.id]).map(c => `${c.name} ${was[c.id]} to ${S.w[c.id]}`);
  S.wline = moved.length ? `Your weights were scaled so the sum stays 100: ${moved.join(", ")}.` : "";
}
function takeReading(r: ReadNeedAnswer, over: boolean) {
  /* the sample runner answers with one fixed job: nothing of it is said to come from this text */
  const sample = !!(r.criteriaSample ?? r.sample),
    { fields = {} } = r;
  S.followUps = questions(S.followUps, sample ? [] : r.questions);
  if (r.title && !S.titled && !sample) S.title = String(r.title);
  S.fpres = sample
    ? null
    : Object.fromEntries(
        Object.entries(FOUND).map(([id, field]) => {
          const v = fields[field];
          return [id, Array.isArray(v) ? v.length > 0 : v != null && v !== "" && v !== 0];
        })
      );
  if (real() || r.criteria?.length) takeCriteria(sample ? [] : (r.criteria ?? []));
  const kept = !over && handEdited();
  if (!kept) {
    const s = (r.writerSample ?? r.searchSample ?? r.sample) ? null : searchOf(r);
    Object.assign(S, {
      srch: s ?? readSearchForm(),
      snull: !s,
      boolTxt: null,
      tw: null,
      sSample: (r.searchSample ?? r.sample) === true
    });
    S.rsnap = snap(S.srch);
  }
  Object.assign(S, { ai: "ok", dtouch: false, aiSample: sample });
  return kept;
}
/** reads the job description. `over` puts its search in the place of one changed by hand. */
export async function read(over = false) {
  if (S.reading || S.writing || notReady("ai-steps")) return;
  const text = S.jd;
  if (!text.trim()) return APP.toast("Paste the job description first");
  const same = asked(),
    before = S.srchFor;
  measure();
  set({ reading: true, srchFor: text });
  let kept = false,
    late = false;
  try {
    const r = await AppStore.ai("read-need", { text });
    if (!same()) return O01WW.stop("nn");
    late = S.jd !== text;
    if (!r || typeof r !== "object") throw new Error("no reading");
    if (!late) kept = takeReading(r, over);
  } catch {
    if (!same()) return O01WW.stop("nn");
    late = S.jd !== text;
    if (!late) {
      Object.assign(S, { ai: "fail", fpres: null, aiSample: false });
      if (!S.srch || (S.snull && !handEdited())) {
        S.srch = readSearchForm();
        S.snull = true;
        S.rsnap = snap(S.srch);
      }
    }
  }
  /* the text was changed while it was read: this answer is for the old one, so the text still waits for its reading */
  if (late) S.srchFor = before;
  await handOver(!late && S.ai === "ok" && !S.snull ? S.srch : null, () => {
    if (!same()) return;
    set({ reading: false });
    if (kept) APP.toast(`${APPBRAND.name} kept your changes to the search`);
  });
}

/* ---- a sentence ---- */

/** a sentence and its brief as one text */
export const asText = (sentence: string, brief: Brief | null) =>
  [sentence.trim(), brief?.text.trim()].filter(Boolean).join("\n\n");
/** the search of a sentence. The sample's answer that found nothing gives way to the words this computer knows; it is a sample still. */
export async function readSearch(body: ReadNeedBody): Promise<{ search: NewNeedSearch | null; sample: boolean }> {
  const r = await AppStore.ai("read-need", body),
    sample = (r?.searchSample ?? r?.sample) === true,
    search = searchOf(r);
  return {
    search: sample && !body.tweak && (!search || isEmpty(search)) ? localSearch(body.text) || search : search,
    sample
  };
}
/** "Write the search": from the sentence, for a need with no job description */
export async function write() {
  const text = asText(S.sq, S.sbrief);
  if (!text) return APP.toast("Describe who you are looking for first");
  if (S.reading || S.writing) return;
  const same = asked();
  measure();
  set({ writing: true });
  let got: Awaited<ReturnType<typeof readSearch>> = { search: null, sample: false },
    said = `${APPBRAND.name} wrote no search from these words`;
  try {
    got = await readSearch({ text });
  } catch {
    said = `${APPBRAND.name} is not reached. Start from a Boolean or the filters by hand.`;
  }
  if (!same()) return O01WW.stop("nn");
  await handOver(got.search, () => {
    if (!same()) return;
    if (got.search) takeSearch(got.search, got.sample);
    else APP.toast(said);
    set({ writing: false });
  });
}
/** a search in the place of the one there */
export function takeSearch(s: NewNeedSearch, sample = false, bool: string | null = null) {
  Object.assign(S, { srch: s, snull: false, sSample: sample, boolTxt: bool, tw: null });
}

/* ---- a change of the search in the person's words ---- */

/** a change made by hand: a proposal for the search of before is dropped */
export function edit(change: (s: NewNeedSearch) => void) {
  S.srch ??= readSearchForm();
  change(S.srch);
  Object.assign(S, { snull: false, tw: null });
  again();
}
/** the search runs on the keywords again, not on the Boolean typed by hand */
export const dropBoolean = () => set({ boolTxt: null, tw: null });
/** what the words in S.twq would change, with the count after it. Nothing changes before "Apply". */
export async function tweak() {
  const words = S.twq.trim();
  if (!words || S.tw?.busy) return;
  S.srch ??= readSearchForm();
  const same = asked(),
    now = S.srch,
    was = JSON.stringify([now, S.boolTxt]);
  set({ tw: { busy: true } });
  let tw: typeof S.tw = {
    err: `${APPBRAND.name} wrote no change from these words. Try other words, or change the fields by hand.`
  };
  try {
    /* signed in: the sentence is read as a search of its own, and its values are added */
    const { search } = await readSearch(real() ? { text: words } : { text: S.jd, tweak: words, search: now });
    if (search) {
      const next = real() ? withMore(now, search) : search;
      tw = {
        next,
        diff: changes(now, next),
        ...(real() ? await countPeople(askedFields(next).fields) : { n: SAMPLE.people })
      };
    }
  } catch {
    tw = { err: `${APPBRAND.name} is not reached. Change the fields by hand, or try again.` };
  }
  if (!same()) return;
  if (JSON.stringify([S.srch, S.boolTxt]) !== was)
    tw = { err: "You changed the search meanwhile. Send your words again." };
  set({ tw });
}
export function applyTweak() {
  if (S.tw?.next) Object.assign(S, { srch: S.tw.next, boolTxt: null, twq: "" });
  set({ tw: null });
}
/** the text of the job emptied: it can be put back, and the steps after it wait again */
export function clearText(step: number) {
  putText("");
  set({ max: Math.min(S.max, step) });
}
