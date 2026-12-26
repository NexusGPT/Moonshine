import type { App, Person, Search, SearchFieldState, SearchRec } from "../../../../src/screen-types.ts";
import { storedRun, timeWords } from "../need-dates.ts";
import { O01NEEDPPL } from "../screen-need.ts";
import { HELD, PDL, PRIV, RUNS, ST, again, data, shown, str, svcId } from "./base.ts";
import { askedOf } from "../search-asked.ts";
import { peopleOf } from "./crm.ts";
import { offOf } from "./keywords.ts";
import { load } from "./own.ts";
import { matchApp } from "./in-app.ts";
import { critFrom, critSig, decideAll, moveOut, put, savePdl } from "./keep.ts";
import { heldIn, heldOf, inRun, needOfS, runToNeed } from "./need-add.ts";
import { keepPriv, pdlPerson, rnHead } from "./person.ts";
import { readSentence } from "./read-sentence.ts";
import { readSched, schedOf, schedText } from "./schedule.ts";
import { samples } from "./samples.ts";
import { lbOf, saidOf } from "./why.ts";

export function model(K: App) {
  if (HELD.m && HELD.m.n === data(K).count(data(K).searches)) return HELD.m;
  const X = data(K),
    RL = !!X.real,
    top = RL ? [] : [...K.P].sort((a, b) => (X.scoreOf(b) || 0) - (X.scoreOf(a) || 0)),
    inB = RL ? (p: Person) => !!p?.bo : (p: Person) => top.indexOf(p) % 3 === 1;
  const crit = X.groups
    .filter(g => g.inc.length || g.exc.length)
    .map(g => ({ id: g.id, l: g.l, ic: g.ic, inc: [...g.inc], exc: [...g.exc] }));
  /* the real store has no sample search: its list is what it keeps */
  const SEEDS = RL ? [] : samples(X, top, inB, crit),
    base = RL ? 0 : 2;
  /* The searches added to the need (New search, Duplicate): every item of X.searches after the first two, a draft (a search being set) aside. */
  const XS: SearchRec[] = X.searches
    .slice(base)
    .map((it, j) =>
      it && it.draft === true
        ? null
        : {
            k: "x" + (j + base),
            cls: it.src === "CRM" ? "b" : "a",
            at: j + base,
            name: it.name || "Search",
            src: it.src || "LinkedIn",
            ic:
              (it.ic === "linkedin" ? "search" : it.ic) ||
              (it.src === "CRM" ? "database" : it.src === "Moonshine" ? "users" : "search"),
            found: it.found || 0,
            fresh: it.fresh || 0,
            state: it.state || "Scheduled",
            last: storedRun(it) || "Not run yet",
            sched0: it.sched,
            f: JSON.parse(JSON.stringify(schedOf(it))),
            said: !it.crit && !it.fields && (it.way === "sentence" || it.way === "file") && !!str(it.text),
            crit:
              !it.crit && !it.fields && (it.way === "sentence" || it.way === "file") && str(it.text)
                ? readSentence(X, it.text)
                : Array.isArray(it.fieldsFound) && !it.crit
                  ? X.groups
                      .filter(g =>
                        (it.fieldsFound || []).some(
                          l =>
                            String(l).toLowerCase() === g.l.toLowerCase() ||
                            g.l.toLowerCase().startsWith(String(l).toLowerCase())
                        )
                      )
                      .filter(g => g.inc.length || g.exc.length)
                      .map(g => ({ id: g.id, l: g.l, ic: g.ic, inc: [...g.inc], exc: [...g.exc] }))
                  : Array.isArray(it.crit)
                    ? it.crit
                        .filter(c => c?.id && Array.isArray(c.inc))
                        .map(c => ({
                          id: c.id,
                          l: c.l && c.l !== c.id ? c.l : "",
                          ic: c.ic || "list-checks",
                          inc: [...c.inc],
                          exc: [...(c.exc || [])]
                        }))
                    : [],
            people: [],
            mine: true,
            isNew: () => false,
            foundAt: () => timeWords(storedRun(it) || "Not run yet"),
            runs: it.runs || [],
            pool: 0
          }
    )
    .filter(x => x !== null);
  [...SEEDS.slice(0, 2), ...XS].forEach(s => {
    const it: Partial<Search> = X.searches[s.at ?? -1] || {};
    if (it.f) s.f = JSON.parse(JSON.stringify(it.f));
    s.hasF =
      !!it.f ||
      (RL && !!readSched(it.sched)); /* a schedule set by a person (not the default), or read from its stored words */
    if (it.f && it.sched) s.sched0 = it.sched;
    if (it.name) s.name = it.name;
    s.sentence = it.way === "sentence" && str(it.text) ? str(it.text) : "";
    s.named = !!it.named;
    if (s.sentence && !s.named) s.name = s.sentence;
    s.created = Date.parse(it.at || "") || 0;
    if (it.paused != null) s.paused = !!it.paused;
    if (it.state) s.state = it.state;
    if (it.last) s.last = storedRun(it);
    if (RL && !it.last && s.state === "Done" && s.f.rep === "once" && str(s.f.date))
      s.last = str(s.f.date); /* a search run once and done ran on its date */
    if (it.src) {
      s.src = it.src;
      s.ic = it.ic || s.ic;
    }
    /* with no people search, one that names the CRM too is asked there; one that holds people of the people search keeps them */
    const holds = it.run || it.pdlPeople?.length || (it.found && !it.blines);
    if (RL && it.way !== "similar" && !holds && s.src !== "Moonshine" && askedOf(s.src) === "crm")
      Object.assign(s, { src: "CRM", ic: "database", cls: "b" });
    s.archived = !!it.archived;
    if (it.fields) s.crit = critFrom(X, it.fields, s.crit);
    {
      const kg = Array.isArray(it.kg)
        ? it.kg
        : it.fields?.key && Array.isArray(it.fields.key.groups)
          ? it.fields.key.groups
          : null;
      s.kg = kg
        ? kg
            .filter(Array.isArray)
            .map(g => [...new Set(g.map(str).filter(Boolean))].slice(0, 40))
            .filter(g => g.length)
            .slice(0, 8)
        : null;
      const fk: Partial<SearchFieldState> = it.fields?.key || {};
      s.kgl = Array.isArray(it.kgl) ? it.kgl.slice() : Array.isArray(fk.labels) ? fk.labels.slice() : [];
      s.kgf = Array.isArray(it.kgf) ? it.kgf.slice() : [];
      s.kgo = offOf(Array.isArray(it.kgo) ? it.kgo : fk.more);
    }
    s.aiRead = it.aiRead && typeof it.aiRead === "object" ? JSON.parse(JSON.stringify(it.aiRead)) : null;
    s.when = it.when && typeof it.when === "object" ? { ...it.when } : null;
    if (it.count && typeof it.count === "object") s.count = { ...it.count };
    if (it.run && typeof it.run === "object") {
      s.run = { ...it.run };
      s.runId = it.run.id;
      s.runPrev = Array.isArray(it.run.prev) ? it.run.prev.filter(x => typeof x === "string").slice(-20) : [];
      s.runLine = it.run.line || "";
      s.runP = {
        taken: Number(it.run.taken) || 0,
        total: it.run.total,
        found: it.run.found,
        max: it.run.max,
        done: it.run.status !== "running",
        status: it.run.status,
        ...(it.run.src
          ? {
              src: it.run.src,
              filtered: Number(it.run.filtered) || 0,
              ns: Array.isArray(it.run.ns) ? it.run.ns : [],
              lb: lbOf(it.run.lb),
              ...saidOf(it.run)
            }
          : {})
      };
    }
    s.readAt = Number.isFinite(Number(it.readAt)) ? Number(it.readAt) : 0;
    s.runKey =
      typeof it.runKey === "string" && !it.run?.id
        ? it.runKey
        : ""; /* a run asked of the server whose answer the page did not get */
    s.noPlace = it.noPlace === true;
    s.max = Number.isInteger(it.max) ? it.max : null;
    s.kwCut = it.kwCut && typeof it.kwCut === "object" ? { ...it.kwCut } : null; /* changes 2 and 3 */
    s.empGone = typeof it.empGone === "string" ? it.empGone : "";
    s.employer =
      it.employer?.titles && typeof it.employer.titles.concept === "string"
        ? JSON.parse(JSON.stringify(it.employer))
        : null;
    s.pdlMiss = it.pdlMiss && typeof it.pdlMiss === "object" ? { ...it.pdlMiss } : null;
    if (s.pdlMiss && s.pdlMiss.t === "none" && !(Array.isArray(it.pdlPeople) && it.pdlPeople.length)) {
      s.people = [];
      s.found = 0;
    } /* current, past or any per job titles and companies */ /* the AI reading of its sentence (screen.ts, Run search) */
    if (Array.isArray(it.pdlPeople) && it.pdlPeople.length) {
      const sig = critSig(X);
      /*
       A line keeps the decision made on the full person while the assessment criteria are the same (sig); otherwise it shows no score. */
      s.listCut = it.pdlPeople.length > 60;
      const list = it.pdlPeople.slice(0, 60).map(x => {
        const q = { ...JSON.parse(JSON.stringify(x)), pdl: true, rawKey: it.pdlRawKey || null };
        if (it.pdlRawKey) {
          q.lite = true;
          if (q.sig !== sig) {
            q.score = null;
            q.gate = undefined;
            q.computed = false;
          }
        }
        return q;
      });
      PDL.push(...list);
      s.pdlRawKey = it.pdlRawKey || null;
      if (Array.isArray(it.notSearched)) s.notSearched = it.notSearched.slice();
      if (Array.isArray(it.loose)) s.loose = it.loose.slice();
      if (!it.pdlRawKey && it.pdlRaw && typeof it.pdlRaw === "object") {
        const raw = it.pdlRaw;
        list.forEach(p => {
          if (raw[p.id]) PRIV.set(p.id, raw[p.id]);
        });
        if (ST() && !ST().off) {
          s.pdlRaw = it.pdlRaw;
          s.pdlPeople = list;
          moveOut(X, it, s, list);
        }
      }
      if (it.wd && typeof it.wd === "object") s.wd = JSON.parse(JSON.stringify(it.wd));
      s.wdOK = it.wdOK === true;
      s.vend = typeof it.vend === "string" ? it.vend : null; /* the vendor of the answer */
      decideAll(K, list);
      s.people = list;
      s.found = list.length;
      s.fresh = 0;
      s.pdl = it.pdl || { n: list.length, total: list.length };
      s.pool = s.pdl.total;
      s.isNew = () => false;
      s.foundAt = () => timeWords(storedRun(it) || "Earlier");
    }
    if (s.src === "Moonshine") {
      const ids = it.ids || [],
        P = ids.map(id => K.P.find(p => p.id === id)).filter(p => !!p),
        nw = new Set(it.newIds || []);
      s.people = it.ids ? P : matchApp(K, X, s.crit).slice();
      s.found = s.people.length;
      s.pool = K.P.length;
      s.isNew = p => nw.has(p.id);
      s.foundAt = () => timeWords(storedRun(it) || "Not run yet");
      s.runs = RUNS(it.runs);
    }
    const ofCrm = RL ? peopleOf(K, Array.isArray(it.blines) ? it.blines : []) : [];
    /* a CRM search in real mode: the people it listed, by their CRM id (kept with the people of Moonshine by X.crm.add or as lines) */
    if (RL && s.src === "CRM") {
      s.bq = it.bq != null ? it.bq : null;
      s.bkind = it.bkind || "candidates";
      s.bdays = it.bdays || null;
      s.btotal = it.btotal || 0;
      s.bpage = it.bpage || 0;
      load(s, it);
      s.people = ofCrm;
      s.found = s.people.length;
      s.pool = s.btotal || s.found;
      s.isNew = () => false;
      s.foundAt = () => timeWords(storedRun(it) || "Not run yet");
      s.runs = RUNS(it.runs);
    }
    /* a run of the timer (the server's searches job) keeps its people in run.people until this page takes them (takeRuns): they join the
     search's own lines; new are the people its need holds at the first step through that run, as the Need page marks them (O01NEEDPPL.isNew) */
    if (RL && s.run && it.run?.by === "schedule" && s.src !== "CRM" && s.src !== "Moonshine") {
      const rp = (Array.isArray(it.run?.people) ? it.run.people : []).filter(
        x => x && typeof x === "object" && str(x.id)
      );
      if (rp.length) {
        const have = new Set(s.people.filter(p => p?.pdl).map(svcId)),
          add = rp
            .filter(x => !have.has(str(x.id)))
            .map((x, k) => rnHead(x, keepPriv(x, pdlPerson(x, PDL.length + k))));
        decideAll(K, add);
        PDL.push(...add);
        s.people = [...s.people, ...add];
        s.found = s.people.length;
        s.pool = Math.max(Number(it.run?.total) || 0, s.found);
        s.pdl = { n: s.found, total: s.pool };
        s.takeRun = rp;
      }
      s.isNew = p => {
        const n = needOfS(K, s);
        return (
          !!n &&
          !!O01NEEDPPL &&
          typeof O01NEEDPPL.isNew === "function" &&
          heldIn(K, n, p) &&
          O01NEEDPPL.isNew(n, heldOf(K, p))
        );
      };
      s.foundAt = () => timeWords(storedRun(it) || "Earlier");
      Object.defineProperty(s, "fresh", {
        configurable: true,
        enumerable: true,
        get: () => s.people.filter(p => s.isNew(p)).length,
        set: v => {
          Object.defineProperty(s, "fresh", { value: v, writable: true, configurable: true, enumerable: true });
        }
      });
    }
    /* a people search with no list of its own whose people the page holds as found people: those the first run of a new need put in it (runIn,
     n.added names the run), or with no run those whose record names the search (x.found); they are its people, found is their
     count, new the ones its need holds at the first step, so the tiles and the row count the same people */
    if (
      RL &&
      s.src !== "CRM" &&
      s.src !== "Moonshine" &&
      !(Array.isArray(it.pdlPeople) && it.pdlPeople.length) &&
      (!s.run || it.runIn === true)
    ) {
      const nm0 = str(it.name || s.name),
        own = K.P.filter(p => p?.xf && (s.run ? inRun(X, it.need, s.run.id, p) : nm0 && str(p.search) === nm0));
      if (own.length) {
        s.people = own;
        s.found = own.length;
        s.pool = own.length;
        s.ownFound = true;
        {
          const at = own.map(p => Date.parse(p.foundAt || "")).filter(Number.isFinite);
          if (!it.last && at.length) s.last = new Date(Math.max(...at)).toISOString();
        } /* its last run: when it found its people */
        s.isNew = p => {
          const n = needOfS(K, s);
          return !!n && heldIn(K, n, p) && O01NEEDPPL.step(n, p) === 0;
        };
        s.foundAt = p => (p?.foundAt ? timeWords(p.foundAt) : timeWords(storedRun(it) || "Earlier"));
        Object.defineProperty(s, "fresh", {
          configurable: true,
          enumerable: true,
          get: () => s.people.filter(p => s.isNew(p)).length,
          set: v => {
            Object.defineProperty(s, "fresh", { value: v, writable: true, configurable: true, enumerable: true });
          }
        });
      }
    }
    /* asked of the CRM while there was no people search: its people stay beside those the people search finds */
    if (s.src !== "CRM" && ofCrm.length) {
      s.people = [...s.people, ...ofCrm.filter(p => !s.people.includes(p))];
      s.found = s.people.length;
      s.pool = Math.max(s.pool ?? 0, s.found);
    }
  });
  /* a run under way writes on its own record: a list made again meanwhile (a colleague's change, a copy) keeps that one */
  const going = (HELD.m?.L ?? []).filter(s => s.o01skGo && s.at != null);
  const L = [...SEEDS, ...XS.map(s => going.find(g => g.at === s.at && g.created === s.created) ?? s)];
  L.forEach(s => {
    s.sched = s.sched0 || schedText(s.f);
  });
  if (L.some(s => s?.takeRun)) setTimeout(() => takeRuns(K), 0);
  HELD.m = { L, top, inB, n: X.count(X.searches), real: RL };
  return HELD.m;
}
/* The people of a run of the timer, once: put in the search's need at the first step with that run (runToNeed), kept as the search's own
 lines (savePdl), then run is written back without its people. Called by the model, and by the need page when it opens first. */
const TAKING = new Set();
function takeRuns(K: App) {
  const M = model(K);
  M.L.forEach((S, i) => {
    if (!S?.takeRun || !S.runId || TAKING.has(S.runId)) return;
    TAKING.add(S.runId);
    runToNeed(K, i, S.takeRun)
      .catch(() => null)
      .then(() => {
        savePdl(K, S);
        const it = data(K).searches[S.at ?? -1];
        if (!it?.run || it.run.id !== S.runId) return;
        if (S.people.some(p => p?.pdl && p.lite))
          return; /* lines whose full people are not loaded: savePdl wrote nothing, so run keeps its people */
        delete S.takeRun;
        S.run = { ...it.run };
        delete S.run.people;
        put(K, S, ["run"]);
        if (shown()) again(K);
        else if (document.body.dataset.cur === "o01-need") K.redraw();
      });
  });
}
