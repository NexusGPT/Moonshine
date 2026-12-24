/* The sentence service (/api/v3/autocomplete) reads the box while a person types: asked 150 ms after a key, one question at a time, a long
   text in steps of 12 words. An answer is taken only while its text still starts the text in the box; no answer means no mark and one quiet line. */
import type { BoxAnswer } from "../../../../src/screen-types-search.ts";
import { DET } from "./marks.ts";
import { DR, EX, M, setDraft } from "./state.ts";

type Fields = NonNullable<BoxAnswer["fields"]>;
type Fly = NonNullable<typeof M.fly>;

let paint = () => {};
/** what draws the box again when an answer comes: given at each drawing of it, taken away when it leaves the page */
export const onAnswer = (draw: () => void) => {
  paint = draw;
};

const words = (t: string) => [...t.matchAll(/\S+/g)];
const ask = (body: object, signal?: AbortSignal): Promise<BoxAnswer | null> =>
  fetch("/api/v3/autocomplete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal
  })
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null);
const language = () => (navigator.language ? { language: navigator.language } : {});
const said = (x: Fields[number]) => !!x && typeof x.text === "string" && !!x.text.trim();

/** one text read whole (a resume, the sentence of a need), with no session; null when the service does not answer */
export const readText = (text: string, signal?: AbortSignal): Promise<Fields | null> =>
  ask({ text, identified: [], ...language() }, signal).then(j =>
    j && Array.isArray(j.fields) ? j.fields.filter(said) : null
  );

function stop() {
  clearTimeout(M.svcT);
  const f = M.fly;
  M.fly = null;
  M.svcWait = false;
  if (!f) return;
  clearTimeout(f.tm);
  clearTimeout(f.wt);
  f.ctl.abort();
}

/** the next text is a new sentence: nothing read, nothing left out */
export function newSession() {
  stop();
  M.svc = null;
  M.svcNo = false;
  M.svcSent = "";
  EX().clear();
}

function take(f: Fly, j: BoxAnswer | null) {
  if (M.fly !== f) return;
  clearTimeout(f.tm);
  clearTimeout(f.wt);
  M.fly = null;
  M.svcWait = false;
  M.svcSent = f.text;
  const was: BoxAnswer = M.svc || {},
    current = M.q.startsWith(f.text);
  if (!j || j.available === false || !Array.isArray(j.fields)) {
    M.svc = null;
    M.svcNo = true;
    if (!current) M.svcSent = "";
  } else if (!current) {
    /* the sentence was replaced while this was read: the next question is a fresh one over the whole text */
    M.svc = was.fields ? { ...was, identified: [], session: undefined } : null;
    M.svcSent = "";
    M.svcNo = false;
  } else {
    const fresh = j.fields.filter(
        x => said(x) && ((typeof x.type === "string" && !!x.type.trim()) || DET.some(d => d[0] === x.field))
      ),
      text = M.q.toLowerCase(),
      /* a long text is read in steps: the marks beyond the part read so far stay until their step answers */
      beyond = (was.fields || []).filter(
        x =>
          text.indexOf(x.text.toLowerCase(), f.text.length) >= f.text.length &&
          !fresh.some(y => y.text.toLowerCase() === x.text.toLowerCase())
      );
    M.svc = {
      text: M.q === f.text ? f.text : undefined,
      fields: [...fresh, ...(f.text.length < M.q.length ? beyond : [])],
      identified: Array.isArray(j.identified) ? j.identified : [],
      session: typeof j.session === "string" ? j.session : was.session
    };
    M.svcNo = false;
  }
  paint();
  pump();
}

function pump(paused = false) {
  const v = M.q;
  if (M.fly || !v.trim() || v === M.svcSent) return;
  if (M.svcSent && !v.startsWith(M.svcSent)) {
    M.svcSent = "";
    M.svc = M.svc ? { ...M.svc, identified: [], session: undefined } : null;
    M.svcNo = false;
  }
  /* the first word still being typed is asked only after a pause */
  if (!paused && !/\s/.test(v.trim())) return;
  const w = words(v),
    from = M.svcSent ? words(M.svcSent).length : 0,
    text = w.length - from > 12 ? v.slice(0, w[from + 11].index + w[from + 11][0].length) : v,
    ctl = new AbortController(),
    S = M.svc || {};
  const f: Fly = {
    text,
    ctl,
    tm: setTimeout(() => ctl.abort(), 4500),
    wt: setTimeout(() => {
      if (M.fly !== f) return;
      M.svcWait = true;
      paint();
    }, 400)
  };
  M.fly = f;
  ask(
    { text, identified: S.identified ?? [], ...(S.session ? { session: S.session } : {}), ...language() },
    ctl.signal
  ).then(j => take(f, j));
}

/** the box holds `v` now: it is read after a short pause (a longer one while its first word is typed) */
export function read(v: string, now = false) {
  if (!v.trim()) return newSession();
  if (M.fly) return;
  clearTimeout(M.svcT);
  M.svcT = setTimeout(() => pump(true), now ? 0 : /\s/.test(v.trim()) ? 150 : 600);
}

/** the sentence of the box, kept as the draft of the need it is written for */
export function setSentence(v: string) {
  M.q = v;
  setDraft(DR.shown, v);
  read(v);
}
