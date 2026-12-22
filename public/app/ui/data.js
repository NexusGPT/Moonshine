/*
   Use: const X = O01(K);   K = APP.
   REAL: need 0 (the need of data.js), its four criteria, its ten people.
   Sources of a search: the people search and the CRM. Earlier searches are always included.
   SAMPLE: every other need, every team of a client, every search, week figure, task, CRM record and filter value. */
/** @import { App, CrmLine, Confirmation, FoundRecord, TeamGroup, TeamPerson, Counts, Criterion, CritSpec, EvaluationStatus, Need, Needs, Person, ScoreRead, ScoreSettings, Search, SearchField } from "../../../src/screen-types.ts" */
import { DATA_VERSION } from "../_data/data.js";
import { APPBOOT, AppStore } from "./store.js";
import { APPSERVICE, APPWORDS } from "./words.js";
import { TEAM } from "../_kit/alts.js";
import { O01LOGOS } from "./logos/index.js";
import { O01NEEDPPL } from "./screen-need.js";
import { O01SEQSAMPLE } from "./screen-sequences.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { answerOf } from "./read-ahead.js";
import { NOAI, UNREAD, mustRank, profileReader, verdictOf } from "./verdicts.js";
import { qsa } from "./dom.js";

/**
 * @typedef {{ mode: string, available: boolean, reason: string | null, unread?: boolean, part?: string }} ModeAnswer
 * @typedef {{ name: string, named: boolean, email: string | null, role: string | null, team: string | null, id: string | null }} SignedIn
 * @typedef {{ nm(s: unknown): string, pk(t: unknown, c: unknown): string, pairs: Set<string>, crm: Set<string>, fresh: number }} SampleNeeds
 * @typedef {{ todayAt(ago?: number | string, rank?: number): string, todayIn(ahead?: number | string): string }} Clock
 * @typedef {{ host(d: unknown): string, src(d: unknown): string, img(d: unknown, edge?: number): string, box(d: unknown): string }} CompanyIcon
 * @typedef {{ id: string, at: string, name: string }} KeptLogo
 * @typedef {{ find(id: unknown, name: unknown): KeptLogo | null, img(e: KeptLogo): string, attrs(id: unknown, name: unknown): string, url(e: KeptLogo): string, state(): string, size(): number }} KeptLogos
 * @typedef {{ state?: string, kind?: string, q?: string, page?: number, withinDays?: number }} CrmQuery
 * @typedef {{ id?: unknown, name?: unknown, ready?: unknown, real?: unknown, state?: unknown, people?: unknown, steps?: unknown }} SeqRow
 * @typedef {{ id: string | number, firstName?: string | null, lastName?: string | null, role?: string | null, managerId?: string | number | null, team?: string | number | null, me?: boolean }} TeamLine
 * @typedef {{ id: string | number, partnerId?: string | number | null, name?: string | null, members?: (string | number)[] }} TeamGroupLine
 * @typedef {{ people?: TeamLine[], teams?: TeamGroupLine[], at?: string }} TeamAnswer
 * @typedef {{ title?: string, company?: string, from?: string | number | null, to?: string | number | null, location?: string, description?: string }} CrmPosition
 * @typedef {Partial<Omit<CrmLine, "languages" | "skills">> & { languages?: (string | { name?: string, level?: string })[], skills?: unknown[], positions?: CrmPosition[], education?: { degree?: string }[], summary?: string, years_total?: number | null, overdue?: boolean }} CrmPerson
 * @typedef {{ title?: string, client?: { name?: string }, received?: string, id?: string | number, place?: string }} CrmRequestLine
 * @typedef {{ open(n: Need | null | undefined): boolean, shut(n: Partial<Need> | null | undefined): boolean, label(n: Need | null | undefined): string, tone(n: Need | null | undefined): string }} NeedShut
 */
/** @type {Clock} */
export let O01CLOCK;
/** @type {(K: App, name?: string | null, site?: string | null) => string} */
export let O01CO;
/** @type {Map<string, string>} */
export let O01FOUNDRAW;
/** @type {Map<string, string[]>} */
export let O01FOUNDRAWS;
/** @type {CompanyIcon} */
export let O01ICON;
/** @type {KeptLogos} */
export let O01KEPT;
/** @type {(K: App, n: Pick<Need, "client" | "clientId" | "domain" | "tone"> | null | undefined, size?: string) => string} */
export let O01LOGO;
/** @type {ScoreSettings} */
export let O01M;
/** @type {SignedIn} */
export let O01ME;
/** @type {ModeAnswer} */
export let O01MODE;
/** @type {NeedShut} */
export let O01NEEDSHUT;
/** @type {SampleNeeds} */
export let O01SAMPLEN;
/** @type {(s: { name?: unknown } | string | null | undefined) => unknown} */
export let O01SNAME;
/** @type {Needs} */
export let O01X;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  /* The page's mode (the agreement of the page and the server, points 5 and 6). O01MODE = { mode, available, reason, unread }.
   - The store on (no nostore=1) and a person signed in (the start read of store.js did not answer 401): mode "real", whatever the
     mode answer says. The page reads what the app's database holds; no built-in sample record anywhere, with or without CRM.
     The mode answer (GET /api/v3/crm, or the crm part of the start read) only says whether a CRM can be read: available, reason.
     When that answer fails, or the start read failed, the page stays real, draws no sample record, and unread: true makes the
     page say in one plain line that the app's data could not be read (store.js badge).
   - No person signed in (the start read answered 401): mode "real", available false, no sample record; the screens are empty.
   - nostore=1 (the seed drives, the demo address), or a start read the store cannot make: mode "sample", as before. */
  /* O01OWN(): the people document "data" came from the app's database (store.js), so its people, need and criteria are the
   database's own records and stay; only the built-in sample of the page's seed is trimmed in real mode. */
  function O01OWN() {
    const ST = AppStore;
    return !!(ST && typeof ST.fromStore === "function" && ST.fromStore("data"));
  }
  O01MODE = (() => {
    const ST = AppStore;
    if (!ST || ST.off) return { mode: "sample", available: false, reason: "store off" };
    const start = typeof ST.startStatus === "function" ? ST.startStatus() : 0;
    /** @param {unknown} available @param {string | null | undefined} reason @param {boolean} [unread] */
    const real = (available, reason, unread) => ({
      mode: "real",
      available: available === true,
      reason: reason || null,
      unread: !!unread
    });
    /* no person signed in: never the sample (no sample record, task or service name); the screens draw their empty state.
     Sending the visitor to Welcome is the first script's work (lane welcome), not this file's. */
    if (start === 401) return real(false, "no person is signed in");
    if (start !== 200)
      return real(
        false,
        "the app's data could not be read (the start read answered " + (start || "nothing") + ")",
        true
      );
    /* from here the app's own documents were read (start 200): a failing mode answer is the CRM's part only (part "crm": the line says so) */
    const crm = (/** @type {string} */ reason) => Object.assign(real(false, reason, true), { part: "crm" });
    try {
      const B = APPBOOT && APPBOOT.crm; /* the answer came with the start read of store.js (v3/boot): no request here */
      const x = B ? null : answerOf("/api/v3/crm");
      const s = B ? B.status : x.status;
      if (s !== 200) return crm("the mode question answered " + s);
      const j = B ? B.body : JSON.parse(x.responseText);
      return j && typeof j === "object" ? real(j.available, j.reason) : crm("the mode question gave no answer");
    } catch (e) {
      return crm(String((e instanceof Error && e.message) || e));
    }
  })();
  /* REAL: the kit's team (TEAM) holds placeholder members, a team lead, other teams and week figures. Trimmed in place here, before the
   screen files load (the Team screen seeds its document from it at load): the member marked me (the signed-in person the sidebar shows)
   without figures, the team lead "Not stated" and left out of the members, no other member, need or team. */
  /* REAL: the signed-in person, from the server (AppStore.me(): { userId, email } of the state route). O01ME = { name, email, role, team, id }:
   the name is read from the email until the team read of CRM names the person (O01 below); role and team stay null until then.
   The kit shows it in the sidebar ("No team yet" without a team) and everywhere it says "you" (K.H.member). */
  /* empty-states r3: the sample's own records, read here before real mode trims the kit's team below, so O01X can tell a
   sample record a store kept from a real one. A sample need is a PAIR (its title AND its client, of the SAME sample need); the sample mode moves
   two needs to another client (O01, put()), so those two pairs are named too. pairs: "title|client" of the needs; crm: of the requests. */
  O01SAMPLEN = (() => {
    const nm = (/** @type {unknown} */ s) =>
        String(s == null ? "" : s)
          .trim()
          .toLowerCase(),
      H = shared.DATA && shared.DATA.home,
      T = TEAM || {},
      C = (H && H.campaigns) || [];
    const L = [...C, ...(T.extra || []), ...(T.other || [])].filter(Boolean),
      pk = (/** @type {unknown} */ t, /** @type {unknown} */ c) => nm(t) + "|" + nm(c),
      c0 = C[0] || {},
      ve = C.find(x => x && x.need === "Validation Engineer");
    const pairs = new Set([
      ...L.map(x => pk(x.need, x.client)),
      pk("Bid Manager", c0.client),
      pk("HSE Advisor", ve?.client)
    ]);
    const crm = new Set([
      pk(c0.need, c0.client),
      pk("Bid Manager", "Grid operator"),
      pk("Project Planner", "Rail operator"),
      pk("HSE Advisor", "Construction group")
    ]);
    return { nm, pk, pairs, crm, fresh: c0.new || 5 };
  })();
  if (O01MODE.mode === "real") {
    const m = AppStore && AppStore.me && AppStore.me(),
      em = m && m.email ? String(m.email) : "";
    const nm =
      m && m.name
        ? String(m.name)
        : em
          ? em
              .split("@")[0]
              .split(/[._-]+/)
              .filter(Boolean)
              .map(w => w[0].toUpperCase() + w.slice(1))
              .join(" ")
          : m && m.userId
            ? "Signed-in person"
            : "Not signed in";
    /* the start read names the person (the name typed at sign-up) and the team; the e-mail gives a name only when it does not */
    /* the role the server holds for the person in that team: "partner" is the team lead, "member" the recruiter (the settings' words) */
    const rk = m && m.role === "partner" ? "lead" : m && m.role === "member" ? "recruiter" : null;
    O01ME = {
      name: nm,
      named: !!(m && m.name),
      email: em || null,
      role: rk && APPWORDS ? APPWORDS.role(rk) : null,
      team: m && m.team ? String(m.team) : null,
      id: null
    };
    if (shared.DATA) {
      if (!O01OWN()) shared.DATA.need = null;
      Object.assign(shared.DATA, { home: { ...(shared.DATA.home || {}), member: nm } });
    } /* no sample need: the AI panel names none */
  }
  const O01INI = (/** @type {unknown} */ n) =>
    String(n || "")
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?";
  if (O01MODE.mode === "real" && TEAM && Array.isArray(TEAM.members)) {
    const T = TEAM,
      me = T.members.find(b => b && b.me);
    T.members.length = 0;
    if (me) T.members.push({ n: O01ME.name, i: O01INI(O01ME.name), me: true, ind: [], rev: 0, rep: 0, int: 0 });
    T.name = "Your"; /* read as "Your team" until CRM names the team */
    T.partner = { n: "Not stated", i: "?", none: true };
    T.owners = (T.owners || []).map(() => [0]);
    T.extra = [];
    T.other = [];
    T.teams = [{ n: T.name, p: "Not stated", members: T.members.length, needs: 0, int: 0, mine: true }];
    if (T.week)
      T.week = { days: T.week.days, sent: T.week.days.map(() => 0), replies: T.week.days.map(() => 0), today: 0 };
  }
  /* REAL: the invented people of the data file leave before the kit reads them at its load (its AI panel draws a sample chat from them);
   a person from CRM or from People Data Labs stays. Window.O01 does the same on the same array (K.P). */
  /* They
   leave too; a real need's criteria are the ones added to the model (New need, the Criteria screen, X.addCrit), kept in spec._add. */
  if (O01MODE.mode === "real" && !O01OWN() && shared.DATA && Array.isArray(shared.DATA.criteria))
    shared.DATA.criteria.length = 0;
  O01FOUNDRAW = new Map(
    O01MODE.mode === "real" && shared.DATA && Array.isArray(shared.DATA.people)
      ? shared.DATA.people
          .filter(p => p && p.xf && p.id != null && (O01OWN() || p.pdl || p.src === "crm"))
          .map(p => [String(p.id), JSON.stringify(p)])
      : []
  );
  /* every line of a found id as read, in order (O01FOUNDRAW keeps the last line's text only): two lines of one id each keep their own text */
  O01FOUNDRAWS = new Map();
  if (O01MODE.mode === "real" && shared.DATA && Array.isArray(shared.DATA.people))
    shared.DATA.people.forEach(p => {
      if (p && p.xf && p.id != null && (O01OWN() || p.pdl || p.src === "crm")) {
        const k = String(p.id);
        let l = O01FOUNDRAWS.get(k);
        if (!l) {
          l = [];
          O01FOUNDRAWS.set(k, l);
        }
        l.push(JSON.stringify(p));
      }
    });
  if (O01MODE.mode === "real" && shared.DATA && Array.isArray(shared.DATA.people))
    shared.DATA.people.forEach(p => {
      if (p && (p.xf || O01OWN()))
        /** @type {const} */ (["positions", "languages", "skills", "education", "evaluation", "to_check"]).forEach(
          k => {
            if (!Array.isArray(p[k])) Object.assign(p, { [k]: [] });
          }
        );
    });
  /* A people document of the database that a sample-mode page saved earlier still holds the built-in sample people (ids "sample-<n>"):
   in real mode they leave too; a stored person that is not an object leaves. */
  if (O01MODE.mode === "real" && O01OWN() && shared.DATA && Array.isArray(shared.DATA.people)) {
    const PP = shared.DATA.people,
      keepP = PP.filter(p => p && typeof p === "object" && !/^sample-\d+$/.test(String(p.id)));
    PP.length = 0;
    keepP.forEach(p => PP.push(p));
  }
  if (O01MODE.mode === "real" && !O01OWN() && shared.DATA && Array.isArray(shared.DATA.people)) {
    const PP = shared.DATA.people,
      keepP = PP.filter(p => p && (p.src === "crm" || p.pdl));
    PP.length = 0;
    keepP.forEach(p => PP.push(p));
  }
  /*
   todayAt(minutesAgo, rank) "HH:MM" of now minus minutesAgo, never after now; before midnight it shows 00:00 plus rank minutes (rank keeps the
   order of several times that fall before midnight). todayIn(minutesAhead) "HH:MM" of now plus minutesAhead, at most 23:59 of today.
   A global like O01ICON: the kit object (K) is made later, by the kit's app.js, and screen files read these at their own load. */
  O01CLOCK = (() => {
    const hm = (/** @type {Date} */ t) =>
      `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
    const todayAt = (/** @type {string | number | undefined} */ ago, rank = 0) => {
      const now = new Date(),
        m = new Date(now);
      m.setHours(0, 0, 0, 0);
      let t = new Date(now.getTime() - (Number(ago) || 0) * 6e4);
      if (t < m) t = new Date(m.getTime() + (+rank || 0) * 6e4);
      return hm(t > now ? now : t);
    };
    const todayIn = (/** @type {string | number | undefined} */ ahead) => {
      const now = new Date(),
        e = new Date(now);
      e.setHours(23, 59, 0, 0);
      const t = new Date(now.getTime() + (Number(ahead) || 0) * 6e4);
      return hm(t > e ? e : t);
    };
    return { todayAt, todayIn };
  })();
  shared.O01 = K => {
    if (O01X)
      return O01X; /* one copy for every screen: a field or a criterion changed on one screen shows on the others */
    /* Kept in the database (store.js): needs, weeks, tasks, searches, crm, groups, the weights (model) and the criteria texts (spec).
     A screen changes one of them in place, then calls X.save("<name>"), for example X.save("needs"). People live in K.D: X.save("data"). */
    const ST = AppStore,
      XV = "1." + (DATA_VERSION || 1),
      /** @type {<T>(k: string, v: T) => T} */
      keep = (k, v) => ST.get("x." + k, v, XV);
    const CT = [
      "Team North",
      "Team South",
      "Team East",
      "Team West",
      "Team Central"
    ]; /* invented client teams (sample) */
    const SUB = [1, 0, 0, 0, 0];
    /* { mode: "real" } makes REAL true, with or without CRM: then no invented person, need, CRM request, client
     domain, search, task or week figure is seeded; everything starts from what the store holds (empty on the first day).
     Whether CRM can be read is a separate fact: CRM = REAL and available true; it sits on X.crm (available, reason). Only CRM lets a
     CRM data route be called. Any other answer, an error, or nostore=1: the sample mode of today. */
    const MODE =
      O01MODE; /* asked once when this file loads (above O01), so a screen file can read it at its own load */
    const REAL = MODE.mode === "real",
      CRM = REAL && MODE.available === true;
    const NOCRM = "The CRM is not connected",
      noCrmWhy = () => (REAL ? (MODE.reason ? String(MODE.reason) : NOCRM) : MODE.reason || null);
    if (REAL && !O01OWN()) {
      const keepP = K.P.filter(p => p && (p.src === "crm" || p.pdl));
      K.P.length = 0;
      keepP.forEach(p => K.P.push(p));
    } /* K.P is the kit's D.people: emptied in place of its invented people */
    /* The sample agency's own people (the seed's lines of "data": id "sample-<n>" with a roster id) and its need (marked seed "sample" by
     scripts/seed-sample.mjs) show only while the settings name the sample CRM connector. Under another CRM they are kept aside: shown in
     no list, the people written back as read at every save of "data" (SASIDE, added by the people list's toJSON), never deleted. */
    const sampleP = (/** @type {Person} */ p) =>
        !!p && /^sample-\d+$/.test(String(p.id)) && typeof p.roster === "string",
      sampleN = (/** @type {Need | null | undefined} */ n) => !!n && n.seed === "sample";
    let /** @type {boolean | null} */ otherCrm =
        null; /* asked once, only when a sample line is held: the settings' CRM connector (the app part of the start read of store.js, else GET /api/v3/boot/app, with the session) */
    const OTHERCRM = () => {
      if (otherCrm === null)
        otherCrm = (() => {
          try {
            const B = APPBOOT && APPBOOT.app,
              x = B ? null : answerOf("/api/v3/boot/app");
            const c = B ? B.connectors : x.status === 200 ? JSON.parse(x.responseText).connectors : null;
            return !!(c && c.crm && c.crm.name && c.crm.name !== "sample");
          } catch (e) {
            return false;
          }
        })();
      return otherCrm;
    };
    /** @type {Person[]} */
    const SASIDE = [];
    if (REAL && O01OWN() && K.P.some(sampleP) && OTHERCRM())
      for (let i = K.P.length - 1; i >= 0; i--) if (sampleP(K.P[i])) SASIDE.unshift(K.P.splice(i, 1)[0]);
    if (SASIDE.length)
      Object.defineProperty(K.P, "toJSON", {
        enumerable: false,
        configurable: true,
        value: function () {
          return [...this, ...SASIDE];
        }
      });
    /** @type {Need[]} */
    let needs = (REAL ? [] : K.NEEDS()).map((n, i) => ({
      ...n,
      i,
      state: n.state ?? "",
      clientTeam: CT[i % CT.length],
      submitted: SUB[i] || 0,
      last_run: (r =>
        !n.last_run
          ? "today " + O01CLOCK.todayAt(250)
          : r
            ? "today " + O01CLOCK.todayAt(660 - (+r[1] * 60 + +r[2]))
            : n.last_run)(/^today (\d{1,2}):(\d{2})$/i.exec(n.last_run || ""))
    })); /* SAMPLE: a need without a last run gets one */
    /* SAMPLE: the first and the third client get two needs each. */
    const byT = (/** @type {string} */ t) => needs.find(n => n.need === t),
      put = (/** @type {string} */ t, /** @type {string} */ client, /** @type {string} */ team) => {
        const n = byT(t);
        if (n && client) {
          n.client = client;
          n.clientTeam = team;
        }
      };
    if (needs[0]) put("Bid Manager", needs[0].client, "Team West");
    const ve = byT("Validation Engineer");
    if (ve) {
      ve.clientTeam = "Team Central";
      put("HSE Advisor", ve.client, "Team East");
    }
    const order = [...new Set(needs.map(n => n.client))];
    /* The web domain of each client, in the order of the clients. In the build it comes from the client's record in CRM, the firm's CRM. */
    const DOM = REAL ? [] : ["northvale-grid.example", "fresco-market.example", "helix-biologics.example"];
    needs = needs
      .map((n, i) => ({ n, i }))
      .sort((a, b) => order.indexOf(a.n.client) - order.indexOf(b.n.client) || a.i - b.i)
      .map(({ n }, i) => {
        const g = order.indexOf(n.client);
        return {
          ...n,
          i,
          g,
          domain: DOM[g] || "",
          week: Math.max(1, Math.round((n.found || 0) * 0.2)),
          tone: ["ink", "blue", "soft"][g % 3],
          col: ["#0078d7", "#4b5563", "#7cc4ea", "#aab2bd"][g % 4]
        };
      }); /* SAMPLE: week = people found this week */
    const SEEDN0 = needs;
    needs = keep("needs", needs);
    /* n.i is a need's place in the list (the screens refer to a need by it): a stored need written by another hand may carry none, or
     a copied one (two needs with i 0), so every need gets its own place here */
    if (Array.isArray(needs))
      needs.forEach((n, i) => {
        if (n && typeof n === "object") n.i = i;
      });
    /* They join
     the page's copy of the list only; nothing is written at load (a later save writes them, as it would the seed of an empty store). */
    if (!REAL && Array.isArray(needs) && !needs.length && SEEDN0.length) SEEDN0.forEach(n => needs.push(n));
    /* A store saved while the app ran on the sample data keeps
     the sample needs (and their tasks, searches, week figures and CRM requests) in its documents. In real mode they stay there, at their place,
     untouched, and are never listed or counted: the list every screen reads is a VIEW of the stored list (hideList) in which a hidden place reads
     as an empty slot. Array methods skip an empty slot (map, filter, forEach, reduce, some, every, flatMap, indexOf), find and findIndex skip it
     here, and X.needs[place] of a hidden place is undefined; every other place keeps its number, so every reference by place stays right. A push
     goes to the stored list, so a save writes the stored list whole: the sample records are never written away. X.count(list) counts what shows.
     A sample need is a need whose title AND client are those of one sample need, with no CRM id, that the person never changed (no people, no
     added person, no confirmation of its criteria, no person gone, no search of its own). */
    const HIDE_SAMPLE = true;
    const RAWN = needs,
      SN = O01SAMPLEN,
      nm = SN.nm,
      HID = new WeakMap();
    /* Every array an Array method makes from a view (map, slice, concat, filter,
     flatMap, flat, toSorted, toReversed, toSpliced, with, ...) comes back as a "hole view": a view whose hidden places are its empty slots. So a
     read by place still gives the record of that place, and a spread, Array.from, a Set, Math.max(...), for...of, join, entries, keys, values and at
     never meet a hidden place. A method that would read hidden places as undefined (toSorted, toReversed, toSpliced, with, sort, reverse on a
     derived list) works on the records that show. The stored list itself is never reordered or written by the view. */
    const /** @type {Set<string | symbol>} */ VMETH = new Set([
        "map",
        "slice",
        "concat",
        "filter",
        "flatMap",
        "flat",
        "fill",
        "copyWithin"
      ]),
      /** @type {Set<string | symbol>} */ VDENSE = new Set(["toSorted", "toReversed", "toSpliced", "with"]);
    /**
     * @template T
     * @param {T[]} raw @param {(item: T, i: number) => boolean} hid
     * @returns {T[]}
     */
    const hideList = (raw, hid) => {
      if (!HIDE_SAMPLE || !Array.isArray(raw)) return raw;
      const num = (/** @type {string | symbol} */ k) => typeof k === "string" && /^\d+$/.test(k),
        H = (/** @type {number} */ i) => hid(raw[i], i);
      {
        let any = false;
        for (let i = 0; i < raw.length && !any; i++) any = H(i);
        if (!any) return raw;
      } /* nothing hidden: the list itself, no view */
      const shown = () => {
        const o = [];
        for (let i = 0; i < raw.length; i++) if (i in raw && !H(i)) o.push(raw[i]);
        return o;
      };
      const px = new Proxy(raw, {
        has: (t, k) => (num(k) && H(Number(k)) ? false : Reflect.has(t, k)),
        get: (t, k, r) => {
          if (num(k)) return H(Number(k)) ? undefined : t[Number(k)];
          if (k === "find" || k === "findIndex")
            return (/** @type {(v: T, i: number, a: T[]) => unknown} */ f, /** @type {unknown} */ th) => {
              for (let i = 0; i < t.length; i++)
                if (i in t && !H(i) && f.call(th, t[i], i, r)) return k === "find" ? t[i] : i;
              return k === "find" ? undefined : -1;
            };
          if (k === "findLast" || k === "findLastIndex")
            return (/** @type {(v: T, i: number, a: T[]) => unknown} */ f, /** @type {unknown} */ th) => {
              for (let i = t.length - 1; i >= 0; i--)
                if (i in t && !H(i) && f.call(th, t[i], i, r)) return k === "findLast" ? t[i] : i;
              return k === "findLast" ? undefined : -1;
            };
          if (k === "includes") return (/** @type {T} */ v) => shown().includes(v);
          if (k === Symbol.iterator || k === "values")
            return function* () {
              for (let i = 0; i < t.length; i++) if (i in t && !H(i)) yield t[i];
            };
          if (k === "keys")
            return function* () {
              for (let i = 0; i < t.length; i++) if (i in t && !H(i)) yield i;
            };
          if (k === "entries")
            return function* () {
              for (let i = 0; i < t.length; i++) if (i in t && !H(i)) yield [i, t[i]];
            };
          if (k === "at")
            return (/** @type {number | undefined} */ i) => {
              const n = Math.trunc(Number(i) || 0);
              if (n >= 0) return n in t && !H(n) ? t[n] : undefined;
              const L = shown();
              return L[L.length + n];
            };
          if (k === "join")
            return (/** @type {string | undefined} */ sep) => shown().join(sep === undefined ? "," : sep);
          if (k === "toString" || k === "toLocaleString") return () => shown().join(",");
          if (k === "with")
            return (/** @type {number} */ p, /** @type {T} */ v) => {
              const o = [];
              for (let i = 0; i < t.length; i++) if (i in t && !H(i)) o.push(i === p ? v : t[i]);
              return o;
            }; /* with(place, record) */
          if (VDENSE.has(k)) {
            if (k === "toSorted") return (/** @type {[((a: T, b: T) => number)?]} */ ...a) => shown().toSorted(...a);
            if (k === "toReversed") return () => shown().toReversed();
            if (k === "toSpliced") return (/** @type {[number, number, ...T[]]} */ ...a) => shown().toSpliced(...a);
          }
          if ((k === "sort" || k === "reverse") && DER.has(t))
            return (/** @type {[((a: T, b: T) => number)?]} */ ...a) => {
              const L = shown()[k](...a);
              t.length = 0;
              L.forEach(x => t.push(x));
              return r;
            };
          const v = Reflect.get(t, k, r);
          if (typeof v === "function" && VMETH.has(k))
            return (/** @type {unknown[]} */ ...a) => {
              const o = v.apply(r, a);
              return Array.isArray(o) ? holes(o) : o;
            };
          return v;
        }
      });
      HID.set(px, H);
      return px;
    };
    /* a derived array: its hidden places are its empty slots (a dense one needs no view) */
    const DER = new WeakSet(),
      holes = (/** @type {unknown[]} */ o) => {
        for (let i = 0; i < o.length; i++)
          if (!(i in o)) {
            DER.add(o);
            return hideList(o, (_, j) => !(j in o));
          }
        return o;
      };
    /** @type {Search[] | null} */
    const SRAW = REAL ? ST.get("x.searches", [], XV) : null;
    const SSR = [
      {
        name: `${APPSERVICE.searchHead}, exact title`,
        src: "LinkedIn",
        ic: "linkedin",
        sched: "Every weekday at 07:00",
        found: 10,
        fresh: SN.fresh,
        state: "Scheduled"
      },
      {
        name: "CRM, people placed before",
        src: "CRM",
        ic: "database",
        sched: "Once, 1 December",
        found: 4,
        fresh: 0,
        state: "Done"
      },
      {
        name: "CRM, people placed before",
        src: "CRM",
        ic: "database",
        sched: "Once, 1 December",
        found: 4,
        fresh: 0,
        state: "Done"
      }
    ];
    const sameAs = (/** @type {Search} */ r, /** @type {Search} */ o) => {
      const a = Object.keys(r).sort(),
        b = Object.keys(o).sort(),
        R = Object.fromEntries(Object.entries(r)),
        O = Object.fromEntries(Object.entries(o));
      return JSON.stringify(a) === JSON.stringify(b) && a.every(k => JSON.stringify(R[k]) === JSON.stringify(O[k]));
    };
    const atPlace = (/** @type {unknown} */ v) =>
      v != null && v !== "" && Number.isInteger(Number(v)) ? Number(v) : null;
    const pairNeed = (/** @type {Need} */ n) => !!n && !n.boId && SN.pairs.has(SN.pk(n.need, n.client));
    const sampleSearch0 = (/** @type {Search} */ s) => !!s && atPlace(s.need) == null && SSR.some(o => sameAs(s, o));
    const changed = (/** @type {Need} */ n, /** @type {number} */ i) =>
      (Array.isArray(n.people) && n.people.length > 0) ||
      (Array.isArray(n.added) && n.added.length > 0) ||
      !!(n.critOK && n.critOK.at) ||
      (Array.isArray(n.gone) && n.gone.length > 0) ||
      (SRAW || []).some(s => s && atPlace(s.need) === i && !sampleSearch0(s));
    const HN = new Set(
      REAL && HIDE_SAMPLE
        ? needs
            .map((n, i) => ((pairNeed(n) && !changed(n, i)) || (sampleN(n) && OTHERCRM()) ? i : -1))
            .filter(i => i >= 0)
        : []
    );
    if (REAL && HN.size) needs = hideList(needs, (n, i) => HN.has(i));
    const UI = keep("ui", { open: 0 });
    const sum = (/** @type {keyof Counts} */ k) => needs.reduce((a, n) => a + (n[k] || 0), 0);
    const AWS = APPWORDS.stage; /* the stage names of the settings (ui/words.js) */
    /** @type {Needs["funnel"]} */
    const funnel = [
      [AWS(0), sum("found"), "search"],
      [AWS(1), sum("kept"), "bookmark"],
      [AWS(2), sum("contacted"), "send"],
      [AWS(3), sum("replied"), "reply"],
      [AWS(4), sum("interview"), "video"],
      [AWS(5), sum("submitted"), "file-check-2"]
    ];
    const weeks0 = {
      labels: ["13 Oct", "20 Oct", "27 Oct", "3 Nov", "10 Nov", "17 Nov", "24 Nov", "1 Dec"],
      linkedin: [3, 4, 2, 5, 4, 6, 5, 6],
      app: [1, 2, 1, 2, 1, 2, 2, 3],
      recent: 4
    };
    const weeks = REAL
      ? { labels: weeks0.labels, linkedin: weeks0.labels.map(() => 0), app: weeks0.labels.map(() => 0), recent: 0 }
      : weeks0;
    const P = K.P,
      by = (/** @type {string} */ s) => P.filter(p => K.stage(p) === s);
    const N0 = needs[0] || {};
    const tasks = REAL
      ? []
      : [
          {
            t: `Review ${N0.new || 5} new people`,
            s: N0.need || "",
            due: "Today",
            tone: "info",
            ic: "sparkles",
            go: "o01-people"
          },
          ...(by(APPWORDS.KEY.replied)[0]
            ? [
                {
                  t: `Reply to ${K.first(by(APPWORDS.KEY.replied)[0])}`,
                  s: `${AWS(3)} yesterday on ${APPSERVICE.network}`,
                  due: "Today",
                  tone: "warn",
                  ic: "reply",
                  go: "o01-inbox"
                }
              ]
            : []),
          {
            t: "Send 2 profiles to the client",
            s: N0.need || "",
            due: N0.closes || "11 December",
            tone: "mute",
            ic: "file-check-2",
            go: "o01-need"
          },
          {
            t: `Sign in again to ${APPSERVICE.search}`,
            s: "Connections",
            due: "Blocked",
            tone: "bad",
            ic: "plug",
            go: "o01-connections"
          }
        ];
    const searches = REAL
      ? []
      : [
          {
            name: `${APPSERVICE.searchHead}, exact title`,
            src: "LinkedIn",
            ic: "linkedin",
            sched: "Every weekday at 07:00",
            found: 10,
            fresh: N0.new || 5,
            state: "Scheduled"
          },
          {
            name: "CRM, people placed before",
            src: "CRM",
            ic: "database",
            sched: "Once, 1 December",
            found: 4,
            fresh: 0,
            state: "Done"
          }
        ];
    const crm = REAL
      ? []
      : [
          { t: N0.need || "", c: N0.client || "", d: "Received 1 December", on: true },
          { t: "Bid Manager", c: "Grid operator", d: "Received 24 November" },
          { t: "Project Planner", c: "Rail operator", d: "Received 19 November" },
          { t: "HSE Advisor", c: "Construction group", d: "Received 17 November" }
        ];
    /* It would be good to have that").
     sec: the section of the field. kind: values to include or leave out (default), "range", "options", "toggles", "bool".
     Field names: research/field/li-product.md and the list of the earlier criteria drawing. SAMPLE: every value, count and share. */
    const groups = [
      {
        id: "titles",
        sec: "main",
        l: "Job titles",
        ic: "briefcase",
        inc: ["Contract manager", "Claim manager", "Contract & claim manager"],
        exc: ["Account manager"],
        sug: ["Contract engineer", "Claims lead", "Contract administrator", "Commercial manager"],
        opt: ["Current title", "Current or past title", "Past title"],
        note: "A job title matches profiles written in any language."
      },
      {
        id: "loc",
        sec: "main",
        l: "Locations",
        ic: "map-pin",
        inc: ["Belgium"],
        exc: [],
        sug: ["Brussels", "Antwerp", "Ghent", "Liège", "Luxembourg"],
        opt: ["Lives there", "Lives there or open to move"],
        note: `On ${APPSERVICE.search} a city includes about 160 km around it.`
      },
      {
        id: "skills",
        sec: "main",
        l: "Skills and assessments",
        ic: "wrench",
        inc: ["FIDIC", "Claims"],
        exc: [],
        pin: ["FIDIC"],
        sug: ["NEC contracts", "Primavera", "Negotiation", "Public procurement"],
        opt: ["Any of these", "All of these"],
        note: "A skill matches profiles written in any language."
      },
      {
        id: "comp",
        sec: "main",
        l: "Companies",
        ic: "building-2",
        inc: [],
        exc: [],
        sug: ["Engineering firms in Belgium", "Grid operators", "Rail operators"],
        opt: ["Current", "Past", "Current or past"],
        ask: true
      },
      {
        id: "years",
        sec: "main",
        l: "Years of experience",
        ic: "clock",
        kind: "range",
        min: 0,
        max: 30,
        unit: "years",
        more: "or more",
        range: [5, 15],
        inc: ["5 to 15 years"],
        exc: [],
        hist: [2, 5, 9, 13, 15, 14, 12, 10, 8, 6, 5, 4, 3, 2, 2],
        presets: [
          [0, 2],
          [3, 5],
          [5, 10],
          [10, 15],
          [15, 30]
        ]
      },
      {
        id: "ind",
        sec: "main",
        l: "Industries",
        ic: "factory",
        inc: ["Utilities", "Civil engineering", "Rail"],
        exc: [],
        sug: ["Construction", "Oil and gas", "Renewables"],
        opt: ["Current company", "Any past company"]
      },
      {
        id: "key",
        sec: "main",
        l: "Keywords",
        ic: "text-search",
        kind: "bool",
        expr: '("contract management" OR claims) AND (EPC OR "civil works")',
        inc: ["contract management OR claims", "EPC OR civil works"],
        exc: [],
        sug: ['"variation order"', '"public procurement"', "tender"],
        note: "A keyword matches only the words typed. Write each term in French, Dutch and English."
      },
      {
        id: "level",
        sec: "cand",
        l: "Seniority",
        ic: "signal",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["Entry", 14],
          ["Senior", 38],
          ["Manager", 24],
          ["Director", 11],
          ["VP", 4],
          ["CXO", 2],
          ["Partner", 3],
          ["Owner", 4]
        ]
      },
      {
        id: "func",
        sec: "cand",
        l: "Function",
        ic: "shapes",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["Engineering", 31],
          ["Legal", 12],
          ["Purchasing", 14],
          ["Project management", 22],
          ["Operations", 9],
          ["Finance", 5],
          ["Business development", 4],
          ["Consulting", 3]
        ]
      },
      {
        id: "yrsco",
        sec: "cand",
        l: "Years in current company",
        ic: "building",
        kind: "range",
        min: 0,
        max: 20,
        unit: "years",
        more: "or more",
        range: null,
        inc: [],
        exc: [],
        hist: [14, 18, 15, 11, 8, 6, 4, 3, 2, 2],
        presets: [
          [0, 1],
          [1, 3],
          [3, 5],
          [5, 10],
          [10, 20]
        ]
      },
      {
        id: "yrspos",
        sec: "cand",
        l: "Years in current position",
        ic: "timer",
        kind: "range",
        min: 0,
        max: 20,
        unit: "years",
        more: "or more",
        range: null,
        inc: [],
        exc: [],
        hist: [19, 21, 14, 9, 6, 4, 3, 2, 1, 1],
        presets: [
          [0, 1],
          [1, 3],
          [3, 5],
          [5, 10],
          [10, 20]
        ]
      },
      {
        id: "lang",
        sec: "cand",
        l: "Spoken languages",
        ic: "languages",
        inc: ["French", "Dutch"],
        exc: [],
        sug: ["English", "German"],
        opt: ["Any of these", "All of these"]
      },
      {
        id: "plang",
        sec: "cand",
        l: "Profile languages",
        ic: "globe",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["English", 58],
          ["French", 24],
          ["Dutch", 21],
          ["German", 3]
        ]
      },
      {
        id: "emp",
        sec: "cand",
        l: "Employment type",
        ic: "file-signature",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["Full-time", 71],
          ["Contract", 12],
          ["Self-employed", 9],
          ["Part-time", 5],
          ["Internship", 3]
        ]
      },
      {
        id: "work",
        sec: "cand",
        l: "Workplace types",
        ic: "house",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["On-site", 46],
          ["Hybrid", 41],
          ["Remote", 13]
        ]
      },
      {
        id: "zip",
        sec: "cand",
        l: "Postal code",
        ic: "mailbox",
        inc: [],
        exc: [],
        sug: ["1000 Brussels", "2000 Antwerp", "9000 Ghent", "4000 Liège"],
        opt: ["Within 40 km", "Within 80 km", "Within 160 km"]
      },
      {
        id: "pastco",
        sec: "co",
        l: "Past companies",
        ic: "history",
        inc: [],
        exc: [],
        sug: ["Grid operators", "Rail operators", "Large contractors"],
        opt: ["Any of these"],
        ask: true
      },
      {
        id: "csize",
        sec: "co",
        l: "Company sizes",
        ic: "users",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["1 to 10", 4],
          ["11 to 50", 8],
          ["51 to 200", 13],
          ["201 to 500", 12],
          ["501 to 1,000", 11],
          ["1,001 to 5,000", 21],
          ["5,001 to 10,000", 12],
          ["10,001 or more", 19]
        ]
      },
      {
        id: "ctype",
        sec: "co",
        l: "Company types",
        ic: "landmark",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["Public company", 27],
          ["Privately held", 44],
          ["Government agency", 12],
          ["Partnership", 6],
          ["Self-employed", 8],
          ["Non-profit", 3]
        ]
      },
      {
        id: "school",
        sec: "edu",
        l: "Schools",
        ic: "school",
        inc: [],
        exc: [],
        sug: ["KU Leuven", "UCLouvain", "Ghent University", "ULB", "VUB"],
        opt: ["Any of these"]
      },
      {
        id: "degree",
        sec: "edu",
        l: "Degrees",
        ic: "graduation-cap",
        inc: [],
        exc: [],
        sug: ["Master", "Bachelor", "Doctorate", "MBA"],
        opt: ["Any of these"]
      },
      {
        id: "field",
        sec: "edu",
        l: "Fields of study",
        ic: "book-open",
        inc: [],
        exc: [],
        sug: ["Civil engineering", "Law", "Business engineering", "Construction management"],
        opt: ["Any of these"]
      },
      {
        id: "grad",
        sec: "edu",
        l: "Year of graduation",
        ic: "calendar",
        kind: "range",
        min: 1985,
        max: 2025,
        unit: "",
        more: "or later",
        range: null,
        inc: [],
        exc: [],
        hist: [2, 3, 5, 7, 9, 12, 14, 13, 10, 6],
        presets: [
          [1995, 2005],
          [2005, 2015],
          [2015, 2025]
        ]
      },
      {
        id: "spot",
        sec: "spot",
        l: "Spotlights",
        ic: "zap",
        kind: "toggles",
        inc: [],
        exc: [],
        opts: [
          ["Open to work", "The person says so on the profile", 11],
          ["More likely to respond", `Active in ${APPSERVICE.search} in the last weeks`, 34],
          ["Past applicants", "Applied to a job of the firm before", 2]
        ]
      },
      {
        id: "net",
        sec: "act",
        l: "Network relationships",
        ic: "share-2",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["1st connections", 3],
          ["2nd connections", 41],
          ["Group members", 7],
          ["3rd and everyone else", 49]
        ]
      },
      {
        id: "ract",
        sec: "act",
        l: "Recruiting activity",
        ic: "activity",
        kind: "options",
        inc: [],
        exc: [],
        opts: [
          ["Has messages", 6],
          ["Is in a project", 9],
          ["Has notes", 4],
          ["Has tags", 3],
          ["Has a review", 2],
          ["Has a CV", 5]
        ],
        opt: ["With", "Without"]
      },
      {
        id: "seen",
        sec: "act",
        l: "Hide previously viewed",
        ic: "eye-off",
        kind: "options",
        one: true,
        inc: [],
        exc: [],
        opts: [
          ["In the last day", 2],
          ["In the last 7 days", 6],
          ["In the last 30 days", 14],
          ["In the last 90 days", 23]
        ]
      },
      {
        id: "rules",
        sec: "firm",
        l: "Rules of contact",
        ic: "shield",
        inc: [],
        exc: ["Works at the client", "Contacted in the last 90 days"],
        sug: ["Works at a partner firm"],
        opt: ["The firm's rules"]
      }
    ];
    const G0 =
      JSON.stringify(
        groups
      ); /* need-search-own r12: the fields as written above, before a person changed any (a seed need's own copy starts from them) */
    /*
     A scored criterion has a definition and a weight; points = weight x what the AI found (0 to 10, READ below) / 10; the score of a
     person is the sum, 0 to 100. */
    const MS = (O01M = O01M || keep("model", { neutral: 3, w: { c3: 40, c4: 25, i1: 35 }, from: "team" }));
    /* what each scored criterion of the sample need means, and the edits made on Criteria (spec); keys: read by a tab still open on the
     version before, which stops without it */
    /** @type {CritSpec} */
    const SPEC = keep("spec", {
      c3: {
        type: "Experience",
        ic: "hard-hat",
        def: "Years of work on infrastructure projects: rail, road, energy grid, water or large buildings.",
        keys: []
      },
      c4: {
        type: "Languages",
        ic: "languages",
        def: "Works in French and in Dutch with site teams and with the client."
      },
      i1: {
        type: "Intrinsic",
        ic: "handshake",
        name: "Negotiation",
        inferred: true,
        def: "Holds a position against a contractor or a client and reaches a settlement.",
        keys: []
      }
    });
    /** the texts of a criterion in the spec (the lists kept under an underscore are not criteria) */
    const specOf = (/** @type {string} */ id) => {
      const e = SPEC[id];
      return Array.isArray(e) ? undefined : e;
    };
    /** @type {Criterion[]} */
    const crit = [
      ...(K.D.criteria || []).map(c =>
        c.kind === "must"
          ? {
              id: c.id,
              must: true,
              name: c.short,
              def: c.label,
              type: c.factor,
              ic: c.factor === "Studies" ? "graduation-cap" : "briefcase"
            }
          : { id: c.id, name: c.short, def: "", type: "", ic: "", ...specOf(c.id) }
      ),
      ...(REAL ? [] : [{ id: "i1", name: "", def: "", type: "", ic: "", ...specOf("i1") }])
    ]; /* REAL: no sample intrinsic either */
    const scored = crit.filter(c => !c.must),
      musts = crit.filter(c => c.must);
    /* The sample need owns the sample's five. A need with none has none."):
     every criterion lives once in POOL (by id; ids never repeat across needs). A need's state is { ids, so, S }: the ids of its criteria, the
     order of its scored ones, and its S (weights w, neutral, from). The sample need (and a seed need the page already gave the sample's
     criteria: people found or listed) shares the sample state, kept in "model" (MS.ids, MS.so). Any other need keeps its own state on its
     record (n.cr, saved with "needs"). The model a screen reads (X.model, a getter) is the open need's: crit, scored and musts are refilled
     in place, S is swapped, and every score is computed again when the open need changes. */
    const POOL = new Map(crit.map(c => [c.id, c])),
      SEED0 = REAL ? 0 : K.NEEDS().length;
    if (!Array.isArray(MS.ids)) MS.ids = REAL ? [] : crit.map(c => c.id);
    const SAM = {
      get ids() {
        return MS.ids;
      },
      set ids(v) {
        MS.ids = v;
      },
      get so() {
        return MS.so;
      },
      set so(v) {
        MS.so = v;
      },
      get S() {
        return MS;
      }
    };
    const legacyCrit = (/** @type {Need} */ n) =>
      !REAL &&
      !!n &&
      n.i < SEED0 &&
      (n.i === 0 || (Number(n.found) || 0) > 0 || (Array.isArray(n.people) && n.people.length > 0));
    const NOST = { ids: [], so: [], S: { w: {}, neutral: 3, from: "hand" } }; /* real mode with no need: nothing */
    const stateOf = (/** @type {Need} */ n) => {
      if (!n) return REAL ? NOST : SAM;
      if (legacyCrit(n) && !n.cr) return SAM;
      if (!n.cr || typeof n.cr !== "object")
        n.cr = { ids: [], so: [], S: { w: {}, neutral: MS.neutral != null ? MS.neutral : 3, from: "hand" } };
      if (!Array.isArray(n.cr.ids)) n.cr.ids = [];
      if (!n.cr.S || typeof n.cr.S !== "object") n.cr.S = { w: {}, neutral: 3, from: "hand" };
      if (!n.cr.S.w) n.cr.S.w = {};
      return n.cr;
    };
    let /** @type {{ ids: string[] | undefined; so: string[] | undefined; readonly S: ScoreSettings; } | null} */ CUR =
        null,
      SS = MS;
    const critBack = () => {
      if (!CUR) return;
      crit.forEach(c => POOL.set(c.id, c));
      const wait = (CUR.ids || []).filter(id => !POOL.has(id));
      CUR.ids = [...crit.map(c => c.id), ...wait];
      CUR.so = scored.map(c => c.id);
    };
    const critFill = (
      /** @type {{ ids: string[] | undefined; so: string[] | undefined; readonly S: ScoreSettings; }} */ st
    ) => {
      const cs = (st.ids || []).filter(id => POOL.has(id)).flatMap(id => POOL.get(id) ?? []),
        so = Array.isArray(st.so) ? st.so : [],
        at = (/** @type {Criterion} */ c) => {
          const i = so.indexOf(c.id);
          return i < 0 ? 1e6 + cs.indexOf(c) : i;
        };
      crit.splice(0, crit.length, ...cs);
      musts.splice(0, musts.length, ...cs.filter(c => c.must));
      scored.splice(0, scored.length, ...cs.filter(c => !c.must).sort((a, b) => at(a) - at(b)));
      SS = st.S;
    };
    /* ---- the AI's reading of a person against the open need's criteria (verdicts.js), the only source of a score.
     The sample need's invented people carry their verdicts in their own record (evaluation) and are never read. A person of the need
     with no reading of these criteria yet is asked for in the background once the criteria are confirmed (askFor): never everyone the page
     holds, only who is in the need, or whom a screen names (X.judge). A screen learns of a new reading by "app:readings" ({ id }). */
    const needKey = (/** @type {Need} */ n) => `${(n && (n.need || n.title)) || "need"}|${(n && n.client) || ""}`;
    const openNeed = () => needs[UI.open] || needs.find(() => true);
    const noAi = APPBOOT?.app?.connectors?.["ai-steps"]?.sample === true;
    const verdict = (/** @type {Person} */ p, /** @type {Criterion} */ c) => {
      const own = (p.evaluation || []).find(e => e.criterion === c.id); /* a criterion id is used by one need only */
      return own ? { status: own.status, ev: own.evidence } : verdictOf(p, needKey(openNeed()), crit, c.id);
    };
    const reader = profileReader({
      ask: body => ST.ai("score-person", body),
      read: (/** @type {Person} */ p) => {
        model.decide(p);
        ST.save(K.P.includes(p) ? "data" : "x.searches");
        window.dispatchEvent(new CustomEvent("app:readings", { detail: { id: p.id } }));
      }
    });
    const readPeople = (/** @type {Person[]} */ ps, n = openNeed()) =>
      ST.off || noAi || n !== openNeed() || !O01X?.critOK?.(n)
        ? Promise.resolve()
        : reader(
            ps.filter(p => p?.id && crit.some(c => !verdict(p, c))),
            { key: needKey(n), title: n.need || "" },
            crit
          );
    const WAIT = new Set();
    /* a person drawn with no score: read when they are in the need */
    const askFor = (/** @type {Person} */ p) => {
      if (!WAIT.size)
        setTimeout(() => {
          const mine = new Set(O01NEEDPPL?.of(openNeed())?.people);
          readPeople([...WAIT].filter(q => mine.has(q)));
          WAIT.clear();
        }, 0);
      WAIT.add(p);
    };
    const rankOfMusts = (/** @type {Person} */ p) => (p ? mustRank(musts.map(c => verdict(p, c)?.status)) : 0);
    const READ = { met: 10, probable: 7, not_stated: null, not_met: 0 };
    /** @param {Person} p @param {Criterion} c @returns {ScoreRead} */
    const read = (p, c) => {
      const e = verdict(p, c);
      if (!e)
        return {
          v: 0,
          sure: 0,
          status: "not_stated",
          ev: noAi ? "Not read: connect an AI on Connections." : "Not read yet: the AI reads each person of the need.",
          computed: true,
          pending: true
        };
      const v = READ[e.status];
      return {
        v: v ?? 0,
        sure: v == null ? 0 : 1,
        status: e.status,
        ev: e.ev || "The profile says nothing on this point.",
        computed: true,
        r: { parts: [{ kind: "read", why: e.ev }] }
      };
    };
    const cnts = (/** @type {Person} */ p, /** @type {Criterion} */ c, n = SS.neutral) => {
      const r = read(p, c);
      return r.sure * r.v + (1 - r.sure) * n;
    };
    const pts = (/** @type {Person} */ p, /** @type {Criterion} */ c, w = SS.w, n = SS.neutral) =>
      (w[c.id] * cnts(p, c, n)) / 10;
    /* null (no score) until the AI has read the person */
    const score = (/** @type {Person} */ p, w = SS.w, n = SS.neutral) => {
      if (crit.some(c => !verdict(p, c))) return null;
      const all = scored.reduce((a, c) => a + (w[c.id] || 0), 0);
      return all ? Math.round((scored.reduce((a, c) => a + pts(p, c, w, n), 0) * 100) / all) : 0;
    };
    const apply = () =>
      K.P.forEach(p => {
        p.score = score(p);
      });
    apply();
    const model = {
      S: MS,
      crit,
      scored,
      musts,
      read,
      counts: cnts,
      pts,
      score,
      apply,
      /* the decision for one person: sets and returns the score; the musts are read with model.read(p, c) */
      mustRank: rankOfMusts,
      decide: (/** @type {Person} */ p) => {
        p.score = score(p);
        p.gate = musts.every(c => read(p, c).status !== "not_met");
        return p;
      }
    };
    /* empty-states r3: the sample's tasks, searches, week figures and CRM requests, hidden the same way (read only, never written) */
    const titleShown = (/** @type {unknown} */ t) => needs.some(n => nm(n.need) === nm(t));
    const hideTasks = (/** @type {Needs["tasks"]} */ L) =>
      !REAL || !HIDE_SAMPLE
        ? L
        : hideList(
            L,
            t =>
              !!t &&
              (([...HN].some(i => nm(RAWN[i].need) === nm(t.s)) && !titleShown(t.s)) ||
                (nm(t.t) === nm(`Sign in again to ${APPSERVICE.search}`) && nm(t.s) === "connections") ||
                nm(t.s) === "replied yesterday on linkedin" ||
                nm(t.s) === nm(`${AWS(3)} yesterday on ${APPSERVICE.network}`))
          );
    const hideSearches = (/** @type {Search[]} */ L) =>
      !REAL || !HIDE_SAMPLE ? L : hideList(L, s => !!s && (HN.has(atPlace(s.need) ?? -1) || sampleSearch0(s)));
    const hideCrm = (/** @type {Needs["crm"][number][]} */ L) =>
      !REAL || !HIDE_SAMPLE ? L : hideList(L, b => !!b && !b.id && SN.crm.has(SN.pk(b.t, b.c)));
    const hideWeeks = (/** @type {Needs["weeks"]} */ W) =>
      !REAL ||
      !HIDE_SAMPLE ||
      !W ||
      JSON.stringify(W.linkedin) !== JSON.stringify(weeks0.linkedin) ||
      JSON.stringify(W.app) !== JSON.stringify(weeks0.app)
        ? W
        : new Proxy(W, {
            get: (t, k, r) =>
              k === "linkedin" || k === "app" ? t[k].map(() => 0) : k === "recent" ? 0 : Reflect.get(t, k, r)
          });
    /* ---- CRM (docs/CRM-MAP.md sections 3 and 4): read-only routes; each helper resolves to the contract's answer or { available: false, reason },
     never an invented value. In sample mode and with nostore=1 no helper calls: it resolves { available: false, reason }. */
    const off = (/** @type {string | null} */ why) => Promise.resolve({ available: false, reason: why });
    const call = async (/** @type {string} */ method, /** @type {string} */ route, /** @type {object} */ body = {}) => {
      if (!ST || ST.off) return off("store off");
      if (!REAL) return off("sample mode: the CRM is not read");
      if (!CRM) return off(noCrmWhy());
      try {
        const r = await fetch(
          "/api/v3/crm/" + route,
          method === "GET"
            ? { method }
            : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) }
        );
        let j = null;
        try {
          j = await r.json();
        } catch (e) {
          /* no JSON body */
        }
        if (!r.ok)
          return {
            available: false,
            reason: (j && j.error && (j.error.message || j.error.code)) || "The CRM did not answer (" + r.status + ")"
          };
        if (!j || typeof j !== "object") return { available: false, reason: "The CRM did not answer" };
        if (j.available === false) return { available: false, reason: String(j.reason || "The CRM did not answer") };
        return j;
      } catch (e) {
        return { available: false, reason: "The CRM did not answer" };
      }
    };
    const q = (/** @type {unknown} */ id) => "?id=" + encodeURIComponent(String(id || ""));
    const yr = (/** @type {unknown} */ v) => {
      if (v == null || v === "") return null;
      if (typeof v === "number") return v;
      const m = String(v).match(/\d{4}/);
      return m ? +m[0] : null;
    };
    const day = (/** @type {string | number | Date | null | undefined} */ d) => {
      const t = d ? new Date(d) : null;
      return t && !isNaN(t.getTime()) ? t.toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : null;
    };
    /* the contract's Person (or PersonLine) to the people shape the screens read; a missing value stays null or [] */
    /** @param {CrmPerson} b */
    const toPerson = b => {
      b = b || {};
      const pos = (b.positions || []).filter(Boolean).map(x => ({
        title: x.title || null,
        company: x.company || "",
        from: yr(x.from),
        to: x.to == null || x.to === "" ? "now" : yr(x.to),
        location: x.location || "",
        description: x.description || ""
      }));
      const name = b.name || "",
        parts = String(name || "")
          .trim()
          .split(/\s+/)
          .filter(Boolean),
        title = (pos[0] && pos[0].title) || b.title || null;
      return {
        id: b.id || "",
        name,
        short: b.short || name,
        initials: parts.length
          ? (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
          : "",
        headline: b.title || "",
        current: title ? title + (pos[0] && pos[0].company ? " at " + pos[0].company : "") : "",
        location: [b.city, b.country].filter(Boolean).join(", "),
        years_total: b.years_total != null ? b.years_total : null,
        positions: pos,
        education: (b.education || [])
          .filter(Boolean)
          .map(e => ({ degree: e.degree || "", school: "", from: null, to: null })),
        skills: (b.skills || []).filter(Boolean).map(String),
        languages: (b.languages || [])
          .filter(Boolean)
          .map(l => (typeof l === "string" ? { name: l } : { name: l.name || "", level: l.level || undefined })),
        certifications: [],
        linkedin: b.linkedin || "",
        linkedinFrom: b.linkedinFrom || null,
        summary: b.summary || "",
        picture: null,
        img: null,
        open_to_work: null,
        evaluation: [],
        to_check: [],
        reason: "",
        score: null,
        rank: null,
        stage: null,
        kept: false,
        src: "crm",
        bo: {
          id: b.id || null,
          kind: b.kind || null,
          state: b.state || null,
          since: b.since || null,
          owner: b.owner || null,
          availability: b.availability != null ? b.availability : null,
          overdue: b.overdue === true,
          doNotContact: b.doNotContact === true
        }
      }; /* overdue: the server's flag, the availability date is past (CRM may not be up to date) */
    };
    /* adds a CRM person to Moonshine, saved with the people ("data"); the same CRM id twice gives one person (updated in place) */
    const add = (/** @type {CrmPerson} */ b) => {
      const n = toPerson(b);
      if (!n.bo.id) return null;
      const had = K.P.find(p => p && p.bo && p.bo.id === n.bo.id);
      if (had) {
        const keepApp = { stage: had.stage, kept: had.kept, verdicts: had.verdicts };
        Object.assign(had, n, Object.fromEntries(Object.entries(keepApp).filter(([, v]) => v !== undefined)));
      } else K.P.push(n);
      const p = had || n;
      model.decide(p);
      ST.save("data");
      return p;
    };
    /* an open CRM request in the shape the screens list today ({ t, c, d, on }), plus its id and place */
    const asRequest = (/** @type {CrmRequestLine | null | undefined} */ l) => {
      l = l || {};
      const d = day(l.received);
      return {
        t: l.title || "",
        c: (l.client && l.client.name) || "",
        d: d ? "Received " + d : "",
        on: false,
        id: l.id || null,
        place: l.place || null
      };
    };
    /* X.crm stays the list of open CRM requests the screens read (empty in real mode); these helpers hang on it */
    const crmApi = {
      available: CRM,
      mode: MODE.mode || "sample",
      reason: CRM ? null : noCrmWhy(),
      needs: (/** @type {CrmQuery} */ a = {}) =>
        call("POST", "needs", { state: a.state || "open", q: a.q || "", page: a.page || 1 }),
      need: (/** @type {unknown} */ id) => call("GET", "need" + q(id)),
      people: (/** @type {CrmQuery} */ a = {}) =>
        call("POST", "people", { kind: a.kind || "candidates", q: a.q || "", page: a.page || 1 }),
      person: (/** @type {unknown} */ id) => call("GET", "person" + q(id)),
      history: (/** @type {unknown} */ id) => call("GET", "history" + q(id)),
      clients: (/** @type {CrmQuery} */ a = {}) => call("POST", "clients", { q: a.q || "", page: a.page || 1 }),
      toPerson,
      add,
      asRequest,
      team: () => call("GET", "team")
    };
    /** @satisfies {Partial<Needs>} the first part of X; the rest of this function adds the other members before it returns */
    const start = {
      needs,
      open: needs[UI.open] || needs[needs.findIndex(() => true)],
      ui: UI,
      funnel,
      weeks: hideWeeks(keep("weeks", weeks)),
      tasks: hideTasks(keep("tasks", tasks)),
      searches: hideSearches(keep("searches", searches)),
      crm: Object.assign(hideCrm(keep("crm", crm)), crmApi),
      groups: keep("groups", groups),
      sum,
      spec: SPEC,
      save: k => {
        if (k === "model" || k === "spec") {
          critBack();
          if (CUR !== SAM && CUR !== NOST) ST.save("x.needs");
        }
        if (k === "groups" && sgOwn(sgOwner()))
          return ST.save("x.needs"); /* r12: a need's own search criteria are kept with the need */
        ST.save(k === "data" ? "data" : "x." + k);
      },
      /* X.judge(people, need): the AI reads these people against the need's criteria (default: the open need); resolves when it is done */
      judge: (ps, n) => readPeople(ps || [], n)
    };
    O01X = Object.assign(Object.create(Object.prototype), start);
    const X = O01X;
    const critUse = (/** @type {Need} */ n) => {
      const st = stateOf(n);
      if (st === CUR) return;
      critBack();
      CUR = st;
      critFill(st);
      model.S = st.S;
      apply();
    };
    Object.defineProperty(X, "model", {
      enumerable: true,
      configurable: true,
      get() {
        critUse(X.open);
        return model;
      }
    });
    critUse(X.open);
    /*
     The fields of the manual search (their structure, lists and labels) live once in the general set GA ("groups", what New search opened with no
     need shows). The values a person sets on a field (GV) belong to one owner: the general set, the sample need (it shares the general set, as on a
     fresh page), or a need, on its record (n.sg = { <field id>: { inc, exc, range, ... } }, saved with "needs"). A seed need with people in sample
     mode starts from the fields as written (G0); any other need starts with none. X.groups is the owner's set of the screen in view: New search
     reads X.sgFor (the need it was opened for, or null), the need page and the criteria page the open need, any other screen the general set. */
    const GA = X.groups,
      GV = /** @type {const} */ (["inc", "exc", "range", "expr", "pin", "oi", "prof"]),
      /** @type {WeakMap<Need, SearchField[]>} */ GC = new WeakMap();
    const sgShared = (/** @type {Need | null} */ n) => !n || (!REAL && n.i === 0);
    /** @param {Need | null} n @returns {n is Need} */
    const sgOwn = n => !!n && !sgShared(n);
    const sgOf = (/** @type {Need} */ n) => {
      if (n.sg && typeof n.sg === "object" && !Array.isArray(n.sg)) return n.sg;
      const seed =
        !REAL && n.i < SEED0 && ((Number(n.found) || 0) > 0 || (Array.isArray(n.people) && n.people.length > 0));
      n.sg = {};
      const sg = n.sg;
      if (seed)
        JSON.parse(G0).forEach((/** @type {SearchField} */ g) => {
          const /** @type {Partial<SearchField>} */ v = {};
          GV.forEach(k => {
            if (k in g) Object.assign(v, { [k]: g[k] });
          });
          sg[g.id] = v;
        });
      return sg;
    };
    const groupsOf = (/** @type {Need | null} */ n) => {
      if (!sgOwn(n)) return GA;
      let a = GC.get(n);
      if (a) return a;
      a = GA.map(g => {
        const o = Object.create(g);
        GV.forEach(k =>
          Object.defineProperty(o, k, {
            enumerable: true,
            configurable: true,
            get() {
              const s = sgOf(n),
                v = s[g.id];
              if (v && k in v) return v[k];
              if (k === "inc" || k === "exc") return ((s[g.id] = v || {})[k] = []);
              return k === "range" ? null : k === "expr" || k === "pin" ? undefined : g[k];
            },
            set(x) {
              const s = sgOf(n);
              (s[g.id] = s[g.id] || {})[k] = x;
            }
          })
        );
        return o;
      });
      GC.set(n, a);
      return a;
    };
    const sgOwner = () => {
      const v = APP && APP.S ? APP.S.view : "";
      return v === "o01-search" ? X.sgFor || null : v === "o01-need" || v === "o01-criteria" ? X.open || null : null;
    };
    Object.defineProperty(X, "groups", { enumerable: true, configurable: true, get: () => groupsOf(sgOwner()) });
    X.groupsGen = GA;
    X.groupsOf = n => groupsOf(n);
    X.sgFor = null;
    /* A list stored without them gets them here, at load,
     in real mode with the store on, in this page only: the load writes nothing (a write from this read could put back an older list over a save
     of the page before, still on its way). The uids leave with the next save of the list. When that save meets another page's uids for the same
     list, the x.needs rule (screen-need.js placesRule) takes the stored ones (X.uidNew: the uids given here) */
    X.uidNew = new Set();
    if (REAL && ST && !ST.off && ST.NID && typeof ST.uid === "function") {
      const raw = ST.get("x.needs"),
        F = ST.NID;
      if (Array.isArray(raw))
        raw.forEach(n => {
          if (n && typeof n === "object" && n[F] == null) {
            n[F] = ST.uid();
            X.uidNew.add(n[F]);
            if (typeof ST.fresh === "function") ST.fresh().add(n[F]);
          }
        });
    }
    /* X.critOf(n): the criteria of any need, without opening it. X.critNewId(): an id no need uses. X.critAdded(): every criterion a person
     added that a need still holds (what spec._add keeps). X.critSample(): the open need shares the sample's criteria. */
    X.critOf = n => {
      const st = n === X.open ? (critUse(n), CUR) : stateOf(n);
      if (st === CUR) critBack();
      return (st?.ids || []).filter(id => POOL.has(id)).flatMap(id => POOL.get(id) ?? []);
    };
    X.critNewId = () => {
      let k = 1;
      while (POOL.has("n" + k) || (Array.isArray(SPEC._add) && SPEC._add.some(o => o && o.id === "n" + k))) k++;
      return "n" + k;
    };
    X.critPool = c => {
      if (c && c.id && !POOL.has(c.id)) POOL.set(c.id, c);
      return c && POOL.get(c.id);
    };
    X.critAdded = () => {
      critBack();
      const held = new Set([...(MS.ids || []), ...needs.flatMap(n => (n && n.cr && n.cr.ids) || [])]);
      return [...POOL.values()].filter(c => c.isNew && held.has(c.id));
    };
    X.critSample = () => {
      critUse(X.open);
      return CUR === SAM;
    };
    X.critReload = () => {
      CUR = null;
      critUse(X.open);
    };
    X.critTaken = id => POOL.has(id) || (Array.isArray(SPEC._add) && SPEC._add.some(o => o && o.id === id));
    /* A need shows a score and criterion answers only after the member
     confirmed its assessment criteria. A confirmation is { at, by }, kept on the search (s.ok) or on the need (n.critOK).
     SAMPLE: the needs and the searches of the seed count as confirmed on 1 December. One made on the screen starts unconfirmed.
       X.critOK(n)            the confirmation of the assessment criteria of a need (default: the open need), or null
       X.confirmCrit(n)       the member confirms them now; saved with the needs
       X.searchOK(s)          the confirmation of the criteria of a search, or null
       X.confirmSearch(s, n)  the member confirms them now; saved with the searches
       X.scoreOf(p, n)        the score of a person in a need, or null while the criteria of the need are not confirmed
       X.ringOf(p, size, n)   the score ring, or the quiet place holder X.noScore(size)
       X.critLine(n)          one line that leads to the Criteria page, or "" when the criteria are confirmed
       X.okDate(ok)           "1 December" */
    const SEEDN = REAL ? 0 : K.NEEDS().length,
      SAMPLE_AT = "2026-12-01T09:00:00.000Z";
    const meName = (/** @type {Need | null | undefined} */ n) => {
      /* a member is { n, i }; name and short are read in case a member was kept from a person's line (nothing in this app writes them) */
      /** @type {Partial<Need["own"][number]> & { name?: string, short?: string }} */
      const o = ((n && n.own) || []).find(b => b && b.me) || ((n && n.own) || [])[0] || {};
      return o.n || o.name || o.short || "the member of the need";
    };
    const critOK = (/** @type {Need | undefined} */ n) => {
      n = n || X.open;
      if (!n) return null;
      if (n.critOK && n.critOK.at) return n.critOK;
      return n.critOK === undefined && n.i < SEEDN ? { at: SAMPLE_AT, by: meName(n), sample: true } : null;
    };
    const confirmCrit = (/** @type {Need | undefined} */ n) => {
      n = n || X.open;
      if (!n) return null;
      n.critOK = { at: new Date().toISOString(), by: meName(n) };
      X.save("needs");
      return n.critOK;
    };
    const searchOK = (/** @type {Search} */ s) =>
      s.ok && s.ok.at ? s.ok : s.ok === undefined && !s.at ? { at: SAMPLE_AT, by: "", sample: true } : null;
    const confirmSearch = (/** @type {Search} */ s, /** @type {Need | undefined} */ n) => {
      s.ok = { at: new Date().toISOString(), by: meName(n || X.open) };
      X.save("searches");
      return s.ok;
    };
    const okDate = (/** @type {Confirmation | null} */ ok) =>
      ok ? new Date(ok.at).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : "";
    const noScore = (
      s = 34,
      why = "No score yet. Scores appear when the assessment criteria of this need are confirmed."
    ) =>
      `<span data-noscore data-tip="${why}" style="display:inline-grid;place-items:center;width:${s}px;height:${s}px;color:var(--sub);font-weight:500">–</span>`;
    Object.assign(X, {
      noAi,
      critOK,
      confirmCrit,
      searchOK,
      confirmSearch,
      okDate,
      noScore,
      scoreOf: (/** @type {Person} */ p, /** @type {Need | undefined} */ n) => {
        if (!critOK(n)) return null;
        if (p.score == null) askFor(p);
        return p.score;
      },
      ringOf: (/** @type {Person} */ p, /** @type {number | undefined} */ s, /** @type {Need | undefined} */ n) =>
        !critOK(n) ? noScore(s) : X.scoreOf(p, n) == null ? noScore(s, noAi ? NOAI : UNREAD) : K.ring(p, s),
      critLine: (/** @type {Need | undefined} */ n) =>
        critOK(n)
          ? ""
          : `<p class="muted" data-critline style="display:flex;align-items:center;gap:8px;margin:0">${K.ic("scale")}<span>Scores appear when the assessment criteria of this need are confirmed.</span><a class="lnk" data-go="o01-criteria">Review the criteria</a></p>`
    });
    /* What the search held of the person is stored ONCE, by the person's own id, in the shared document "x.found":
       { "<id>": { person: { name, headline, current, positions, education, certifications, skills, languages, location, place, years_total, contact, cm, ct,
         linkedin, open_to_work, ... }, gender, birthYear, search: "<the search's name>", at: "<ISO time>", by: "<who added it>" } }
     Real mode only. At load, each stored record joins the people of the page (K.P) as a person { pdl: true, xf: 1, src: "found", search }; the
     gender and the birth year stay in the record (X.foundOf(id)), never on the person the rule engine reads. Moonshine's own marks on such a person
     (status, skip, sequence per need) are saved with the people ("data") as a short line { id, pdl, xf, <marks> }: the found fields are never
     written there (toJSON below), so the person as found is stored once. Nothing is written at load. */
    /* At load every "x.found.<k>" is read into one map; an old single document "x.found" is read too
     and never written again. */
    const FOUND_DOC_CHARS = 400000,
      FOUND_PER_DOC = 40;
    const /** @type {{ [id: string]: FoundRecord }[]} */ FDOCS = [],
      /** @type {{ [id: string]: FoundRecord } | null} */ FOUND = REAL ? {} : null,
      /** @type {Map<string, "old" | number>} */ FWHERE =
        new Map(); /* FDOCS[k]: the map of document k; FWHERE: id -> k ("old" for x.found) */
    if (REAL && FOUND) {
      /** @type {{ [id: string]: FoundRecord } | null} */
      const old = ST.get("x.found", null, XV);
      if (old && typeof old === "object")
        Object.keys(old).forEach(id => {
          FOUND[id] = old[id];
          FWHERE.set(id, "old");
        });
      for (let k = 0; k < 10000; k++) {
        /** @type {{ [id: string]: FoundRecord } | null} */
        const d = ST.get("x.found." + k, null, XV);
        if (!d || typeof d !== "object") break;
        FDOCS.push(d);
        Object.keys(d).forEach(id => {
          FOUND[id] = d[id];
          FWHERE.set(id, k);
        });
      }
    }
    /** @type {(keyof Person)[]} */
    const FK = [
      "name",
      "short",
      "initials",
      "headline",
      "current",
      "location",
      "linkedin",
      "years_total",
      "positions",
      "languages",
      "skills",
      "summary",
      "education",
      "certifications",
      "contact",
      "firstName",
      "lastName",
      "place",
      "company",
      "open_to_work",
      "interests",
      "jobLastVerified",
      "cm",
      "ct",
      "vendor",
      "runId",
      "lite"
    ]; /* renidly-info (B5, B6): the source "renidly", the run that found the person (its "Get full info" asks that run), and lite (record not read) */
    /** @param {Partial<Person>} [marks] */
    const mkFound = (/** @type {string} */ id, /** @type {FoundRecord} */ r, marks) => {
      const q = {
        ...JSON.parse(JSON.stringify(r.person || {})),
        id,
        pdl: true,
        xf: 1,
        src: "found",
        search: r.search || null,
        foundAt: r.at || null,
        evaluation: r.person?.evaluation ?? [] /* the sample's people come read */,
        to_check: [],
        reason: "",
        score: null,
        rank: null,
        stage: null,
        kept: false,
        picture: null,
        img: null
      };
      const own = new Set(Object.keys(q));
      own.delete("stage");
      own.delete("kept");
      own.delete("score");
      Object.defineProperty(q, "toJSON", {
        enumerable: false,
        value: function () {
          const o = {
            id: this.id,
            pdl: true,
            xf: 1,
            name: null,
            positions: [],
            languages: [],
            skills: [],
            education: [],
            evaluation: [],
            to_check: []
          }; /* the empty shape the kit reads at its start, before this file adds the record */
          Object.keys(this).forEach(k => {
            if (!own.has(k)) Object.assign(o, { [k]: this[k] });
          });
          return o;
        }
      });
      if (marks)
        Object.entries(marks).forEach(([k, v]) => {
          if (k !== "id" && k !== "pdl" && k !== "xf" && !own.has(k)) q[k] = v;
        });
      try {
        model.decide(q);
      } catch (e) {
        /* no score: the ring stays empty */
      }
      return q;
    };
    /* N1: a found person's line of "data" whose record is missing is kept aside, byte for byte as read, and written back at every save of "data"
     (the people list's toJSON adds them at its end); such a person is shown in no list and counted nowhere. A load never drops a stored line. */
    const /** @type {Person[]} */ FASIDE = [],
      /** @type {Person[]} */ FEXTRA = [];
    const /** @type {Person[]} */ FKEEP =
        []; /* a second line of one id whose marks differ from the first line's: written back as read, so no mark is lost */
    if (REAL && FOUND) {
      /* the j-th line of an id from the end takes the j-th text of that id from the end (each line its own text) */
      const /** @type {Map<string, number>} */ rawFrom = new Map(),
        rawOf = (/** @type {string} */ id) => {
          const L = O01FOUNDRAWS && O01FOUNDRAWS.get(id);
          const j = rawFrom.get(id) || 0;
          rawFrom.set(id, j + 1);
          return L && L.length > j ? L[L.length - 1 - j] : O01FOUNDRAW.get(id);
        };
      for (let i = K.P.length - 1; i >= 0; i--) {
        const p = K.P[i];
        if (p && p.xf && !(FOUND[p.id] && FOUND[p.id].person)) {
          K.P.splice(i, 1);
          const raw = rawOf(String(p.id));
          FASIDE.unshift(raw ? JSON.parse(raw) : p);
        }
      }
      const backJSON = () => {
        if (FASIDE.length || FKEEP.length)
          Object.defineProperty(K.P, "toJSON", {
            enumerable: false,
            configurable: true,
            value: function () {
              return [...this, ...FASIDE, ...FKEEP, ...SASIDE];
            }
          });
      };
      backJSON();
      /* two or more lines of one id give ONE person: the first line, the others' marks laid over where it has none, a mark kept per need
       (a key per need) merged key by key; a line whose marks differ from the first's is also written back as read (FKEEP) */
      {
        const /** @type {Map<string, number>} */ nth = new Map(),
          rawOfX = (/** @type {string} */ id) => {
            const L = O01FOUNDRAWS && O01FOUNDRAWS.get(id),
              j = nth.get(id) || 0;
            nth.set(id, j + 1);
            return L && L.length > j ? L[j] : O01FOUNDRAW.get(id);
          };
        const first = new Map();
        for (let i = 0; i < K.P.length; i++) {
          const p = K.P[i];
          if (!p || !p.xf || p.id == null) continue;
          const id = String(p.id),
            f = first.get(id);
          if (!(FOUND[id] && FOUND[id].person)) continue;
          if (!f) {
            first.set(id, p);
            rawOfX(id);
            continue;
          }
          const plain = (/** @type {unknown} */ v) => v && typeof v === "object" && !Array.isArray(v),
            clash = Object.entries(p).some(
              ([k, pk]) =>
                k !== "id" &&
                k in f &&
                (plain(f[k]) && plain(pk)
                  ? Object.keys(pk).some(j => j in f[k] && JSON.stringify(f[k][j]) !== JSON.stringify(pk[j]))
                  : JSON.stringify(f[k]) !== JSON.stringify(pk))
            );
          Object.entries(p).forEach(([k, pk]) => {
            if (!(k in f)) f[k] = pk;
            else if (plain(f[k]) && plain(pk))
              Object.keys(pk).forEach(j => {
                if (!(j in f[k])) f[k][j] = pk[j];
              });
          });
          const raw = rawOfX(id);
          FEXTRA.push(raw ? JSON.parse(raw) : p);
          if (clash) FKEEP.push(raw ? JSON.parse(raw) : p);
          K.P.splice(i, 1);
          i--;
        }
        backJSON();
      }
      const at = new Map();
      K.P.forEach((p, i) => {
        if (p && p.xf) at.set(String(p.id), i);
      });
      Object.keys(FOUND).forEach(id => {
        const r = FOUND[id];
        if (!r || typeof r !== "object" || !r.person) return;
        const i = at.get(id);
        if (i != null) K.P[i] = mkFound(id, r, K.P[i]);
        else if (!K.P.some(p => p && !p.xf && p.pdl && String(p.id) === id)) K.P.push(mkFound(id, r));
      });
    }
    /* one save of document key, told: true once the store wrote it, false when the save failed (the store's error changed, or none after 15 s) */
    /* The page going away while the write still waits: true at once, so the change that waits on it (a found person put in the need) is made
     and leaves with the page's last writes, the document among them (AppStore.onLeave) */
    const saveTold = (/** @type {string} */ key) =>
      new Promise(res => {
        let end = false;
        const e0 = ST.error ? ST.error() : null,
          t0 = Date.now();
        ST.save(key);
        const off =
          typeof ST.onLeave === "function"
            ? ST.onLeave(() => {
                if (!end) {
                  end = true;
                  res(true);
                }
              })
            : () => {};
        ST.flush().then(() => {
          off();
          if (!end) {
            end = true;
            res(true);
          }
        });
        const iv = setInterval(() => {
          if (end) return clearInterval(iv);
          const e = ST.error ? ST.error() : null;
          if ((e && e !== e0) || (e && Date.now() - t0 > 3000) || Date.now() - t0 > 15000) {
            end = true;
            off();
            clearInterval(iv);
            res(false);
          }
        }, 100);
      });
    /* X.keepFound(person of a search, { search, gender, birthYear }) -> Promise of the person of Moonshine for it, or null when its record could not be saved
     (then nothing is kept: the record leaves its document again). X.foundOf(id): its record. X.foundDocs(): the found documents' sizes (checks). */
    X.foundOf = id => (FOUND && id != null && FOUND[id]) || null;
    /* renidly-info (B5): X.foundContact(id, contact) lays what a "Get full info" press returned (workEmail, emailConfidence, emailCatchAll, phoneNumbers,
     phones, phoneDetails, contactAsked, contactAskedAt) on the found record's person.contact and on the person of the page, then saves its document;
     a record that would push its document past FOUND_DOC_CHARS moves to the last document with room (or a new one). Promise of true once saved. */
    X.foundContact = (id, c) => {
      id = String(id);
      const r = FOUND && FOUND[id];
      if (!r || !r.person || !c || typeof c !== "object") return Promise.resolve(false);
      const r2 = {
          ...r,
          person: { ...r.person, contact: { ...(r.person.contact || {}), ...JSON.parse(JSON.stringify(c)) } }
        },
        len = JSON.stringify({ [id]: r2 }).length;
      let /** @type {"old" | number | null | undefined} */ k = FWHERE.get(id);
      if (
        k !== "old" &&
        k != null &&
        FDOCS[k] &&
        JSON.stringify(FDOCS[k]).length - JSON.stringify({ [id]: r }).length + len > FOUND_DOC_CHARS
      ) {
        delete FDOCS[k][id];
        ST.save("x.found." + k);
        k = null;
      }
      if (k === "old" || k == null || !FDOCS[k]) {
        k = FDOCS.length - 1;
        if (
          k < 0 ||
          Object.keys(FDOCS[k]).length >= FOUND_PER_DOC ||
          JSON.stringify(FDOCS[k]).length + len + 1 > FOUND_DOC_CHARS
        ) {
          k = FDOCS.length;
          FDOCS.push(ST.set("x.found." + k, {}, XV));
        }
      }
      FDOCS[k][id] = r2;
      FOUND[id] = r2;
      FWHERE.set(id, k);
      const q = K.P.find(x => x && x.xf && String(x.id) === id);
      if (q) q.contact = JSON.parse(JSON.stringify(r2.person.contact));
      return saveTold("x.found." + k);
    };
    X.foundDocs = () =>
      FDOCS.map((d, k) => ({ key: "x.found." + k, n: Object.keys(d).length, chars: JSON.stringify(d).length }));
    X.foundLimits = { FOUND_DOC_CHARS, FOUND_PER_DOC };
    X.keepFound = (p, o) => {
      if (!REAL || !FOUND || !p || !p.id) return Promise.resolve(null);
      const id = String(p.id),
        had = K.P.find(x => x && x.xf && String(x.id) === id);
      if (had) return Promise.resolve(had);
      /* run-chips job 3 (found-marks r4 cause-paths.md, paths 1 and 2): the people list is read again AT the push, not only at the call's start: a line
       of this id pushed meanwhile (two adds that overlapped the record's save), or an older People Data Labs line of it (pdl, no xf; the load leaves
       it too, see above), is the person: no second line of one id */
      const show = () => {
        /** @type {Partial<Person>} */
        const marks = {};
        for (let i = FASIDE.length - 1; i >= 0; i--) {
          const l = FASIDE[i];
          if (l && String(l.id) === id) {
            Object.entries(l).forEach(([k, v]) => {
              if (!(k in marks)) Object.assign(marks, { [k]: v });
            });
            FASIDE.splice(i, 1);
          }
        }
        if (p.verdicts && !marks.verdicts)
          marks.verdicts = p.verdicts; /* read as a person of the search: not read again */
        const now =
          K.P.find(x => x && x.xf && String(x.id) === id) || K.P.find(x => x && !x.xf && x.pdl && String(x.id) === id);
        if (now) {
          Object.entries(marks).forEach(([k, v]) => {
            if (k !== "xf" && !(k in now)) Object.assign(now, { [k]: v });
          });
          return now;
        }
        const q = mkFound(id, FOUND[id], Object.keys(marks).length ? marks : undefined);
        K.P.push(q);
        return q;
      };
      if (FOUND[id]) return Promise.resolve(show());
      o = o || {};
      /** @type {Partial<Person>} */
      const person = {};
      FK.forEach(k => {
        if (p[k] !== undefined) Object.assign(person, { [k]: JSON.parse(JSON.stringify(p[k])) });
      });
      /** @type {FoundRecord} */
      const r = {
        person,
        search: o.search || null,
        at: new Date().toISOString(),
        by: (O01ME && O01ME.name) || null
      };
      if (o.gender) r.gender = String(o.gender);
      if (Number.isInteger(o.birthYear)) r.birthYear = o.birthYear;
      const len = JSON.stringify({ [id]: r }).length;
      let k = FDOCS.length - 1;
      if (
        k < 0 ||
        Object.keys(FDOCS[k]).length >= FOUND_PER_DOC ||
        JSON.stringify(FDOCS[k]).length + len + 1 > FOUND_DOC_CHARS
      ) {
        k = FDOCS.length;
        FDOCS.push(ST.set("x.found." + k, {}, XV));
      }
      FDOCS[k][id] = r;
      return saveTold("x.found." + k).then(ok => {
        if (!ok) {
          delete FDOCS[k][id];
          ST.save("x.found." + k);
          return null;
        }
        FOUND[id] = r;
        FWHERE.set(id, k);
        return show();
      });
    };
    /*
     Read once, only when CRM can be read. Roles: the CRM's director is the lead role of the settings, every other role the recruiter role (ui/words.js, APPWORDS).
     The signed-in person is the line the server flagged with me: true (the answer holds no email); then O01ME gets the name, role and team. The event "app:team" fires. */
    const RW = (/** @type {string} */ k) => (APPWORDS ? APPWORDS.role(k) : ""),
      /** @type {{ readonly [role: string]: string }} */
      ROLEL = {
        get director() {
          return RW("lead");
        },
        get senior_member() {
          return RW("recruiter");
        },
        get member() {
          return RW("recruiter");
        }
      };
    /* The team is read when a screen that shows it first reads X.team (the Team screen, the Team tab of Connections),
     never at the start of another screen. X.team is a getter, not enumerable (a copy { ...X } does not start the read). */
    /* Real mode only.
     X.team.copyAt: the copy's newest sync (ISO) when the people came from the copy, else null. X.teamRetry(): the read again, from the copy. */
    const TREAD = REAL && !!ST && !ST.off;
    const TM = {
      st: TREAD ? "wait" : "off",
      reason: TREAD ? null : noCrmWhy(),
      people: [],
      teams: [],
      copyAt: null,
      fresh: false
    };
    let teamAsked = false;
    Object.defineProperty(X, "team", {
      enumerable: false,
      configurable: true,
      get() {
        if (!teamAsked) {
          teamAsked = true;
          teamRead();
        }
        return TM;
      }
    });
    const teamSet = (/** @type {TeamAnswer} */ j) => {
      /** @type {TeamPerson[]} */
      const ppl = (Array.isArray(j.people) ? j.people : [])
        .filter(p => p && p.id != null)
        .map(p => ({
          id: p.id,
          first: p.firstName || "",
          last: p.lastName || "",
          name: [p.firstName, p.lastName].filter(Boolean).join(" ") || "Not stated",
          role: p.role || null,
          roleL: ROLEL[p.role ?? ""] || RW("recruiter"),
          managerId: p.managerId == null ? null : p.managerId,
          team: p.team == null ? null : p.team,
          me: p.me === true
        }));
      const byId = new Map(ppl.map(p => [String(p.id), p]));
      /** @type {TeamGroup[]} */
      const teams = (Array.isArray(j.teams) ? j.teams : [])
        .filter(t => t && t.id != null)
        .map(t => {
          const pt = byId.get(String(t.partnerId));
          return {
            id: t.id,
            partnerId: t.partnerId ?? null,
            name: (pt && pt.name) || t.name || "Not stated",
            members: (t.members || []).map(String)
          };
        });
      ppl.forEach(p => {
        const t = teams.find(
          x =>
            String(x.partnerId) === String(p.id) ||
            x.members.includes(String(p.id)) ||
            (p.team != null && String(x.id) === String(p.team))
        );
        p.teamId = t ? t.id : null;
        p.teamName = t ? t.name : null;
      });
      const M = O01ME,
        mine = ppl.find(p => p.me) || null;
      if (mine && M) {
        Object.assign(M, { name: mine.name, role: mine.roleL, team: mine.teamName, id: mine.id });
        if (K.H) K.H.member = mine.name;
        if (K.T && mine.teamName) K.T.name = mine.teamName;
        ((K.T && K.T.members) || []).forEach(b => {
          if (b.me) {
            b.n = mine.name;
            b.i = O01INI(mine.name);
          }
        });
      }
      Object.assign(TM, { st: "ok", reason: null, people: ppl, teams, at: new Date().toISOString() });
    };
    X.teamMe = () => X.team.people.find(p => p.me) || null;
    X.teamRetry = () => {
      teamAsked = true;
      Object.assign(TM, { st: "wait", reason: null });
      try {
        window.dispatchEvent(new CustomEvent("app:team"));
      } catch (e) {
        /* no window event */
      }
      teamRead();
    };
    const copyTeam = async () => {
      try {
        const r = await fetch("/api/v3/copy/team", { credentials: "same-origin" });
        if (!r.ok) return null;
        const j = await r.json();
        return j && Array.isArray(j.people) ? j : null;
      } catch (e) {
        return null;
      }
    };
    const FAIL = "The CRM did not answer";
    const teamRead = () => {
      if (!TREAD) return;
      copyTeam()
        .then(c => {
          if (c && c.people.length) {
            teamSet(c);
            Object.assign(TM, { copyAt: typeof c.at === "string" ? c.at : null, fresh: true });
            return;
          }
          if (!CRM) {
            Object.assign(TM, { st: "off", reason: noCrmWhy() });
            return;
          }
          return X.crm.team().then(j => {
            if (!j || j.available === false) Object.assign(TM, { st: "fail", reason: (j && j.reason) || FAIL });
            else {
              teamSet(j);
              Object.assign(TM, { copyAt: null, fresh: true });
            }
          });
        })
        .catch(() => Object.assign(TM, CRM ? { st: "fail", reason: FAIL } : { st: "off", reason: noCrmWhy() }))
        .finally(() => {
          const M = O01ME;
          if (M)
            qsa(document, "[data-me-name]").forEach(e => {
              e.textContent = M.name;
            }),
              qsa(document, "[data-me-ini]").forEach(e => {
                e.textContent = (M.name || "?")[0];
              }),
              qsa(document, "[data-me-sub]").forEach(e => {
                e.textContent = M.team
                  ? `${M.role || RW("recruiter")} · ${M.team} team`
                  : M.role
                    ? `${M.role} · No team yet`
                    : "No team yet";
                e.title = e.textContent;
              });
          try {
            window.dispatchEvent(new CustomEvent("app:team"));
          } catch (e) {
            /* no window event */
          }
        });
    };
    /* X.count(list): what a list of X shows (a hidden sample record is not counted); X.isHidden(list, place) */
    /* Never "need number 0" by default: on an old store place 0 can be a hidden sample need. */
    X.openPlace = () => {
      const o = +UI.open;
      if (Number.isInteger(o) && o >= 0 && X.needs[o]) return o;
      const f = X.needs.findIndex(() => true);
      return f < 0 ? 0 : f;
    };
    X.count = L => {
      const h = L && HID.get(L);
      if (!h) return L ? L.length : 0;
      let k = 0;
      for (let i = 0; i < L.length; i++) if (!h(i)) k++;
      return k;
    };
    X.isHidden = (L, i) => {
      const h = L && HID.get(L);
      return !!h && h(i);
    };
    /*
     X.needOpen(n): a need is open unless it is stored closed (n.state === "closed", written by Close need on the Needs page).
     X.openNeeds(): the needs that show and are open, each as { n, i } (i: its place in X.needs, so a reference by place stays right).
     X.needClosed(n): null for an open need; for a closed one { outcome, label, short, tone, day, text }, text as the Needs page writes it
     ("Filled by us · 7 Dec"). X.NEED_OUTS: the four outcomes [id, long label, short label, tone].
     The rule of use: a count, a tile, a chip, a filter or a default list of what goes on NOW reads open needs only; a HISTORY (the past of a
     person or a client) keeps a closed need and writes X.needClosed(n).text beside it. No screen tests n.state === "closed" by itself. */
    X.NEED_OUTS = [
      ["us", "Filled by us", "Filled by us", "ink"],
      ["other", "Filled by someone else", "Lost", "mute"],
      ["cancelled", "Cancelled by the client", "Cancelled", "mute"],
      ["priority", "No longer a priority", "Closed", "mute"]
    ];
    X.needOpen = n => !!n && n.state !== "closed";
    X.openNeeds = () => {
      const /** @type {{ n: Need; i: number; }[]} */ o = [];
      (X.needs || []).forEach((n, i) => {
        if (X.needOpen(n) && !X.isHidden(X.needs, i)) o.push({ n, i });
      });
      return o;
    };
    X.needClosed = n => {
      if (!n || n.state !== "closed") return null;
      const c = n.closed || {},
        o = X.NEED_OUTS.find(v => v[0] === c.outcome) || X.NEED_OUTS[3],
        m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(c.day || "")),
        d = m
          ? `${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] || ""}`.trim()
          : "";
      return {
        outcome: o[0],
        label: o[1],
        short: o[2],
        tone: o[3],
        day: c.day || "",
        text: o[2] + (d ? " \u00b7 " + d : "")
      };
    };
    /* A store saved by the sample page keeps, in "x.sequences", the six sequences
     that only screen-sequences.js build() writes, and only in sample mode (ids s1 to s6). In real mode X.hideSequences(list) is the same VIEW as the
     needs (hideList: read only, nothing written, nothing moved; X.count counts what shows; the switch HIDE_SAMPLE). A sequence is the sample's when
     its id is one of the six AND its name and its ready sequence are the sample's (s1: "<a sample need title>, first touch", marked real by build).
     A sequence a person made or copied gets the id "d<number>", and a sample one the person renamed keeps showing. Sequences are found by id, never
     by place, so a new one may go first in the stored list (the screen puts it there itself). */
    const /** @type {{ [key: string]: string[] }} */ SEQ0 = {
        s2: ["Bid managers, paid message first", "Paid message first"],
        s3: ["Young engineers, February start", "Young graduate"],
        s4: [`Validation engineers, ${APPSERVICE.email} only`, `${APPSERVICE.emailHead} only`],
        s5: ["Open to work, quick reply", "Open to work"],
        s6: ["Grid operator, contact again after 90 days", "General screening"]
      },
      TITLES = new Set([...SN.pairs].map(p => p.split("|")[0]));
    const sampleSeq = (/** @type {SeqRow} */ s) =>
      !!s &&
      typeof s.id === "string" &&
      (s.id === "s1"
        ? s.ready === "Specific mission" &&
          s.real === true &&
          typeof s.name === "string" &&
          s.name.endsWith(", first touch") &&
          TITLES.has(nm(s.name.slice(0, -", first touch".length)))
        : Object.hasOwn(SEQ0, s.id) && s.name === SEQ0[s.id][0] && s.ready === SEQ0[s.id][1]) &&
      sampleSame(s);
    /* lane need-people B4: a sample sequence is hidden only while the person has not made it their own: its steps (JSON of the stored steps), its state and its count of people
     equal the sample's (O01SEQSAMPLE, screen-sequences.js: the steps build() writes, as JSON text, the state and the people count it sets). Edited steps, another state or other
     people: it shows (as a need the person changed shows). Without that reference (screen-sequences.js not loaded) the name rule above stands alone. Read only, nothing written. */
    function sampleSame(/** @type {SeqRow} */ s) {
      const R = typeof O01SEQSAMPLE === "function" ? O01SEQSAMPLE(String(s.id)) : null;
      if (!R) return true;
      return s.state === R.state && (Number(s.people) || 0) === R.people && JSON.stringify(s.steps || null) === R.steps;
    }
    X.hideSequences = L => (!REAL || !HIDE_SAMPLE || !Array.isArray(L) ? L : hideList(L, s => sampleSeq(s)));
    X.real = REAL;
    X.canContact = p => !(p && p.bo && p.bo.doNotContact === true);
    return X;
  };
  /* The icon lies over the letter tile (edge = the width of its border), hidden until it has loaded; a failed icon is
   removed, so the letter stays and nothing moves. No icon is asked for a domain ending in .example (sample data), nor on a page opened with
   nostore=1 or nopdl=1 (the click tests; window.APP_ICON_TEST, set only by a test before the page loads, lifts that one rule). */
  O01ICON = (() => {
    const qs = new URLSearchParams(location.search);
    const off = () =>
      !window.APP_ICON_TEST && (qs.get("nostore") === "1" || qs.get("nopdl") === "1" || !!(AppStore && AppStore.off));
    const host = (/** @type {unknown} */ d) => {
      const h = String(d || "")
        .trim()
        .toLowerCase();
      return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h) &&
        !/\.(example|test|invalid|localhost)$/.test(h)
        ? h
        : "";
    };
    const src = (/** @type {unknown} */ d) => {
      const h = host(d);
      return h && !off() ? "/api/v3/icon?domain=" + encodeURIComponent(h) : "";
    };
    const img = (/** @type {unknown} */ d, edge = 0) => {
      const s = src(d);
      return s
        ? `<img src="${s}" alt="" decoding="async" style="position:absolute;inset:-${edge}px;width:calc(100% + ${2 * edge}px);height:calc(100% + ${2 * edge}px);max-width:none;object-fit:contain;border-radius:inherit;background:#fff;opacity:0" onload="this.style.opacity=1" onerror="this.remove()">`
        : "";
    };
    return { host, src, img, box: (/** @type {unknown} */ d) => (src(d) ? ' style="position:relative"' : "") };
  })();
  /* The tile of a company: its first letter, with the icon of its website over it when there is one. */
  O01CO = (/** @type {App} */ K, name, site) => {
    const c = String(name || "").trim();
    return `<i class="o01ct"${O01ICON.box(site)}>${K.esc((c[0] || "?").toUpperCase())}${O01ICON.img(site, 1)}</i>`;
  }; /* edge 1: the icon covers the 1 px border of .o01ct */
  /* The logo of a client: the file read from its domain, or a letter tile (with the icon of its domain over it) when no file exists. size: "", "sm", "xs", "lg". */
  /*
   really important"). The server keeps one picture per client: GET /api/v3/copy/logos/kept answers { kept: [[clientId, at, name], ...] } and
   GET /api/v3/copy/logo?client=<clientId>&v=<at> the picture. Real mode with the store on only: the list is asked ONCE per page load, after
   the first paint (never at start, never synchronous). A client is found by its id when the caller gives one (n.clientId), else by its name (lower
   case, trimmed). Its picture lies over the letter tile, in the same box; it is asked only when the tile comes near the screen, fades in once, and a
   picture that fails is removed (the letter stays) and never asked again in this page. Tiles drawn before the list came get their picture in place. */
  O01KEPT = (() => {
    const MD = O01MODE || {},
      ST = AppStore,
      ON = MD.mode === "real" && !!ST && !ST.off;
    const /** @type {Map<string, KeptLogo>} */ byId = new Map(),
      /** @type {Map<string, KeptLogo>} */ byName = new Map(),
      LOADED = new Set(),
      FAILED = new Set(),
      K = { state: ON ? "wait" : "off" };
    const nk = (/** @type {unknown} */ s) =>
      String(s == null ? "" : s)
        .trim()
        .toLowerCase();
    const esc = (/** @type {unknown} */ s) =>
      String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const url = (/** @type {KeptLogo} */ e) =>
      "/api/v3/copy/logo?client=" + encodeURIComponent(e.id) + "&v=" + encodeURIComponent(e.at);
    const find = (/** @type {unknown} */ id, /** @type {unknown} */ name) =>
      K.state !== "ok" ? null : (id ? byId.get(String(id)) : undefined) || byName.get(nk(name)) || null;
    const img = (/** @type {KeptLogo} */ e) => {
      const u = url(e);
      if (FAILED.has(u)) return "";
      const on = LOADED.has(u);
      return `<img class="o01lg-i${on ? " on" : ""}" ${on ? "src" : "data-o01lg-src"}="${esc(u)}" alt="" loading="lazy" decoding="async">`;
    };
    /* the tile's marks: the client's id and name, so the list arriving later finds the tile */
    const attrs = (/** @type {unknown} */ id, /** @type {unknown} */ name) =>
      K.state === "off" ? "" : ` data-o01lg="${esc(nk(name))}"${id ? ` data-o01lg-id="${esc(id)}"` : ""}`;
    let /** @type {IntersectionObserver | null} */ io = null;
    const arm = (/** @type {HTMLElement} */ el) => {
      const u = el.getAttribute("data-o01lg-src");
      if (!u) return;
      el.removeAttribute("data-o01lg-src");
      el.dataset.o01lgU = u;
      if (io) io.observe(el);
      else load(el);
    };
    const load = (/** @type {HTMLElement} */ el) => {
      const u = el.dataset.o01lgU;
      if (!u || el.getAttribute("src")) return;
      el.addEventListener(
        "load",
        () => {
          LOADED.add(u);
          el.classList.add("on");
        },
        { once: true }
      );
      el.addEventListener(
        "error",
        () => {
          FAILED.add(u);
          const t = el.parentElement;
          el.remove();
          if (t) t.classList.remove("o01lg");
        },
        { once: true }
      );
      el.setAttribute("src", u);
    };
    const scan = (/** @type {HTMLElement} */ root) => {
      if (root.matches("img[data-o01lg-src]")) arm(root);
      qsa(root, "img[data-o01lg-src]").forEach(arm);
    };
    /* tiles drawn before the list came: each gets its picture in place, no screen is drawn again */
    const upgrade = () =>
      qsa(document, "[data-o01lg]").forEach(t => {
        if (t.querySelector(".o01lg-i")) return;
        const e = find(t.getAttribute("data-o01lg-id"), t.getAttribute("data-o01lg"));
        const h = e ? img(e) : "";
        if (h) {
          t.classList.add("o01lg");
          t.insertAdjacentHTML("beforeend", h);
          scan(t);
        }
      });
    const ask = () =>
      fetch("/api/v3/copy/logos/kept", { credentials: "same-origin" })
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          const L = j && Array.isArray(j.kept) ? j.kept : null;
          if (!L) {
            K.state = "none";
            return;
          }
          L.forEach((/** @type {unknown} */ x) => {
            if (!Array.isArray(x) || x[0] == null || !x[1]) return;
            const e = { id: String(x[0]), at: String(x[1]), name: x[2] == null ? "" : String(x[2]) };
            byId.set(e.id, e);
            if (e.name && !byName.has(nk(e.name))) byName.set(nk(e.name), e);
          });
          K.state = "ok";
          if (!byId.size) return;
          if ("IntersectionObserver" in window) {
            const o = { rootMargin: "160px" };
            try {
              io = new IntersectionObserver(
                es =>
                  es.forEach(x => {
                    if (x.isIntersecting) {
                      io?.unobserve(x.target);
                      if (x.target instanceof HTMLElement) load(x.target);
                    }
                  }),
                { ...o, scrollMargin: "160px" }
              );
            } catch (e) {
              io = new IntersectionObserver(
                es =>
                  es.forEach(x => {
                    if (x.isIntersecting) {
                      io?.unobserve(x.target);
                      if (x.target instanceof HTMLElement) load(x.target);
                    }
                  }),
                o
              );
            }
          }
          new MutationObserver(rs =>
            rs.forEach(r =>
              r.addedNodes.forEach(nd => {
                if (nd instanceof HTMLElement) scan(nd);
              })
            )
          ).observe(document.documentElement, { childList: true, subtree: true });
          upgrade();
          scan(document.documentElement);
        })
        .catch(e => {
          K.state = "none";
          console.info("[app logos] the kept list was not read: " + ((e && e.message) || e));
        });
    /* after the first paint: the page's load, then the next frame, then a task */
    if (ON) {
      const go = () => requestAnimationFrame(() => setTimeout(ask, 0));
      if (document.readyState === "complete") go();
      else window.addEventListener("load", go, { once: true });
    }
    return { find, img, attrs, url, state: () => K.state, size: () => byId.size };
  })();
  O01LOGO = (/** @type {App} */ K, n, size = "") => {
    if (!n) return ""; /* real mode on the first day: no need yet */
    const L = O01KEPT,
      id = n.clientId != null ? String(n.clientId) : "",
      e = L.find(id, n.client);
    if (e) {
      const h = L.img(e);
      if (h)
        return `<span class="tile letter ${size} t-${n.tone || "ink"} o01lg"${L.attrs(id, n.client)}>${K.esc((String(n.client || "?")[0] || "?").toUpperCase())}${h}</span>`;
    }
    const f = n.domain ? (O01LOGOS || {})[n.domain] : undefined;
    return f
      ? `<span class="o01lgo ${size}"><img src="logos/${f}" alt=""></span>`
      : `<span class="tile letter ${size} t-${n.tone || "ink"}"${O01ICON.box(n.domain)}${L.attrs(id, n.client)}>${K.esc((String(n.client || "?")[0] || "?").toUpperCase())}${O01ICON.img(n.domain)}</span>`;
  };

  /* One marked block;
   nothing else in this file is changed. Nice-to-haves share the weights equally with the scored criteria already there.
                    list: [{ name, source, must }]. Returns the new criteria. X.confirmCrit() confirms them. withinDays comes from the call; else from the search
                    open on the search screen (?s=<its place>) when it is of that kind; else from the newest search of that kind. */
  (() => {
    const O = shared.O01;
    shared.O01 = K => {
      const X = O(K);
      if (!X || X.__bsb4) return X;
      X.__bsb4 = true;
      const jc = (/** @type {unknown} */ o) => JSON.parse(JSON.stringify(o));
      {
        const S = X.spec,
          MS = O01M;
        if (S && Array.isArray(S._add) && X.critPool && MS) {
          const held = new Set((X.needs || []).flatMap(n => (n && n.cr && n.cr.ids) || []));
          S._add.forEach(o => {
            if (!o || !o.id) return;
            const c = X.critPool(jc(o));
            if (!c) return;
            const ids = MS.ids || [];
            MS.ids = ids;
            if (!X.real && !held.has(c.id) && !ids.includes(c.id)) {
              ids.push(c.id);
              if (!c.must && MS.w[c.id] == null) MS.w[c.id] = 10;
            }
          });
          X.critReload();
        }
      }
      X.addCrit = list => {
        const m = X.model,
          S = X.spec,
          /** @type {Criterion[]} */ out = [];
        if (!m || !Array.isArray(list)) return out;
        list
          .filter(p => p && String(p.name || "").trim())
          .forEach(p => {
            const nid = X.critNewId ? X.critNewId() : null;
            let k = 1;
            while (!nid && m.crit.some(x => x.id === "n" + k)) k++;
            /* crit-clear C3: a criterion drafted from the job text keeps its label uncut, what as its definition (else the quote sentence),
           its quote and origin; a hand-typed one is cut at 120 */
            const dr = !!p.drafted,
              what = dr ? String(p.what || "").trim() : "";
            const name = dr ? String(p.name).trim() : String(p.name).trim().slice(0, 120);
            /** @type {Criterion} */
            const c = {
              id: nid || "n" + k,
              name,
              ...(p.importance === "important" || p.importance === "nice" ? { importance: p.importance } : {}),
              def: what || String(p.source || name).trim() || name,
              type: "Your criterion",
              ic: p.must ? "shield-check" : "pen-line",
              src: "Written from your sentence",
              ...(dr
                ? { what, quote: String(p.quote || "").trim(), origin: p.origin === "assumed" ? "assumed" : "stated" }
                : {}),
              inferred: true,
              isNew: true
            };
            if (p.must) {
              c.must = true;
              m.musts.push(c);
            } else m.scored.push(c);
            m.crit.push(c);
            out.push(c);
            if (X.critPool) X.critPool(c);
          });
        const sc = m.scored,
          nw = out.filter(c => !c.must);
        if (nw.length) {
          const share = Math.round(100 / sc.length),
            old = sc.filter(c => !nw.includes(c)),
            tot = old.reduce((a, c) => a + (m.S.w[c.id] || 0), 0) || 1,
            rest = 100 - share * nw.length;
          let acc = 0;
          old.forEach(c => {
            const v = Math.round(((m.S.w[c.id] || 0) * rest) / tot);
            m.S.w[c.id] = v;
            acc += v;
          });
          nw.forEach((c, i) => {
            m.S.w[c.id] = i === nw.length - 1 ? 100 - acc - share * (nw.length - 1) : share;
          });
          m.S.from = "hand";
        }
        if (S) {
          S._add = [...(Array.isArray(S._add) ? S._add : []), ...out.map(c => jc(c))];
          X.save("spec");
        }
        X.save("model");
        m.apply();
        if (!X.real) X.save("data");
        return out;
      };
      if (X.crm && typeof X.crm.people === "function") {
        const base = X.crm.people;
        X.crm.people = async (a = {}) => {
          const kind = a.kind || "candidates";
          if (kind !== "soon" && kind !== "bench-soon") return base(a);
          if (!X.real || !X.crm.available || !AppStore || AppStore.off)
            return base(a); /* sample mode, CRM not connected or store off: the same "not read" answer as before */
          const at = Number(new URLSearchParams(location.search).get("s")),
            open =
              /o01-searches/.test(location.search) &&
              Number.isInteger(at) &&
              X.searches[at] &&
              X.searches[at].bkind === kind
                ? X.searches[at]
                : null;
          const last = open || (X.searches || []).filter(s => s && s.bkind === kind && s.bdays).pop(),
            d = Math.max(1, Math.min(365, Math.round(+(a.withinDays || (last && last.bdays) || 60)) || 60));
          try {
            const r = await fetch("/api/v3/crm/people", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ kind, withinDays: d, q: a.q || "", page: a.page || 1 })
            });
            const j = await r.json().catch(() => null);
            return j && typeof j === "object" ? j : { available: false, reason: "The CRM answered " + r.status };
          } catch (e) {
            return { available: false, reason: String((e instanceof Error && e.message) || e) };
          }
        };
      }
      return X;
    };
  })();
  /* open-rule: the ONE doorway to the rule above for a file that holds no X at the place it asks (the Needs page, the side bar,
   the Dashboard, the client page). It asks the data layer each time and keeps no copy of the rule, of the outcome words or of the day's format.
   open(n): X.needOpen(n). shut(n): a need that exists and is not open. label(n), tone(n): the text and the tone of X.needClosed(n). */
  O01NEEDSHUT = (() => {
    const DX = () => O01X || (shared.O01 && APP ? shared.O01(APP) : null),
      cl = (/** @type {null | Need | undefined} */ n) => {
        const X = DX();
        return X && X.needClosed ? X.needClosed(n) : null;
      };
    return {
      open: n => {
        const X = DX();
        return X && X.needOpen ? X.needOpen(n) : !!n;
      },
      shut: n => {
        const X = DX();
        return !!n && !!X && !!X.needOpen && !X.needOpen(n);
      },
      label: n => {
        const c = cl(n);
        return c ? c.text : "";
      },
      tone: n => {
        const c = cl(n);
        return c ? c.tone : "mute";
      }
    };
  })();
  /* Any other name, a person's own words included, shows as stored. The store is never rewritten. */
  O01SNAME = s => {
    const n = s && typeof s === "object" ? s.name : s;
    if (typeof n !== "string") return n;
    if (n === "CRM") return "CRM";
    if (n === "CRM, people placed before") return "CRM, people placed before";
    const m =
      /^(From a sentence|From a file|Find similar|Job description|Boolean|Select manually), (\w+(?: and \w+)*)$/.exec(
        n
      );
    return m && /\bCrm\b/.test(m[2]) ? m[1] + ", " + m[2].replace(/\bCrm\b/g, "CRM") : n;
  };
}
