/* Lane newneed: the flow from the button "New need" to a first search that runs. View o01-newneed.
   Six steps, one state each: start, jd, criteria, calibrate, schedule, done. Going back keeps every value entered.
   REAL: the clients and teams of data.js, the members, the CRM request of need 0 and its text, the four criteria of that need, the people.
   SAMPLE: the weight sources and their dates, the texts of the three other CRM requests, the ready-made descriptions, every count,
   the run times, the progress of the first search. */
/** @typedef {{ [F in keyof NewNeedState]?: NewNeedState[F] extends Set<infer V> ? V[] : NewNeedState[F] } & { made?: { at: number | null, frun: NewNeedState["frun"] | null } }} NewNeedDraft */
/** @typedef {{ [field: string]: NewNeedFieldValue }} NNFields */
/** @typedef {{ id?: string, title?: string, client?: { name?: string }, received?: string, place?: string, team?: string, hasText?: boolean, text?: string | null }} CopyRequest */
/** @typedef {{ id?: string | number, name: string, needs?: number | string, openNeeds?: number | string, logo?: string | { [size: string]: string } | null, sector?: string, town?: string | null, state?: { label?: string | null } | null }} CopyClient */
/** @typedef {{ id: string, short?: string | null, name?: string, title?: string | null, city?: string | null, country?: string | null, hasCv?: boolean, experience?: { label?: string } | null, skills?: CopyLabel[], languages?: CopyLabel[] }} MatchLine */
/** @typedef {string | { name?: string, language?: string, label?: string, title?: string }} CopyLabel */
/** @typedef {{ title?: string, company?: string, from?: string | number | null, to?: string | number | null, description?: string }} CopyPosition */
/** @typedef {MatchLine & { summary?: string | null, diplomas?: CopyLabel | CopyLabel[] | null, languageLevels?: CopyLabel[], positions?: CopyPosition[] }} MatchPerson */
/** @typedef {{ role?: string, org?: string, start?: string | number | null, end?: string | number | null, place?: string }} CvExperience */
/** @typedef {{ name?: string, role?: string, experiences?: CvExperience[], degrees?: { title?: string, school?: string, year?: string | number }[] }} CvRecord */
/** @typedef {{ available?: boolean, reason?: string, empty?: boolean, requests?: CopyRequest[], total?: number, clients?: CopyClient[], request?: CopyRequest, building?: boolean, retryAfterMs?: number | string, people?: MatchLine[], person?: MatchPerson | null, records?: CvRecord[] }} CopyReply */
/** @typedef {{ t: string, c: string, y: string, d?: string }} CalRole */
/** @typedef {{ name: string, headline: string, summary: string, location: string, skills: string[], languages: string[], education: { degree: string }[], positions: { title: string, company: string, from: number | null, to: number | null, description: string }[] }} CalProf */
/** @typedef {{ cid: string, name: string, title: string, place: string, years: string, roles: CalRole[], edu: string[], langs: string[], skills: string[], cv: boolean, rec: CvRecord | null, prof: Person | CalProf }} CalPerson */
/** @typedef {{ key: string | null, busy: boolean, err: string | null, few: { n: number, more: number } | null, list: CalPerson[], total: number, tries: number, wide: boolean, prev: { [criterionId: string]: number } | null, dl: number, slide: boolean, pop: boolean, cv: string | null, auto?: boolean, dock?: DockReview | null, dockKey?: string, reviewState?: NewNeedPick, K?: App, go?: (to: string) => void }} CalState */
/** @typedef {CopyClient & { o: number, isClient: boolean, picture: string | null }} ClientLine */
/** @import { DockReview } from "./calib-dock.js" */
/** @import { App, Need, Needs, Member, NewNeedCriterion, NewNeedFieldValue, NewNeedKeywordGroup, NewNeedPick, NewNeedRequest, NewNeedSearch, NewNeedSearchGroup, NewNeedState, NewNeedValue, Person, ReadNeedAnswer, ReadNeedBody, ReadNeedCriterion, RawSearch, Screen, Search, ServicePerson } from "../../../src/screen-types.ts" */
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE } from "./words.js";
import { AiSampleLine } from "./ai-sample-line.js";
import { O01LOGO, O01ME, O01X } from "./data.js";
import { O01WW } from "./writer-wait.js";
import { O01READOF, O01SHEET } from "./screen.js";
import { O01NEED, O01NEEDMADE, O01NEEDPPL, O01NEEDTPL } from "./screen-need.js";
import { O01CALDOCK } from "./calib-dock.js";
import { O01CRPOP } from "./screen-criteria.js";
import { O01LISTVAL, O01NEEDADD, O01PDL, O01SRGO } from "./screen-searches.js";
import { O01TEAM } from "./screen-team.js";
import { APP } from "../_kit/app.js";
import { DRAFT, shared } from "./shared.js";
import { answerOf } from "./read-ahead.js";
import { field, near, one, oneOf, qsa } from "./dom.js";

/** @typedef {{ k: string, ic: string, t: string, s: string, list?: { name: string, w: number }[] }} NewNeedWeights */
/** @type {number | undefined} */
export let O01NNADDKEY;
/** @type {{ count(f: NNFields, place: string): Promise<{ n: number | null, why?: string }>, run(f: NNFields, at: number | null | undefined, place: string): { criteria: { [part: string]: unknown } }, fields(s: NewNeedSearch): { f: NNFields, out: string[] } } | undefined} */
export let O01NNASK;
/** @type {((client: string | null, team: string | null) => NewNeedWeights) | undefined} */
export let O01NNCAL;
/** @type {number | undefined} */
export let O01NNCALGO;
/** @type {((K: App, i: number) => string) | undefined} */
export let O01NNREQTEXT;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const reg = (/** @type {string} */ id, /** @type {Omit<Screen, "states"> & { states?: string[][] }} */ def) => {
      const screens = shared.SCREENS || {};
      shared.SCREENS = screens;
      screens[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    /** @type {Needs | undefined} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("Missing shared.O01");
      return (XX = shared.O01(K));
    };
    const STEPS = [
      ["start", "Client", "building-2"],
      ["jd", "Job description", "file-text"],
      ["criteria", "Criteria", "list-checks"],
      ["calibrate", "Calibration", "scale"],
      ["schedule", "Schedule", "calendar-clock"],
      ["done", "First search", "play"]
    ];
    const at = (/** @type {string} */ st) =>
      Math.max(
        0,
        STEPS.findIndex(s => s[0] === st)
      );
    const fmt = (/** @type {number | string} */ n) => Number(n).toLocaleString("en-US");
    /* "Always left out" of a signed-in person: the team's rules of contact in words. The first values are the server's reader (GET
     /api/v3/rules/contact: the settings start, the stored x.team wins), asked once; the Team screen's rules (O01TEAM, the same
     x.team d.rules object: wait, cliEdited, clients) count over them as the Team screen changes them. */
    /** @type {{ daysBetweenContacts: number, contactOwnClientsPeople: boolean } | null} */
    let TRC = null;
    const teamRules = () => {
      if (!TRC)
        TRC = (() => {
          const out = { daysBetweenContacts: 30, contactOwnClientsPeople: false };
          try {
            const x = answerOf("/api/v3/rules/contact");
            if (x.status === 200) {
              const a = JSON.parse(x.responseText) || {};
              if (Number.isInteger(a.daysBetweenContacts) && a.daysBetweenContacts >= 0)
                out.daysBetweenContacts = a.daysBetweenContacts;
              if (typeof a.contactOwnClientsPeople === "boolean")
                out.contactOwnClientsPeople = a.contactOwnClientsPeople;
            }
          } catch (e) {
            /* no answer: the product's own first values */
          }
          return out;
        })();
      const T = O01TEAM && typeof O01TEAM.rules === "function" ? O01TEAM.rules() : null;
      const wait =
        T && typeof T.wait === "number" && Number.isInteger(T.wait) && T.wait >= 0 ? T.wait : TRC.daysBetweenContacts;
      const own =
        T && T.cliEdited === true && Array.isArray(T.clients) ? T.clients.length === 0 : TRC.contactOwnClientsPeople;
      return [
        ...(own ? [] : ["A person at a client we have ruled out"]),
        `A person a colleague contacted in the last ${wait} days`
      ];
    };
    const NOW = new Date(2026, 11, 4, 15, 42); /* SAMPLE: the moment the need is created */
    const DN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      MN = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December"
      ];

    /* SAMPLE: the team whose weights were calibrated, and when. */
    /** @type {{ [team: string]: string }} */
    const TW = { "Team North": "12 November", "Team South": "3 November", "Team Central": "20 October" };
    /** @type {{ [source: string]: { [criterionId: string]: number } }} */
    const WSET = {
      team: { c3: 40, c4: 25, i1: 35 },
      client: { c3: 45, c4: 30, i1: 25 },
      none: { c3: 34, c4: 33, i1: 33 }
    };
    /* SAMPLE texts of the three other requests of CRM; request 0 is the real text of the need. */
    const REQTXT = [
      "",
      "Bid Manager for the grid projects of a grid operator. Five years or more in tenders for infrastructure or energy works. Works in Dutch and French. Knows the rules of public procurement.",
      "Project Planner for rail renewal works in Belgium. At least 3 years of planning on rail or civil works, with Primavera. French or Dutch.",
      "HSE Advisor for a construction group, on large building sites in Brussels. Five years in safety on construction sites. French, Dutch is a plus."
    ];
    /* SAMPLE: ready-made job descriptions of the firm. */
    const TPL = [
      {
        id: "t1",
        t: "Contract Manager, infrastructure",
        used: 6,
        txt: "Contract Manager for infrastructure projects in Belgium. Master in engineering or law. At least 5 years in contract management and claim management on rail or energy works. French and Dutch. Knows FIDIC."
      },
      {
        id: "t2",
        t: "Claim Manager, energy",
        used: 3,
        txt: "Claim Manager for energy grid projects. At least 8 years in claim management with contractors. Master degree. Dutch and English. Brussels or Antwerp."
      },
      {
        id: "t3",
        t: "Bid Manager",
        used: 4,
        txt: "Bid Manager for civil works. Five years or more in tenders and public procurement. French and Dutch. Based in Belgium."
      },
      {
        id: "t4",
        t: "Project Controller",
        used: 2,
        txt: "Project Controller for construction projects in Ghent. At least 3 years of cost control and planning with Primavera. Bachelor or Master. Dutch and English."
      }
    ];
    const INTR = [
      ["Stakeholder management", "users-round", "Keeps client, contractor and authorities aligned."],
      ["Analytical", "chart-column", "Breaks a problem into parts and decides from figures."],
      ["Rigour", "ruler", "Works with method on contracts, records and deadlines."],
      ["Leadership", "flag", "Leads people toward a result."]
    ];

    const NUM = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)";
    /** @type {{ id: string, l: string, ic: string, to: string, re?: RegExp, max?: number, add?: string[] }[]} */
    const DET = [
      {
        id: "title",
        l: "Job title",
        ic: "briefcase",
        to: "Job titles",
        re: /\b((?:[a-z&]+ ){0,3}(?:managers?|engineers?|planners?|advisors?|controllers?|analysts?|directors?|buyers?))\b/gi,
        max: 1,
        add: ["Contract manager"]
      },
      { id: "client", l: "Client", ic: "building-2", to: "Matched in the CRM" },
      {
        id: "years",
        l: "Years of experience",
        ic: "clock",
        to: "Years of experience",
        re: new RegExp(`\\b((?:at least |minimum )?${NUM}\\+? (?:to ${NUM} )?years?(?: or more)?)`, "gi"),
        add: ["5+ years"]
      },
      {
        id: "ind",
        l: "Industry",
        ic: "factory",
        to: "Industries",
        re: /\b(infrastructure|energy|rail|grid|utilities|construction|civil works|payments|banking|finance|fintech|insurance|software|telecoms?|healthcare|retail|logistics)\b/gi,
        add: ["Infrastructure"]
      },
      {
        id: "key",
        l: "Keywords",
        ic: "text-search",
        to: "Keywords",
        re: /\b(contract management|claim management|procurement|tenders?|planning|primavera|fidic|safety|cost control|python|java|kotlin|sql|javascript|typescript|scala|spark|kafka|kubernetes|docker|terraform)\b/gi,
        add: ["contract management"]
      },
      {
        id: "deg",
        l: "Degree",
        ic: "graduation-cap",
        to: "Review in criteria",
        re: /\b(master|bachelor|doctorate|phd|degree|diploma)\b/gi,
        add: ["Master"]
      },
      {
        id: "loc",
        l: "Location",
        ic: "map-pin",
        to: "Locations",
        re: /\b(belgium|brussels|antwerp|ghent|bruges|leuven|mechelen|hasselt|kortrijk|namur|mons|charleroi|li[eè]ge|flanders|wallonia|luxembourg)\b/gi,
        add: ["Belgium", "Brussels"]
      },
      {
        id: "lang",
        l: "Languages",
        ic: "languages",
        to: "Spoken languages",
        re: /\b(french|dutch|english|german)\b/gi,
        add: ["French", "Dutch"]
      }
    ];
    const DMAP = { title: "titles", loc: "loc", years: "years", ind: "ind", key: "key", lang: "lang" };
    const rx = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    /** @type {NewNeedState} */
    const S = {
      init: false,
      max: 0,
      client: null,
      team: null,
      pool: false,
      req: 0,
      q: "",
      nt: false,
      ntv: "",
      teams: {},
      tab: "crm",
      jd: "",
      file: false,
      tpl: null,
      title: "",
      titled: false,
      sc: null,
      scFor: null,
      open: null,
      ac: [],
      w: {},
      wby: null,
      cal: "now",
      src: new Set(["LinkedIn", "CRM"]),
      first: "now",
      rep: true,
      n: 1,
      unit: "day",
      days: new Set([1, 2, 3, 4, 5]),
      time: "07:00",
      until: "close",
      top: 0,
      keep: false,
      quiet: false,
      ai: null,
      fpres: null,
      created: false,
      allf: false,
      pick: null,
      reqObj: null,
      boId: null,
      place: null,
      reqNoText: false,
      reqErr: null,
      reqBusy: false,
      closes: "",
      srch: null,
      sv: "manual",
      smore: false,
      tw: null,
      boolTxt: null,
      pop: null,
      hand: false,
      sq: "",
      sanim: false,
      carry: null,
      calls: [],
      followUps: [],
      extra: "",
      aiSample: false,
      drafted: false
    };

    /* The draft of the form, kept in the database while the person types (AppStore "ui.newneed"); cleared once the need is created. */
    /** @type {(keyof NewNeedState)[]} */
    const KEEP = [
      "followUps",
      "calls",
      "extra",
      "aiSample",
      "max",
      "client",
      "team",
      "pool",
      "req",
      "q",
      "teams",
      "tab",
      "jd",
      "file",
      "tpl",
      "title",
      "titled",
      "sc",
      "scFor",
      "ac",
      "w",
      "wby",
      "cal",
      "src",
      "first",
      "rep",
      "n",
      "unit",
      "days",
      "time",
      "until",
      "ai",
      "fpres",
      "pick",
      "reqObj",
      "boId",
      "place",
      "reqNoText",
      "closes",
      "srchFor",
      "dtouch",
      "srch",
      "snull",
      "rsnap",
      "sSample",
      "sv",
      "boolTxt",
      "smore"
    ];
    /** @returns {{ d: NewNeedDraft | null }} */
    const DR = () => (AppStore ? AppStore.get("ui.newneed", { d: null }, 1) : { d: null });
    function persist() {
      if (S.created || S.offer || !AppStore)
        return; /* review-fix-a N2: an offered draft is kept as it is until Continue or Discard */
      const dr = DR(),
        d = Object.fromEntries(
          KEEP.map(k => {
            const v = S[k];
            return [k, v instanceof Set ? [...v] : k === "ai" && v === "busy" ? null : v];
          })
        );
      dr.d = JSON.parse(JSON.stringify(d));
      AppStore.save("ui.newneed");
    }
    /* The search of the flow, kept in x.searches while it is written (signed-in only): one item marked draft: true, way "newneed", of no need;
     written again only when the search or its Boolean changes. Create puts the need's search in its place. */
    const draftAt = (/** @type {Needs} */ X) =>
      Array.isArray(X.searches) ? X.searches.findIndex(x => x && x.draft === true && x.way === "newneed") : -1;
    function keepDraft(/** @type {Needs} */ X) {
      if (!XR || S.created || S.offer || !S.srch || !Array.isArray(X.searches)) return;
      const sig = JSON.stringify([S.srch, S.boolTxt]);
      if (sig === S.dsig) return;
      S.dsig = sig;
      const it = {
        name: S.title.trim() || "New need",
        src: [...S.src].join(" and ") || "LinkedIn",
        ic: "search",
        ...DRAFT,
        way: "newneed",
        need: null,
        at: new Date().toISOString(),
        search: JSON.parse(JSON.stringify(S.srch)),
        ...(S.boolTxt != null ? { bool: S.boolTxt } : {})
      };
      const i = draftAt(X);
      X.searches[i < 0 ? X.searches.length : i] = it;
      X.save("searches");
      /* written at once: the form's own draft (ui.newneed) is saved on every redraw, and each save would push the shared write further */
      if (AppStore && typeof AppStore.flush === "function") AppStore.flush().catch(() => {});
    }
    function restore() {
      const d = DR().d;
      if (!d || typeof d !== "object") return;
      KEEP.forEach(k => {
        const v = d[k];
        if (v === undefined) return;
        if (k === "src") S.src = new Set(d.src);
        else if (k === "days") S.days = new Set(d.days);
        else Object.assign(S, { [k]: v });
      });
      if (d.made && typeof d.made === "object")
        Object.assign(S, {
          created: true,
          reopen: true,
          madeAt: d.made.at != null ? d.made.at : null,
          frun: d.made.frun && !d.made.frun.busy ? d.made.frun : null
        });
    }
    /* once the need is created the draft holds what the done step shows, marked `made`: a reload on this screen draws the done step again;
     any other opening of New need clears it (offerOf offers no made draft) */
    function keepMade() {
      if (!AppStore) return;
      const d = {
        ...Object.fromEntries(
          KEEP.map(k => {
            const v = S[k];
            return [k, v instanceof Set ? [...v] : k === "ai" && v === "busy" ? null : v];
          })
        ),
        made: { at: S.madeAt != null ? S.madeAt : null, frun: S.frun || null }
      };
      DR().d = JSON.parse(JSON.stringify(d));
      AppStore.save("ui.newneed");
    }
    /* review-fix-a N2: the draft offered on opening, when it holds something a person chose (a title, a client, a text, a request, a criterion) */
    function offerOf() {
      const d = DR().d;
      if (!d || typeof d !== "object" || d.made) return null;
      const has = !!(
        String(d.title || "").trim() ||
        d.client ||
        String(d.jd || "").trim() ||
        d.reqObj ||
        d.boId ||
        (Array.isArray(d.ac) && d.ac.length)
      );
      return has ? { title: String(d.title || "").trim() || "Untitled" } : null;
    }
    /* takeover-a: the view the page was loaded with, read once when this file runs (before any key or button changes the address) */
    const LOADVIEW = (() => {
      try {
        return new URL(location.href).searchParams.get("view") === "o01-newneed";
      } catch (e) {
        return false;
      }
    })();
    function clearDraft() {
      if (!AppStore) return;
      DR().d = null;
      AppStore.save("ui.newneed");
    }

    /* "Create the need": one more need in X.needs, with exactly the keys of the needs already there; every count starts at 0. */
    function create(/** @type {App} */ K, /** @type {Needs} */ X) {
      const tpl = X.needs.find(Boolean) || O01NEEDTPL.keys,
        c = S.pool ? null : cOf(X, S.client),
        i = X.needs.length,
        n = O01NEEDTPL.blank(X); /* the one template of a new need (screen-need.js) */
      Object.assign(n, {
        need: S.title.trim() || "New need",
        client: S.pool ? "No client" : S.client || "No client",
        clientTeam: S.pool ? "" : S.team || "",
        closes: XR ? cdate(S.closes) : S.rep && S.until === "close" ? "11 December" : "",
        state: "running",
        own: JSON.parse(JSON.stringify((tpl.own || []).filter((/** @type {Member} */ o) => o && o.me).slice(0, 1))),
        team: tpl.team || "",
        mine: true,
        last_run: S.first === "now" ? "today " + hm(new Date()) : "",
        i,
        g: c ? c.needs[0].g : Math.max(-1, ...X.needs.filter(Boolean).map(x => x.g || 0)) + 1,
        domain: c ? c.domain || "" : "",
        tone: c ? c.tone : "soft",
        col: c ? c.needs[0].col : "#aab2bd"
      });
      if (!XR && S.ac.length)
        n.critMade = true; /* the wizard's criteria step made the criteria of this need (the invented data holds one model) */
      const answered = S.followUps.filter(item => item.answer.trim());
      if (answered.length) n.briefAnswers = answered;
      if (S.pick?.reviews?.length) {
        n.reviews = S.pick.reviews;
        if (S.pick.applied) n.reviewApplied = S.pick.applied;
      }
      if (S.calls.length) n.callQuestions = S.calls.map(c => (c.callMust ? "Must-have · " + c.name : c.name));
      if (S.jd.trim()) {
        n.jobText = S.jd.trim();
        n.started = true;
      }
      n.people = [];
      const pk = S.pick;
      if (pk && Array.isArray(pk.list) && pk.list.some(e => e.k !== "cannot") && !pk.skipped)
        n.calib = {
          picks: pk.list.filter(e => e.k !== "cannot").map(e => ({ a: e.a, b: e.b, k: e.k })),
          w0: Object.fromEntries(
            S.ac.filter(c => !c.must && pk.w0 && pk.w0[c.id] != null).map(c => [c.name, pk.w0?.[c.id] ?? 0])
          ),
          at: new Date().toISOString()
        };
      if (S.boId) Object.assign(n, { boId: S.boId, place: S.place || null });
      else if (!XR && S.req != null && !S.pool && X.crm[S.req])
        n.boId =
          "sample-request-" +
          S.req; /* the need keeps the CRM id of its request (read-only: nothing is written to CRM) */
      if (O01NEEDMADE) O01NEEDMADE.add(n);
      X.needs.push(n);
      X.ui.open = i;
      X.open = n;
      X.save("needs");
      X.save("ui");
      /* The need's
       own search criteria (data.js X.groupsOf) take the same fields, so the need counts them. No card (the search part skipped): as before. */
      const rd =
        S.srch && typeof O01READOF === "function"
          ? O01READOF(X, S.jd.trim() || S.title.trim(), { fields: sFields(S.srch) }, "write")
          : null;
      if (rd && typeof X.groupsOf === "function")
        X.groupsOf(n).forEach(g => {
          const v = rd.fields[g.id];
          if (v) {
            g.inc = [...v.inc];
            g.exc = [...(v.exc || [])];
            /* no top: the end of the field's scale, as the field itself keeps it */
            g.range = v.range ? [v.range[0] ?? g.min ?? 0, v.range[1] ?? g.max ?? 0] : null;
          }
        });
      if (Array.isArray(X.searches)) {
        const now = S.first === "now",
          di = draftAt(X),
          it = {
            name: S.title.trim() || "First search",
            src: [...S.src].join(" and ") || "LinkedIn",
            ic: "search",
            sched: sentence(),
            found: 0,
            fresh: 0,
            state: now ? "Not run yet" : "Scheduled",
            need: i,
            way: "wizard",
            at: new Date().toISOString(),
            search: S.srch || null,
            ...(S.boolTxt != null ? { bool: S.boolTxt } : {}),
            ...(rd
              ? {
                  fields: rd.fields,
                  ...(rd.kg ? { kg: rd.kg } : {}),
                  kgl: rd.kgl || [],
                  kgf: rd.kgf || [],
                  kgo: rd.kgo || []
                }
              : {})
          };
        /* the draft of this flow's search becomes the need's search in its place */
        if (di >= 0) X.searches[di] = it;
        else X.searches.push(it);
        S.dsig = null;
        X.save("searches");
        S.madeAt = di >= 0 ? di : X.searches.length - 1;
        if (rd) X.save("needs");
      } /* renidly-run A8: nothing runs here, so the search is stored "Not run yet", never "Running"; "Run the search now" on the last step starts its run (S.madeAt) */
      /* Real mode: they join the model (X.addCrit, the same
       path as the Criteria screen's additions) with the weights set here, and count as confirmed by the person who created the need. */
      if (S.ac.length && typeof X.addCrit === "function") {
        const added = X.addCrit(
            S.ac.map(c => ({
              name: c.name,
              importance: c.priority,
              source: c.def || c.name,
              must: !!c.must,
              ...(c.drafted ? { drafted: true, what: c.what || "", quote: c.quote || "", origin: c.origin } : {})
            }))
          ),
          M = X.model; /* crit-clear C3 */
        added.forEach((c, j) => {
          const o = S.ac[j];
          if (o && !o.must && S.w[o.id] != null) M.S.w[c.id] = S.w[o.id];
        });
        M.S.from = "hand";
        X.save("model");
        M.apply();
        X.confirmCrit(n);
      }
      S.created = true;
      keepMade();
      return n;
    }

    /* "Read the text": the AI route reads the text; when it is not reached, the reading drawn on this computer stays, with a note. */
    const AIF = {
      title: "jobTitles",
      loc: "location",
      years: "years",
      ind: "industries",
      lang: "languages",
      key: "skills"
    };
    /* While it runs the card is inert (searchCard); its answer replaces the
     card only when no hand edit exists (handEd: the card differs from what the last read gave) or when the person chose "Replace my changes" (force). */
    /* crit-clear C2: a drafted criterion keeps the AI's sentence (what), the text's own words (quote) and where it comes from (origin).
     An answer of before C1 has no quote or origin: they are read from its fixed sentence, which is never shown as the description. */
    function ccDraft(/** @type {ReadNeedCriterion} */ c) {
      const a = String(c.assess || ""),
        q = typeof c.quote === "string" ? c.quote.trim() : (/^Stated in the need: "([\s\S]*)"$/.exec(a) || [])[1] || "";
      return {
        drafted: true,
        what: typeof c.what === "string" ? c.what.trim() : "",
        quote: q,
        origin: c.origin === "assumed" || (!c.origin && /^Assumed/.test(a)) ? "assumed" : "stated"
      };
    }
    /** @param {boolean} [force] */
    function readJd(/** @type {App} */ K, /** @type {Needs} */ X, force) {
      if (S.ai === "busy") return;
      if (!S.jd.trim()) return K.toast("Paste the job description first");
      S.ai = "busy";
      S.wwH = wwHeight();
      S.reading = true;
      S.srchFor = S.jd;
      again(K);
      const text = S.jd;
      let p;
      try {
        p = AppStore.ai("read-need", { text });
      } catch (e) {
        p = Promise.reject(e);
      }
      p.then(r => {
        if (!r || typeof r !== "object" || S.jd !== text) throw new Error("no reading");
        // The sample runner answers with a fixed job. Never attribute it to the pasted text.
        const sample = r.criteriaSample ?? r.sample;
        if (sample) r = { ...r, criteria: [] };
        S.followUps = window.NeedClarification.questions(S.followUps, sample ? [] : r.questions);
        if ((r.writerSample ?? r.searchSample ?? r.sample) === true) r = { ...r, search: null };
        if (r.title && !S.titled && !sample)
          S.title = String(r.title); /* a sample answer's title is not read from this text */
        /* the fields a real reading found replace the local reader's; a sample answer (no AI model set) read no text: the local reader's stay */
        const f = r.fields || {};
        /** @type {{ [fieldId: string]: boolean } | null} */
        const fp = sample ? null : {};
        S.fpres = fp;
        if (fp)
          Object.entries(AIF).forEach(([id, k]) => {
            const v = f[k];
            fp[id] = Array.isArray(v) ? v.length > 0 : v != null && v !== "" && v !== 0;
          });
        const hand = S.ac.filter(c => c.isNew),
          hw = Object.fromEntries(
            hand.filter(c => !c.must).map(c => [c.id, S.w[c.id] || 0])
          ); /* crit-add F2: the criteria added by hand while the drafting ran stay */
        if (XR && !(Array.isArray(r.criteria) && r.criteria.length)) {
          S.ac = [...hand];
          S.w = { ...hw };
          norm();
          S.drafted = false;
        }
        if (Array.isArray(r.criteria) && r.criteria.length) {
          S.drafted = true;
          const kept = [...hand, ...S.calls];
          const offset = Math.max(0, ...kept.filter(c => /^a\d+$/.test(c.id)).map(c => Number(c.id.slice(1))));
          S.ac = r.criteria
            .filter(c => c && c.name && !kept.some(h => h.name === c.name))
            .map((c, j) => ({
              id: "a" + (j + 1 + offset),
              name: String(c.name),
              must: c.type === "hard",
              type: c.type === "hard" ? "Must-have" : "Scored",
              ic: c.type === "hard" ? "shield-check" : "gauge",
              def: String(c.assess || ""),
              ...ccDraft(c)
            }));
          S.w = {};
          S.ac
            .filter(c => !c.must)
            .forEach(c => {
              const x = r.criteria?.find(y => y.name === c.name);
              S.w[c.id] = Math.max(0, Number(x && x.weight) || 0);
            });
          S.ac.push(...hand);
          Object.assign(S.w, hw);
          norm();
          S.wby = null;
          const moved = hand
            .filter(c => !c.must && hw[c.id] !== S.w[c.id])
            .map(c => `${c.name} ${hw[c.id]} to ${S.w[c.id]}`);
          S.wline = moved.length
            ? `Your weights were scaled so the sum stays 100: ${moved.join(", ")}.`
            : ""; /* addwin: said with the numbers */
        }
        if (!force && handEd()) S.kept = true; /* Q1 (c): the hand edits stay */
        else {
          S.srch = r.search ? markReq(r, sNorm(r.search)) : sNorm({});
          S.snull = !r.search;
          S.sanim = !!r.search;
          S.boolTxt = null;
          S.tw = null;
          S.rsnap = JSON.stringify(S.srch);
          S.sSample = (r.searchSample ?? r.sample) === true;
        } /* newneed-search: the search written from the text */
        S.ai = "ok";
        S.dtouch = false;
        S.aiSample =
          !!sample; /* ai-sample-line: the canned runner's answer says so beside it */ /* crit-add r2: the drafted rows are Moonshine's again */
      })
        .catch(() => {
          S.ai = "fail";
          S.fpres = null;
          S.aiSample = false;
          if (!S.srch || (S.snull && !handEd())) {
            S.srch = sNorm({});
            S.snull = true;
            S.rsnap = JSON.stringify(S.srch);
          }
        })
        .then(() => {
          const fin = () => {
            S.reading = false;
            again(K);
            if (S.kept) {
              S.kept = false;
              K.toast(`${APPBRAND.name} kept your changes to the search`);
            }
          };
          /* writer-wait W3: an answer = the hand-over (the pills take the real words, then the card, one cross-fade); a failure = the scene stops at once */
          if (O01WW && S.ai === "ok" && S.srch && !S.snull)
            return O01WW.handover("nn", wwWords(S.srch), fin, "#view [data-s-scard]");
          if (O01WW) O01WW.stop("nn");
          fin();
        });
    }
    /* writer-wait W2: the card keeps the height it had when the scene comes in; W3: the real first words of a written search for the scene's pills */
    const wwHeight = () => {
      const c = document.querySelector("#view [data-s-scard]");
      return c ? c.getBoundingClientRect().height : 0;
    };
    const wwWords = (/** @type {NewNeedSearch} */ s) => ({
      place: s.location.map(x => x.value),
      lang: s.languages.map(x => x.value),
      kw: (reqGroups(s).length ? reqGroups(s) : s.keywords).flatMap(g => kwOf(g).map(x => x.w))
    });

    const clients = (/** @type {Needs} */ X) => {
      /** @type {Map<string, { name: string, domain?: string, tone?: string, needs: Need[], teams: string[] }>} */
      const m = new Map();
      X.needs.forEach(n => {
        let c = m.get(n.client);
        if (!c) {
          c = { name: n.client, domain: n.domain, tone: n.tone, needs: [], teams: [] };
          m.set(n.client, c);
        }
        c.needs.push(n);
        if (!c.teams.includes(n.clientTeam)) c.teams.push(n.clientTeam);
      });
      return [...m.values()];
    };
    const cOf = (/** @type {Needs} */ X, /** @type {string | null} */ name) => clients(X).find(c => c.name === name);
    /* the teams of a client: those of its needs in the app, the ones typed on this page, and the team of the picked CRM request (its contact's department) */
    const teamsOf = (/** @type {Needs} */ X, /** @type {string | null} */ name) => {
      const c = cOf(X, name),
        rt = S.reqObj && S.reqObj.c === name && S.reqObj.team ? [S.reqObj.team] : [];
      return [...new Set([...(c ? c.teams : []), ...(S.teams[String(name)] || []), ...rt])];
    };
    const logo = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {string | null} */ name,
      /** @type {string} */ size
    ) => {
      const bc = XR && name ? RC.list.find(x => x.name === name && x.picture) : null;
      if (bc && /^(https?:|data:image\/)/.test(String(bc.picture)))
        return `<span class="o01lgo ${size}"><img src="${K.esc(bc.picture)}" alt=""></span>`;
      const c = cOf(X, name);
      return O01LOGO(K, { client: name || "?", domain: c ? c.domain : "", tone: c ? c.tone : "soft" }, size);
    };
    const sdate = (/** @type {string | null | undefined} */ d) =>
      String(d || "")
        .replace(/^Received /, "")
        .replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/, m =>
          m.slice(0, 3)
        ); /* "24 Nov": fits the narrow request list */
    const reqText = (/** @type {App} */ K, /** @type {number} */ i) =>
      i === 0 ? String((K.D.need || {}).text || "") : REQTXT[i] || "";
    /* 6 Dec (need page, "Use" on a sample request): the text of a sample request of CRM, by its place in X.crm; "" when there is none */
    O01NNREQTEXT = (/** @type {App} */ K, i) => reqText(K, i);
    /* the headless checks: the request of the count (it is asked, with fetch) and of the first run, for fields f and the need's place */
    O01NNASK = {
      count: (/** @type {NNFields} */ f, /** @type {string} */ place) => psCount(f, place),
      run: (/** @type {NNFields} */ f, /** @type {number | null | undefined} */ at, /** @type {string} */ place) =>
        reqOf(f, at, place),
      fields: (/** @type {NewNeedSearch} */ s) => lcFields(s)
    };
    /* A pair
     client and team counts only when a need of the invented data holds it, never a need made in Moonshine (its CRM id, or made on this page: O01NEEDMADE). */
    const sampleNeed = (/** @type {Need} */ n) => n && !n.boId && !(O01NEEDMADE && O01NEEDMADE.has(n));
    /* the weights of a client team in the app's own data: the scored criteria of the team's newest need (the last one of X.needs for that client and
     team), with that need's weights, as the client page's Teams tab shows them; null when that need holds no weighted criterion */
    const teamW = (/** @type {Needs} */ X, /** @type {string | null} */ client, /** @type {string | null} */ team) => {
      if (!X || !client || !team || typeof X.critOf !== "function" || !Array.isArray(X.needs)) return null;
      const n = X.needs.findLast(x => x && x.client === client && x.clientTeam === team);
      if (!n) return null;
      /** @type {{ name: string, w: number }[]} */
      let list = [];
      try {
        const w = n === X.open && X.model && X.model.S ? X.model.S.w || {} : (n.cr && n.cr.S && n.cr.S.w) || {};
        list = X.critOf(n)
          .filter(c => c && !c.must && +w[c.id] > 0)
          .map(c => ({ name: c.name, w: Math.round(+w[c.id]) }));
      } catch (e) {
        list = [];
      }
      return list.length ? { need: n, list } : null;
    };
    const twText = (/** @type {{ list: { name: string, w: number }[] }} */ tw) =>
      tw.list.map(x => `${x.name} ${x.w}%`).join(" · ");
    const calOf = (/** @type {Needs} */ X, /** @type {string | null} */ client, /** @type {string | null} */ team) => {
      if ((XR || (X && X.real === true)) && client) {
        const tw = teamW(X, client, team);
        if (tw)
          return {
            k: "team",
            ic: "users-round",
            t: `Weights of the ${team} team`,
            s: `From ${tw.need.need}, the newest need of this team`,
            list: tw.list
          };
        const ot = teamsOf(X, client).find(x => x !== team && teamW(X, client, x)),
          ow = ot ? teamW(X, client, ot) : null;
        if (ow)
          return {
            k: "client",
            ic: "building-2",
            t: `Weights of ${client}`,
            s: `This team has none yet. Taken from ${ot}`,
            list: ow.list
          };
      }
      if (XR || (X && X.real === true) || !client)
        return {
          k: "none",
          ic: "circle-dashed",
          t: "No weights yet",
          s: client ? `Nothing calibrated for ${client}` : "No client: calibrate or set them by hand"
        };
      const own = X.needs.filter(n => n.client === client && sampleNeed(n)).map(n => n.clientTeam);
      if (team && TW[team] && own.includes(team))
        return { k: "team", ic: "users-round", t: `Weights of the ${team} team`, s: `Calibrated on ${TW[team]}` };
      const t = own.find(x => TW[x]);
      if (t)
        return {
          k: "client",
          ic: "building-2",
          t: `Weights of ${client}`,
          s: `This team has none yet. Taken from ${t}, ${TW[t]}`
        };
      return { k: "none", ic: "circle-dashed", t: "No weights yet", s: `Nothing calibrated for ${client}` };
    };
    O01NNCAL = (client, team) => calOf(O01X, client, team);
    /* the done step's Calibrate starts the calibration, as the need's own Calibrate does: the Criteria
     page reads O01CRGO once and opens with the first pair on screen (screen-criteria.js); too few people: the calibration's own empty card */
    if (!O01NNCALGO) {
      O01NNCALGO = 1;
      document.addEventListener(
        "click",
        e => {
          const b = e.target instanceof Element ? e.target.closest('[data-s-calgo][data-go="o01-criteria"]') : null;
          if (b && !("disabled" in b && b.disabled) && b.closest("#view")) shared.O01CRGO = Date.now();
        },
        true
      );
    }

    /* Sample mode (X.real false) is unchanged. */
    /* On this computer (localhost, where the click tests run) it stays off, so no test starts a reading by
     itself; autoread=1 in the address turns it on there, autoread=0 turns it off anywhere. Real mode is unchanged. */
    const AUTOREAD = (() => {
      try {
        const q = new URLSearchParams(location.search),
          v = q.get("autoread");
        if (v === "1") return true;
        if (v === "0") return false;
        return !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
      } catch (e) {
        return false;
      }
    })();
    let XR = false;
    /** @type {{ list: NewNeedRequest[], total: number, page: number, q: string, busy: boolean, err: string | null, done: boolean, empty?: boolean }} */
    const RB = { list: [], total: 0, page: 1, q: "", busy: false, err: null, done: false };
    /** @type {{ list: ClientLine[], q: string | null, busy: boolean, err: string | null, done: boolean, empty?: boolean }} */
    const RC = { list: [], q: null, busy: false, err: null, done: false };
    const redraw = (/** @type {App} */ K) => {
      if (document.querySelector("#view .o01nn")) again(K);
    };
    /* The requests that are a need already are left out (`exclude`). An empty copy says so in one quiet line. */
    const NOTEAM = /^no team stated$/i,
      CPYEMPTY = "The CRM copy is empty. Run the first import from the clients page.";
    const cday = (/** @type {string | undefined} */ v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
      return m ? `${+m[3]} ${MN[+m[2] - 1]} ${m[1]}` : "";
    };
    const reqLine = (/** @type {CopyRequest | undefined} */ l) => {
      l = l || {};
      const d = cday(l.received);
      return {
        t: l.title || "",
        c: (l.client && l.client.name) || "",
        d: d ? "Received " + d : "",
        on: false,
        id: l.id || null,
        place: l.place || null,
        team: l.team && !NOTEAM.test(l.team) ? String(l.team) : "",
        noText: l.hasText === false
      };
    }; /* newneed-fixes N1: the list answer says when CRM holds no job text */
    /**
     * @param {string} method
     * @param {string} route
     * @param {unknown} [body]
     * @returns {Promise<CopyReply>}
     */
    async function copyAsk(method, route, body) {
      try {
        const r = await fetch(
          "/api/v3/copy" + route,
          method === "GET"
            ? { method, credentials: "same-origin" }
            : {
                method,
                credentials: "same-origin",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(body || {})
              }
        );
        let j = null;
        try {
          j = await r.json();
        } catch (e) {
          j = null;
        }
        if (!r.ok)
          return {
            available: false,
            reason: (j && (j.reason || (j.error && j.error.message))) || "The copy did not answer (" + r.status + ")"
          };
        return j && typeof j === "object" ? j : { available: false, reason: "The copy gave no answer" };
      } catch (e) {
        return { available: false, reason: "The copy could not be reached" };
      }
    }
    /** @param {boolean} [more] */
    async function loadReqs(/** @type {App} */ K, /** @type {Needs} */ X, more) {
      if (RB.busy) return;
      RB.busy = true;
      RB.err = null;
      RB.empty = false;
      const q = RB.q,
        offset = more ? RB.list.length : 0;
      redraw(K);
      const held = [
          ...new Set(
            X.needs.flatMap(n =>
              typeof n.boId === "string" && /^opportunity:[A-Za-z0-9_-]{1,40}$/.test(n.boId) ? [n.boId] : []
            )
          )
        ].slice(0, 500),
        /** @type {{ open: boolean, limit: number, offset: number, q?: string, exclude?: string[] }} */
        body = { open: true, limit: 20, offset };
      if (q) body.q = q;
      if (held.length) body.exclude = held;
      const r = await copyAsk("POST", "/requests", body);
      RB.busy = false;
      RB.done = true;
      if (q !== RB.q) return loadReqs(K, X, false);
      if (!r || r.available === false || !Array.isArray(r.requests)) {
        RB.err = (r && r.reason) || "The copy did not answer";
        RB.empty = !!(r && r.empty === true);
        if (RB.empty) RB.err = null;
        return redraw(K);
      }
      const rows = r.requests.map(reqLine);
      RB.list = more ? RB.list.concat(rows) : rows;
      RB.page = Math.floor(RB.list.length / 20) + 1;
      RB.total = Number(r.total) || RB.list.length;
      if (!(document.querySelector("#view .o01nn") && pickFirst(K, X))) redraw(K);
    }
    const logoOf = (/** @type {CopyClient["logo"]} */ v) =>
      typeof v === "string"
        ? v
        : v && typeof v === "object"
          ? Object.values(v).find(x => typeof x === "string" && /^(https?:|data:image\/)/.test(x)) || null
          : null;
    async function loadClients(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (RC.busy) return;
      RC.busy = true;
      RC.err = null;
      RC.empty = false;
      const q = S.q.trim();
      RC.q = q;
      redraw(K);
      const r = await copyAsk("POST", "/clients", { q, limit: 50, offset: 0 });
      RC.busy = false;
      RC.done = true;
      if (q !== S.q.trim()) return loadClients(K, X);
      if (!r || r.available === false || !Array.isArray(r.clients)) {
        RC.empty = !!(r && r.empty === true);
        RC.err = RC.empty ? null : (r && r.reason) || "The copy did not answer";
        return redraw(K);
      }
      RC.list = r.clients
        .filter(c => c && c.name)
        .slice(0, 50)
        .map((c, i) => ({
          ...c,
          o: i,
          isClient: (Number(c.needs) || 0) > 0 || (Number(c.openNeeds) || 0) > 0,
          picture: logoOf(c.logo)
        }))
        .sort((a, b) => Number(b.isClient === true) - Number(a.isClient === true) || a.o - b.o);
      redraw(K);
    }
    /* the client's first open CRM request is picked, as a click on it does, when the client is picked or when the list arrives after it;
     its team (the contact's department) becomes the team. true when a request was picked (the page is drawn again).
     A job text already pasted or read from a file is kept: no request is picked over it. */
    function pickFirst(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (!XR || S.req != null || S.pool || !S.client || S.picked1 === S.client || String(S.jd || "").trim() || S.file)
        return false;
      const held = new Set(X.needs.map(n => n.boId).filter(Boolean)),
        fi = RB.list.findIndex(b => b && b.c === S.client && !held.has(b.id));
      if (fi < 0) return false;
      const b = RB.list[fi];
      S.picked1 = S.client; /* once per client: a request the person cleared is not picked again */
      Object.assign(S, {
        req: fi,
        reqObj: { ...b },
        boId: b.id || null,
        place: b.place || null,
        tab: "crm",
        title: b.t || "",
        titled: false,
        tpl: null,
        file: false,
        jd: "",
        reqNoText: false,
        ac: [],
        w: {},
        drafted: false
      });
      if (b.team) S.team = b.team;
      loadWeights(X);
      again(K);
      readReq(K, X, b.id);
      return true;
    }
    async function readReq(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string | null | undefined} */ id) {
      S.reqBusy = true;
      S.reqErr = null;
      redraw(K);
      const r = await copyAsk("GET", "/request?id=" + encodeURIComponent(String(id)));
      if (!S.reqObj || S.reqObj.id !== id) return;
      S.reqBusy = false;
      if (!r || r.available === false || !r.request) {
        S.reqErr = (r && r.reason) || "The copy did not answer";
        return redraw(K);
      }
      const n = r.request,
        ln = reqLine(n);
      S.client = (n.client && n.client.name) || S.client;
      if (!S.titled) S.title = n.title || S.title;
      S.place = n.place || null;
      if (ln.team && S.team == null) {
        const l = (S.teams[String(S.client)] = S.teams[String(S.client)] || []);
        if (!teamsOf(X, S.client).includes(ln.team) && !l.includes(ln.team)) l.push(ln.team);
        S.team = ln.team;
      }
      const tx = n.text == null ? "" : String(n.text);
      S.jd = tx;
      S.reqNoText = !tx.trim();
      S.ntxAnim = S.reqNoText;
      S.rfold = false;
      S.fpres = null;
      S.ai = null;
      persist();
      redraw(K);
      if (XR && tx.trim()) readJd(K, X); /* the criteria are drafted from this request's own text */
    }
    const curReq = (/** @type {Needs} */ X) => (X.real ? S.reqObj : S.req != null ? X.crm[S.req] : null);
    /**
     * @param {App} K
     * @param {string} ic
     * @param {string} t
     * @param {string} [btn]
     */
    const bmsg = (K, ic, t, btn) => `<div class="o01nn-bnone">${K.ic(ic)}<span>${t}</span>${btn || ""}</div>`;
    /* real mode, CRM not connected (data.js X.crm.available false): the place says so, with no "did not answer" and no Try again */
    /* The server's reason (it may name a setting) goes to the console only. short: the narrow column, one line. */
    const BWHY = new Set();
    /**
     * @param {App} K
     * @param {Needs} X
     * @param {string | null | undefined} err
     * @param {string} [btn]
     * @param {boolean} [short]
     */
    const bfail = (K, X, err, btn, short) => {
      const why = String(err || "");
      if (why && !BWHY.has(why)) {
        BWHY.add(why);
        console.info("[app new need] CRM: " + why);
      }
      const off = X && X.crm && X.crm.available === false && X.real,
        t = off
          ? short
            ? "The CRM is not connected."
            : "The CRM is not connected. Type the client, or go on with no client."
          : short
            ? "The CRM did not answer."
            : "The CRM did not answer. Type the client, or go on with no client.";
      return short
        ? `<p class="o01nn-bline" data-nn-bfail>${K.ic(off ? "plug" : "cloud-off")}<span>${t}</span>${off ? "" : btn || ""}</p>`
        : `<div class="o01nn-bnone" data-nn-bfail>${K.ic(off ? "plug" : "cloud-off")}<span>${t}</span>${off ? "" : btn || ""}</div>`;
    };
    function reqRows(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ size) {
      if (RB.err) {
        if (!BWHY.has(RB.err)) {
          BWHY.add(RB.err);
          console.info("[app new need] copy: " + RB.err);
        }
        return `<p class="o01nn-bline" data-nn-bfail>${K.ic("cloud-off")}<span>The CRM copy did not answer.</span><button class="btn xs" data-s-rtry>${K.ic("rotate-ccw")}Try again</button></p>`;
      }
      if (RB.empty) return bmsg(K, "database", CPYEMPTY);
      if (!RB.done || (RB.busy && !RB.list.length)) return bmsg(K, "loader", "Reading the open requests of the copy");
      if (!RB.list.length)
        return bmsg(
          K,
          "inbox",
          RB.q
            ? `No open request in the CRM matches "${K.esc(RB.q)}"`
            : "No open request in the CRM. Pick a client and paste the job description."
        );
      const held = new Set(X.needs.map(n => n.boId).filter(Boolean));
      return (
        RB.list
          .map((b, i) =>
            held.has(b.id)
              ? ""
              : `<div class="o01nn-rq ${S.reqObj && S.reqObj.id === b.id ? "on" : ""}" data-s-req="${i}"><i class="o01nn-rd"></i>${logo(K, X, b.c, size)}<span class="t"><b>${K.esc(b.t || "Untitled request")}</b><small>${K.esc([b.c || "No client in the CRM", b.place, sdate(b.d)].filter(Boolean).join(" · "))}</small></span>${b.noText ? `<span class="o01nn-notx" data-s-notx>No text in the CRM</span>` : ""}</div>`
          )
          .join("") +
        (RB.list.length < RB.total
          ? `<button class="btn sm o01nn-rmore" data-s-rmore ${RB.busy ? "disabled" : ""}>${K.ic(RB.busy ? "loader" : "chevrons-down")}Show more<span class="muted num">${RB.list.length} of ${RB.total}</span></button>`
          : "")
      );
    }
    /** @param {boolean} [inJd] */
    function reqNote(/** @type {App} */ K, inJd) {
      if (!S.reqObj) return "";
      if (S.reqBusy) return bmsg(K, "loader", "Reading the request in the CRM copy");
      if (S.reqErr)
        return `<div class="o01nn-bnone" data-nn-bfail>${K.ic("cloud-off")}<span>The CRM copy did not answer.</span><button class="btn xs" data-s-qtry>${K.ic("rotate-ccw")}Try again</button></div>`;
      if (S.reqNoText)
        return inJd
          ? ""
          : bmsg(
              K,
              "file-question",
              "This request has no description in the CRM copy. Paste the job description below."
            );
      return "";
    }
    const noTextNow = () =>
      XR && S.tab === "crm" && !!S.reqObj && S.reqNoText && !S.reqBusy && !S.reqErr && !S.jd.trim();
    const ntBox = (/** @type {App} */ K) =>
      `<div class="o01nn-ntx${S.ntxAnim ? " o01nn-ntx-in" : ""}" data-s-notext role="status"><span class="tile sm t-soft">${K.ic("file-question")}</span><b>The CRM holds no job description for this request.</b><small>Paste it or upload the file. You can also go on: ${K.esc(APPBRAND.name)} then starts the search from the request's title.</small><div class="a"><button class="btn sm pri" data-s-ntpaste>${K.ic("clipboard")}Paste the text</button><button class="btn sm" data-s-upload>${K.ic("upload")}Upload a file</button></div></div>`;
    function reqFold(/** @type {App} */ K, /** @type {Needs} */ X) {
      const i = RB.list.findIndex(b => S.reqObj && b.id === S.reqObj.id),
        b = RB.list[i] || S.reqObj;
      return `<div class="o01nn-rfold"><div class="o01nn-rl sm"><div class="o01nn-rq on" data-s-req="${i}"><i class="o01nn-rd"></i>${logo(K, X, b.c, "xs")}<span class="t"><b>${K.esc(b.t || "Untitled request")}</b><small>${K.esc([b.c || "No client in the CRM", b.place, sdate(b.d)].filter(Boolean).join(" · "))}</small></span>${b.noText ? `<span class="o01nn-notx">No text in the CRM</span>` : ""}</div></div><button class="o01nn-rchg" data-s-rchg>Change</button></div>`;
    }
    /* newneed-fixes N4: the first search of a request with no text starts from what CRM holds: its title, its place, its client's sector */
    const ntSentence = () => {
      const r = S.reqObj,
        c = RC.list.find(x => x.name === (r?.c || S.client)),
        sec = c && typeof c.sector === "string" ? c.sector.trim() : "";
      return [String(r?.t || S.title || "").trim(), String(S.place || r?.place || "").trim(), sec]
        .filter(Boolean)
        .join(", ");
    };
    const cdate = (/** @type {string} */ v) => {
      const d = v ? new Date(v + "T12:00") : null;
      return d && !isNaN(d.getTime()) ? `${d.getDate()} ${MN[d.getMonth()]}` : "";
    };

    function wsrc(/** @type {Needs} */ X) {
      if (XR) Object.keys(TW).forEach(k => delete TW[k]); /* the calibration dates of TW are invented */
      if (S.wby === "review")
        return { k: "hand", ic: "scale", t: "Weights from your reviews", s: "Approved during calibration" };
      if (S.wby === "calib") {
        const n = S.pick && Array.isArray(S.pick.list) ? S.pick.list.filter(e => e && e.k !== "cannot").length : 0;
        return {
          k: "hand",
          ic: "scale",
          t: `Weights from your ${n} choice${n === 1 ? "" : "s"}`,
          s: "Calibrated on this page"
        };
      } /* calib-real r2 R5 */
      if (S.wby === "hand")
        return { k: "hand", ic: "sliders-horizontal", t: "Weights set by you", s: "Changed on this page" };
      if (S.pool || !S.client)
        return { k: "none", ic: "circle-dashed", t: "No weights yet", s: "No client: calibrate or set them by hand" };
      return calOf(X, S.client, S.team);
    }
    function loadWeights(/** @type {Needs} */ X) {
      const s = wsrc({ ...X }),
        k = s.k === "hand" ? "team" : s.k,
        base = WSET[k];
      S.w = {};
      const sc = S.ac.filter(c => !c.must);
      /* the weights of the app's own data (s.list: the team's newest need) go to the criteria of the same name; the others start at 0 */
      /** @type {Map<string, number> | null} */
      const byName = s.list ? new Map(s.list.map(x => [String(x.name).trim().toLowerCase(), x.w])) : null;
      sc.forEach(c => {
        const v = byName ? byName.get(String(c.name).trim().toLowerCase()) : base[c.id];
        S.w[c.id] = v != null ? v : 0;
      });
      norm();
    }
    /* addwin (design 02 "The add window"): the need page's add window (screen-criteria.js O01CRPOP), shared; create()
     hands what it adds to X.addCrit. */
    function winHost(/** @type {App} */ K) {
      return {
        redraw: () => again(K),
        add: (/** @type {{ name?: string, type?: string, desc?: string, w?: number, lib?: boolean }} */ o) => {
          const nm = String(o.name || "").trim();
          if (S.ac.some(c => c.name.trim().toLowerCase() === nm.toLowerCase())) return `Already in the list: ${nm}.`;
          let k = 1;
          while (S.ac.some(c => c.id === "w" + k)) k++;
          const id = "w" + k,
            must = o.type === "must";
          S.ac.push({
            id,
            name: nm,
            must,
            type: must ? "Must-have" : "Scored",
            ic: must ? "shield-check" : "gauge",
            def: o.desc || nm,
            isNew: true
          });
          if (!must) {
            S.w[id] = 0;
            setW(id, Math.max(5, Math.min(80, Math.round(o.w || 15))));
          }
          S.wby = "hand";
          S.wline = "";
          (S.winAdded = S.winAdded || []).push(id);
          if (o.lib) {
            S.libNote = id;
            if (S.libT) clearTimeout(S.libT);
            S.libT = setTimeout(() => {
              if (S.libNote === id) {
                S.libNote = null;
                if (document.querySelector("#view [data-s-libmust]")) again(K);
              }
            }, 6000);
          }
          persist();
          return "";
        }
      };
    }
    function undoRm(/** @type {App} */ K) {
      const u = S.undo;
      if (!u) return;
      S.undo = null;
      S.ac.splice(Math.min(u.at, S.ac.length), 0, u.c);
      S.w = { ...u.w };
      norm();
      persist();
      again(K);
      K.toast(`${u.c.name} is back`);
    }
    function showAdded(/** @type {HTMLElement} */ root) {
      const ids = S.winAdded || [];
      S.winAdded = null;
      const rows = ids.map(id => root.querySelector(`[data-s-row="${id}"]`)).filter(r => r !== null);
      if (!rows.length) return;
      const sc = root.scrollHeight > root.clientHeight ? root : (document.scrollingElement ?? document.documentElement),
        nx = root.querySelector("[data-s-next]"),
        bar = nx ? nx.closest(".o01nn-foot") || nx.parentElement : null;
      const box = sc === root ? root.getBoundingClientRect() : { top: 0, bottom: innerHeight },
        top = Math.max(0, box.top) + 8,
        bot = Math.min(box.bottom, innerHeight, bar ? bar.getBoundingClientRect().top : innerHeight) - 8;
      const qs = rows.map(r => r.getBoundingClientRect()),
        hi = Math.min(...qs.map(q => q.top)),
        lo = Math.max(...qs.map(q => q.bottom));
      if (lo - hi <= bot - top) {
        if (lo > bot) sc.scrollTop += lo - bot;
        else if (hi < top) sc.scrollTop -= top - hi;
        return;
      }
      sc.scrollTop += lo - bot;
      const head = [...root.querySelectorAll("section.card .mh")].find(h =>
        /Assessment criteria/.test(h.textContent ?? "")
      );
      if (!head || rows.length < 2) return;
      const n = document.createElement("span");
      n.className = "muted o01nn-addn";
      n.dataset.sAddn = "";
      n.textContent = `${rows.length} criteria added`;
      const sp = head.querySelector(".sp");
      head.insertBefore(n, sp || null);
      setTimeout(() => n.remove(), 4000);
    }
    const openWin = (/** @type {App} */ K, /** @type {Needs} */ X) => {
      S.winAdded = [];
      if (O01CRPOP) O01CRPOP.open(K, X, winHost(K));
    };
    function norm() {
      const sc = S.ac.filter(c => !c.must);
      if (!sc.length) return;
      const tot = sc.reduce((a, c) => a + (S.w[c.id] || 0), 0);
      if (!tot) {
        sc.forEach((c, i) => {
          S.w[c.id] = Math.floor(100 / sc.length) + (i < 100 % sc.length ? 1 : 0);
        });
        return;
      }
      let acc = 0;
      sc.forEach((c, i) => {
        const v = i === sc.length - 1 ? 100 - acc : Math.round((S.w[c.id] * 100) / tot);
        S.w[c.id] = Math.max(0, v);
        acc += S.w[c.id];
      });
    }
    function setW(/** @type {string} */ id, /** @type {number} */ v) {
      const sc = S.ac.filter(c => !c.must),
        rest = sc.filter(c => c.id !== id);
      if (!rest.length) {
        S.w[id] = 100;
        return;
      }
      v = Math.max(0, Math.min(100, Math.round(v)));
      const tot = rest.reduce((a, c) => a + S.w[c.id], 0);
      S.w[id] = v;
      let acc = 0;
      rest.forEach((c, i) => {
        const nv =
          i === rest.length - 1
            ? 100 - v - acc
            : tot
              ? Math.round((S.w[c.id] * (100 - v)) / tot)
              : Math.round((100 - v) / rest.length);
        S.w[c.id] = Math.max(0, nv);
        acc += S.w[c.id];
      });
    }
    function init(/** @type {App} */ K, /** @type {Needs} */ X) {
      const n = XR ? null : X.needs[0] || null,
        m = X.model;
      Object.assign(S, {
        srch: null,
        sv: "manual",
        smore: false,
        tw: null,
        boolTxt: null,
        pop: null,
        hand: false,
        sq: "",
        sanim: false
      }); /* newneed-search */
      Object.assign(S, {
        init: true,
        max: 0,
        client: null,
        team: null,
        pool: false,
        req: null,
        q: "",
        nt: false,
        ntv: "",
        teams: {},
        tab: XR || n ? "crm" : "paste",
        jd: "",
        file: false,
        tpl: null,
        title: "",
        titled: false,
        reqObj: null,
        boId: null,
        place: null,
        reqNoText: false,
        reqErr: null,
        reqBusy: false,
        closes: "",
        carry: null,
        sc: null,
        scFor: null,
        open: null,
        wby: null,
        cal: "now",
        src: new Set(["LinkedIn", "CRM"]),
        first: "now",
        rep: true,
        n: 1,
        unit: "day",
        days: new Set([1, 2, 3, 4, 5]),
        time: "07:00",
        until: "close"
      });
      /* Sample mode: the criteria of the sample need, as before. */
      /* The sample need's criteria are never shown as drafted for another need: a new need has
       no criterion until a draft really answers for its own text (readJd) or the person adds them. */
      S.pick = null;
      S.ac = [];
      S.calls = [];
      S.followUps = [];
      S.extra = "";
      S.aiSample = false;
      void m;
      S.drafted = false;
      S.w = {};
      loadWeights(X);
    }

    /* the text and its marks */
    function dets(/** @type {Needs} */ X) {
      const names = [...new Set([...clients(X).map(c => c.name), ...X.crm.map(b => b.c)])];
      return DET.map(d =>
        d.id === "client" ? { ...d, re: new RegExp(`\\b(${names.map(rx).join("|")})\\b`, "g") } : d
      );
    }
    const spans = (/** @type {Needs} */ X, /** @type {string} */ s) => {
      /** @type {{ f: string, a: number, b: number, v: string }[]} */
      const out = [];
      dets(X).forEach(d => {
        const re = d.re;
        if (!re) return;
        re.lastIndex = 0;
        let mm,
          k = 0;
        while ((mm = re.exec(s)) && (!d.max || k < d.max)) {
          if (!mm[0]) {
            re.lastIndex++;
            continue;
          }
          out.push({ f: d.id, a: mm.index, b: mm.index + mm[0].length, v: mm[0].trim() });
          k++;
        }
      });
      out.sort((x, y) => x.a - y.a || y.b - x.b);
      /** @type {typeof out} */
      const keep = [];
      let end = 0;
      for (const x of out)
        if (x.a >= end) {
          keep.push(x);
          end = x.b;
        }
      return keep;
    };
    const found = (/** @type {Needs} */ X, /** @type {string} */ s) => {
      const sp = spans(X, s);
      return dets(X).map(d => ({
        ...d,
        vals: [...new Set(sp.filter(x => x.f === d.id).map(x => x.v.replace(/^\w/, c => c.toUpperCase())))].slice(0, 4)
      }));
    };
    const mirror = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ s) => {
      let o = "",
        a = 0;
      for (const x of spans(X, s)) {
        o += K.esc(s.slice(a, x.a)) + `<mark data-f="${x.f}">${K.esc(s.slice(x.a, x.b))}</mark>`;
        a = x.b;
      }
      return o + K.esc(s.slice(a)) + "​";
    };
    const guessTitle = (/** @type {Needs} */ X, /** @type {string} */ s) => {
      const f = found(X, s).find(d => d.id === "title");
      return f && f.vals[0] ? f.vals[0] : "";
    };

    /* the search criteria drafted from the text: the fields of the people search */
    const SCIDS = ["titles", "loc", "years", "ind", "key", "lang", "skills", "rules"];
    function draftSearch(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (S.sc && S.scFor === S.jd) return;
      const f = found(X, S.jd),
        real = !XR && S.jd === reqText(K, 0);
      S.sc = SCIDS.map(id => {
        const g = X.groups.find(x => x.id === id) || { l: id, ic: "circle", inc: [], exc: [], sug: [] };
        const inc = real || id === "rules" ? [...g.inc] : [],
          exc = real || id === "rules" ? [...g.exc] : [];
        return {
          id,
          l: g.l,
          ic: g.ic,
          inc,
          exc,
          sug: (g.sug || []).filter(v => !inc.includes(v)),
          b: inc.length,
          be: exc.length
        };
      });
      S.scFor = S.jd;
    }
    const count = () => {
      let f = 1;
      (S.sc || []).forEach(g => {
        f *= 1.08 ** (g.inc.length - g.b) * 0.93 ** (g.exc.length - g.be);
      });
      return Math.max(40, Math.round((1240 * f) / 10) * 10);
    };
    const bcount = () => Math.round(count() * 0.075);
    /* The live counts of a signed-in person's search: the people search's count (POST people-search/count: a number only, nothing spent; a
     people search whose search costs answers no number) and the CRM's total for the words of the required groups (X.crm.people). Asked
     again 400 ms after the search changes; the answer of an older search is dropped. */
    /** @type {{ sig: string | null, ps: number | null, crm: number | null, busy: boolean, why: string, timer: ReturnType<typeof setTimeout> | null, out?: string[] }} */
    const LC = { sig: null, ps: null, crm: null, busy: false, why: "", timer: null };
    const lcWords = (/** @type {NewNeedSearch} */ s) =>
      reqGroups(s)
        .map(g => (kwOf(g)[0] || {}).w)
        .filter(Boolean)
        .slice(0, 3)
        .join(" ");
    /* A place or a language goes to the count as the Searches screen sends it (screen-searches.js listVal): a value of the people search's
     own list ("Antwerp" is "Antwerp Area, Belgium") or a place the picker offers, as written; any other value is left out of the count
     and named in the count's tip. */
    const lcList = (/** @type {string} */ sec, /** @type {string} */ v) => O01LISTVAL(sec, v);
    const lcFields = (/** @type {NewNeedSearch} */ s) => {
      const f = sFields(s),
        /** @type {string[]} */
        out = [];
      ["loc", "lang"].forEach(id => {
        if (!f[id]) return;
        /** @type {string[]} */
        const inc = [];
        f[id].inc.forEach(v => {
          const m = lcList(id, v);
          if (m) inc.push(m);
          else out.push(v);
        });
        if (inc.length) f[id] = { inc };
        else delete f[id];
      });
      return { f, out };
    };
    /* The one request of these fields, for the count and the first run alike: the Searches screen's body (O01PDL.body), so the default place
     (the need's place, here the place of the request it is made from, else the settings' default place) comes in the same way in both */
    const reqOf = (
      /** @type {NNFields} */ f,
      /** @type {number | null | undefined} */ at,
      /** @type {string} */ place
    ) => {
      const crit = Object.entries(f).map(([id, v]) => ({
        id,
        l: id,
        ic: "",
        inc: v.inc || [],
        exc: v.exc || [],
        range: v.range ? [v.range.min, v.range.max] : null
      }));
      return O01PDL && typeof O01PDL.body === "function"
        ? O01PDL.body(crit, null, at ?? undefined, typeof place === "string" ? place : "")
        : { criteria: { fields: f } };
    };
    /* the people search's count of these fields: { n } or { n: null, why } */
    /**
     * @param {NNFields} f
     * @param {string} [place]
     * @returns {Promise<{ n: number | null, why?: string }>}
     */
    const psCount = (f, place = S.place || "") =>
      fetch("/api/v3/people-search/count", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ criteria: reqOf(f, null, place).criteria })
      })
        .then(r => (r.ok ? r.json() : null))
        .then(j =>
          j && Number.isFinite(+j.total) && j.total !== null
            ? { n: +j.total }
            : { n: null, why: (j && j.why) || "The people search gave no count" }
        )
        .catch(() => ({ n: null, why: "The people search did not answer" }));
    function liveCounts(/** @type {App} */ K, /** @type {Needs} */ X) {
      const { f, out } = S.srch ? lcFields(S.srch) : { f: {}, out: [] },
        q = S.srch ? lcWords(S.srch) : "",
        sig = JSON.stringify([f, q]);
      LC.out = out;
      if (sig === LC.sig) return;
      LC.sig = sig;
      if (LC.timer) clearTimeout(LC.timer);
      if (!Object.keys(f).length) {
        Object.assign(LC, { ps: 0, crm: 0, busy: false, why: "" });
        return;
      }
      LC.busy = true;
      LC.timer = setTimeout(() => {
        const ps = psCount(f);
        const crm =
          X.crm && typeof X.crm.people === "function" && X.crm.available !== false && q
            ? Promise.resolve(X.crm.people({ kind: "candidates", q, page: 1 }))
                .then(a => (a && a.available !== false && Number.isFinite(Number(a.total)) ? Number(a.total) : null))
                .catch(() => null)
            : Promise.resolve(q ? null : 0);
        Promise.all([ps, crm]).then(([p, c]) => {
          if (LC.sig !== sig) return;
          Object.assign(LC, { ps: p.n, crm: c, busy: false, why: p.why || "" });
          if (!S.pop) redraw(K); /* a window is open: drawn when it closes, never over what is typed in it */
        });
      }, 400);
    }
    const cntHtml = (/** @type {App} */ K, /** @type {Needs} */ X) => {
      const sv = APPSERVICE.search;
      if (!XR)
        return `<span class="o01nn-cnt" data-s-counts data-tip="People who match in ${sv}, then in the CRM"><b class="num">${S.srch ? fmt(count()) : "0"}</b><small>in ${sv}</small><i></i><b class="num">${S.srch ? fmt(bcount()) : "0"}</b><small>in the CRM</small></span>`;
      liveCounts(K, X);
      const n = (/** @type {number | null} */ v) => (LC.busy && v == null ? "…" : v == null ? "–" : fmt(v));
      return `<span class="o01nn-cnt" data-s-counts${LC.busy ? ` aria-busy="true"` : ""} data-tip="${K.esc(LC.why || `People who match in ${sv}, then in the CRM. A count spends nothing.${LC.out && LC.out.length ? ` Not a place or language of ${sv}, so not counted: ${LC.out.join(", ")}.` : ""}`)}"><b class="num" data-s-count-ps>${n(LC.ps)}</b><small>in ${sv}</small><i></i><b class="num" data-s-count-crm>${n(LC.crm)}</b><small>in the CRM</small></span>`;
    };

    /* the runs of the search */
    const day = (/** @type {Date} */ d) => {
      const a = new Date(d);
      a.setHours(0, 0, 0, 0);
      return a;
    };
    const dlab = (/** @type {Date} */ d) => {
      const k = Math.round((day(d).getTime() - day(NOW).getTime()) / 864e5);
      return k === 0 ? `Today, ${DN[d.getDay()]}` : k === 1 ? `Tomorrow, ${DN[d.getDay()]}` : DN[d.getDay()];
    }; /* the tile's calendar mark holds the month and the date */
    const hm = (/** @type {Date} */ d) =>
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    function runs() {
      const [hh, mm] = S.time.split(":").map(Number),
        end =
          S.until === "close" && !(XR && !S.closes)
            ? XR
              ? new Date(S.closes + "T23:59")
              : new Date(2026, 11, 11, 23, 59)
            : new Date(2027, 11, 31),
        first = S.first === "now" ? new Date(NOW) : new Date(2026, 11, 5, 7, 0),
        list = [first];
      if (S.rep && S.days.size) {
        const base = day(NOW),
          mon = new Date(base);
        mon.setDate(base.getDate() - ((base.getDay() + 6) % 7));
        for (let i = 0, t = new Date(first); i < 3000 && list.length < 400; i++) {
          if (S.unit === "hour") {
            t = new Date(t.getTime() + S.n * 36e5);
          } else {
            const d = new Date(base);
            d.setDate(base.getDate() + i + 1);
            d.setHours(hh, mm, 0, 0);
            t = d;
            const k = i + 1,
              wk = Math.floor((day(d).getTime() - mon.getTime()) / (7 * 864e5));
            if (S.unit === "day" && k % S.n) continue;
            if (S.unit === "week" && wk % S.n) continue;
            if (
              S.unit === "month" &&
              (d.getDate() !== NOW.getDate() || ((d.getMonth() - NOW.getMonth() + 12) % 12) % S.n)
            )
              continue;
          }
          if (t > end) break;
          if (S.unit !== "month" && !S.days.has(t.getDay())) continue;
          if (t <= first) continue;
          list.push(t);
        }
      }
      return { list, more: list.length };
    }
    /** @type {{ [unit: string]: string }} */
    const UNITL = { hour: "hour", day: "day", week: "week", month: "month" };
    const unitL = (/** @type {string} */ u, /** @type {number} */ n) => UNITL[u] + (n > 1 ? "s" : "");
    function sentence() {
      const f = S.first === "now" ? "Now" : "Tomorrow 07:00";
      if (!S.rep) return `${f}, once`;
      /* the days by their full names; the five weekdays with more days read "weekdays and Saturday" */
      const all = S.days.size === 7,
        wd5 = [1, 2, 3, 4, 5].every(x => S.days.has(x)),
        wd = S.days.size === 5 && wd5,
        ex = [6, 0]
          .filter(x => S.days.has(x))
          .map(x => DN[x])
          .join(" and "),
        on = all
          ? ""
          : wd
            ? " on weekdays"
            : wd5
              ? ` on weekdays and ${ex}`
              : ` on ${[1, 2, 3, 4, 5, 6, 0]
                  .filter(x => S.days.has(x))
                  .map(x => DN[x])
                  .join(", ")}`;
      const ev =
        S.unit === "day" && S.n === 1
          ? wd
            ? "every weekday"
            : all
              ? "every day"
              : "every day" + on
          : `every ${S.n > 1 ? S.n + " " : ""}${unitL(S.unit, S.n)}${S.unit === "month" ? "" : on}`;
      return `${f}, then ${ev}${S.unit === "hour" ? "" : " at " + S.time}${S.until === "close" ? (XR ? (S.closes ? ", until " + cdate(S.closes) : ", until the closing date") : ", until 11 December") : ""}`;
    }

    /* ---------------- pieces ---------------- */
    const again = (/** @type {App} */ K) => {
      const r = document.querySelector("#view .scr");
      S.top = r ? r.scrollTop : 0;
      S.keep = true;
      S.quiet = true;
      K.redraw();
    };
    function head(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ st) {
      const done = st === "done",
        rq = curReq(X),
        n0 = X.needs.find(Boolean),
        t = S.title.trim() || "New need",
        sub = S.pool ? "No client · people for the pool" : [S.client, S.team].filter(Boolean).join(" · ");
      return `<header class="o01nh o01nn-hd">${S.pool ? `<span class="tile lg t-soft">${K.ic("users")}</span>` : logo(K, X, S.client, "lg")}<div class="tt"><h1 data-s-htitle>${K.esc(t)}</h1><small>${K.esc(sub || "Pick a client")}${
        !done && rq
          ? ` · ${S.place ? K.esc(S.place) + " · " : ""}from the CRM${
              rq.d ? ", " + K.esc(rq.d.replace(/^Received /, "received ").replace(/, by.*$/, "")) : ""
            }`
          : ""
      }</small></div><span class="sp"></span>
      ${n0 ? K.bfaces(n0.own, 26) : ""}${done ? (S.first === "now" ? (O01NEED && typeof O01NEED.running === "function" && O01NEED.running(X.open) ? `<span class="pill t-good"><i class="live"></i>Searching</span>` : K.pill("Open", "good", "briefcase") /* yes-reason (Y8): "Searching" only while a search of the need runs */) : `<span class="pill t-mute">${K.ic("clock")}Scheduled</span>`) : `<span class="pill t-mute">${K.ic("pencil-line")}Draft</span>`}</header>`;
    }
    function stepper(/** @type {App} */ K, /** @type {string} */ st) {
      const i = at(st);
      /* the sections of the flow as the product's tabs: named, no number; a filled section shows a check and opens on a click */
      return `<nav class="o01nn-steps" data-nn-n="${i + 1}" data-nn-m="${STEPS.length}" style="--nn-p:${(i + 1) / STEPS.length}">${STEPS.map(
        ([id, l, icn], j) => {
          const s = j === i ? "now" : j < i || (j <= S.max && st !== "done") ? "done" : "later",
            can = j <= S.max && st !== "done" && j < STEPS.length - 1 && j !== i;
          return `<${can ? "button" : "div"} class="tab o01nn-st ${s} ${j === i ? "on" : ""}" ${can ? `data-s-step="${id}"` : ""} ${j === i ? 'aria-current="step"' : ""}>${K.ic(icn)}<b>${l}</b>${s === "done" ? `<span class="o01nn-ck">${K.ic("check")}</span>` : ""}</${can ? "button" : "div"}>`;
        }
      ).join("")}</nav>`;
    }
    const jdOk = (/** @type {Needs} */ X) => !!(S.title.trim() || curReq(X) || S.carry);
    const syncNext = (/** @type {Needs} */ X) => {
      const nb = document.querySelector("#view .o01nn-ft [data-s-next]"),
        w = document.querySelector("#view [data-s-why]");
      if (!(nb instanceof HTMLButtonElement) || !(w instanceof HTMLElement)) return;
      const ok = !!(S.client || S.pool) && jdOk(X);
      nb.disabled = !ok;
      w.hidden = ok;
    };
    function foot(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ st) {
      if (st === "done") return "";
      const i = at(st),
        nx = STEPS[i + 1],
        named = st !== "jd" || jdOk(X),
        ok = !!(S.client || S.pool) && named,
        last = st === "schedule";
      return `<footer class="o01nn-ft"><button class="btn" data-s-back ${i ? "" : "disabled"}>${K.ic("arrow-left")}Back</button><span class="sp"></span>
      ${st === "jd" ? `<span class="o01nn-why muted" data-s-why ${named ? "hidden" : ""}>${K.ic("info")}Give the need a title, or pick a CRM request</span>` : ""}${last ? `<span class="o01nn-fn">${K.ic(S.src.has("LinkedIn") ? "search" : "database")}${K.esc(sentence())}</span>` : ""}<button class="btn pri" data-s-next ${ok ? "" : "disabled"}>${last ? `${K.ic("play")}Create the need and run the search` : `Next: ${nx[1].toLowerCase()}${K.ic("arrow-right")}`}</button></footer>`;
    }

    /* step 1: the client and its team, or an open request of CRM */
    function start(/** @type {App} */ K, /** @type {Needs} */ X) {
      const cs = XR ? RC.list : clients(X),
        q = S.q.trim().toLowerCase(),
        list = XR
          ? RC.list
          : clients(X).filter(
              c => !q || c.name.toLowerCase().includes(q) || c.teams.some(t => t.toLowerCase().includes(q))
            );
      const count = (/** @type {unknown} */ list, /** @type {string} */ word) =>
        Array.isArray(list) ? `${list.length} ${word}${list.length > 1 ? "s" : ""}` : `0 ${word}`;
      /** @param {Pick<CopyClient, "name" | "state" | "town"> & { needs?: Need[] | number | string, isClient?: boolean, teams?: string[] }} c */
      const card = c =>
        `<div class="o01nn-cl ${S.client === c.name && !S.pool ? "on" : ""}" data-s-client="${K.esc(c.name)}">${logo(K, X, c.name, "lg")}<span class="t"><b>${K.esc(c.name)}</b><small>${XR ? K.esc([c.isClient ? "Client in the CRM" : (c.state && c.state.label) || "Company in the CRM", c.town].filter(Boolean).join(" · ")) : `${count(c.needs, "need")} · ${count(c.teams, "team")}`}</small></span><span class="o01nn-ok">${K.ic("check")}</span></div>`;
      const pool = `<div class="o01nn-cl pool ${S.pool ? "on" : ""}" data-s-pool><span class="tile lg t-soft">${K.ic("users")}</span><span class="t"><b>No client</b><small>People for the pool</small></span><span class="o01nn-ok">${K.ic("check")}</span></div>`;
      const other =
        S.client && !cOf(X, S.client) && !(XR && RC.list.some(x => x.name === S.client)) && !S.pool
          ? `<div class="o01nn-cl on" data-s-client="${K.esc(S.client)}">${logo(K, X, S.client, "lg")}<span class="t"><b>${K.esc(S.client)}</b><small>${S.req != null ? "From the CRM request" : "Typed by hand"}</small></span><span class="o01nn-ok">${K.ic("check")}</span></div>`
          : "";
      const tms = S.client && !S.pool ? teamsOf(X, S.client) : [],
        c = cOf(X, S.client);
      const trow = (/** @type {string} */ t) => {
        const tw = XR ? teamW(X, S.client, t) : null,
          cw = XR && !tw && tms.some(x => teamW(X, S.client, x));
        const nn = c ? c.needs.filter(n => n.clientTeam === t && X.needOpen(n)) : [],
          w = tw
            ? ["good", "scale", `Weights of the ${t} team`]
            : cw
              ? ["mute", "building-2", `Weights of ${S.client}`]
              : TW[t]
                ? ["good", "scale", `Team weights, ${TW[t]}`]
                : c && c.teams.some(x => TW[x])
                  ? ["mute", "building-2", `Uses the weights of ${S.client}`]
                  : ["warn", "circle-dashed", "No weights yet"];
        return `<div class="o01nn-tm ${S.team === t ? "on" : ""}" data-s-team="${K.esc(t)}"><i class="o01nn-rd"></i><span class="tile sm t-soft">${K.ic("users-round")}</span><span class="t"><b>${K.esc(t)}</b><small>${nn.length ? nn.map(n => K.esc(n.need)).join(", ") : (S.teams[String(S.client)] || []).includes(t) ? ("New team, kept in " + K.esc(APPBRAND.name)) : "No open need"}</small>${tw ? `<small class="o01nn-tw" data-tip="${K.esc("From " + tw.need.need + ", the newest need of this team")}">${K.esc(twText(tw))}</small>` : ""}</span>${K.pill(w[2], w[0], w[1])}</div>`;
      };
      const none = `<div class="o01nn-tm ${S.team == null ? "on" : ""}" data-s-team=""><i class="o01nn-rd"></i><span class="tile sm t-soft">${K.ic("building-2")}</span><span class="t"><b>The whole client</b><small>No team of the client named</small></span>${c && c.teams.some(x => TW[x]) ? K.pill(`Uses the weights of ${S.client}`, "mute", "building-2") : K.pill("No weights yet", "warn", "circle-dashed")}</div>`;
      const reqs = XR
        ? reqRows(K, X, "sm")
        : (S.carry
            ? `<div class="o01nn-rq on" data-nn-carry><i class="o01nn-rd"></i>${logo(K, X, S.carry.c, "sm")}<span class="t"><b>${K.esc(S.carry.t)}</b><small>${K.esc(S.carry.c)} · from the CRM · paste its job description in the next step</small></span></div>`
            : "") +
          X.crm
            .map((b, i) =>
              b.on
                ? ""
                : `<div class="o01nn-rq ${S.req === i ? "on" : ""}" data-s-req="${i}"><i class="o01nn-rd"></i>${logo(K, X, b.c, "sm")}<span class="t"><b>${K.esc(b.t)}</b><small>${K.esc(b.c)} · ${K.esc(sdate(b.d))} <span class="o01nn-smp" data-tip="From the CRM: sample until the CRM is connected">sample</span></small></span>${i === X.crm.findIndex(x => !x.on) ? K.pill("New", "info") : ""}</div>`
            )
            .join("");
      return `<div class="o01nn-body">
      <div class="o01nn-col">
        <section class="card o01nn-c o01nn-in" style="--i:1"><div class="mh"><h3>Client</h3><span class="cntb">${cs.length}</span><span class="sp"></span><span class="o01nn-sync">${K.ic("database")}From CRM</span><label class="o01in q">${K.ic("search")}<input data-s-cq placeholder="Find a client or a team" value="${K.esc(S.q)}"></label></div>
          <div class="o01nn-cg">${other}${XR && RC.err ? bfail(K, X, RC.err, `<button class="btn xs" data-s-ctry>${K.ic("rotate-ccw")}Try again</button>`) : XR && RC.empty ? bmsg(K, "database", CPYEMPTY) : XR && (!RC.done || (RC.busy && !RC.list.length)) ? bmsg(K, "loader", "Reading the companies in the CRM") : ""}${list.map(card).join("")}${pool}${list.length || (XR && (RC.err || !RC.done || RC.busy)) ? "" : XR && !q ? `<div class="o01nn-none muted">${K.ic("building-2")}No company in the CRM yet. Type the name of the client.</div>` : `<div class="o01nn-none muted">${K.ic("search-x")}No client named "${K.esc(S.q)}" in the CRM</div>`}${q && !cs.some(c => c.name.toLowerCase() === q) && !X.crm.some(b => b.c.toLowerCase() === q) ? `<button class="btn sm o01nn-cnew" data-s-cnew>${K.ic("plus")}New client "${K.esc(S.q.trim())}"</button>` : ""}</div></section>
        ${
          S.pool
            ? `<section class="card o01nn-c o01nn-in o01nn-pl" style="--i:2"><span class="tile t-soft">${K.ic("users")}</span><span class="t"><b>A need with no client</b><small>The people found join the pool of consultants. No weights to take over: set them in Calibration.</small></span></section>`
            : S.client
              ? `<section class="card o01nn-c o01nn-in" style="--i:2"><div class="mh"><h3>Team of ${K.esc(S.client)}</h3><span class="cntb">${tms.length}</span><span class="sp"></span><span class="muted o01nn-rule" data-tip="${K.esc(APPBRAND.name)} takes the weights of the team. With none, those of the client. With none, it starts empty.">${K.ic("info")}Weights come from the team, or from the client when the team has none</span></div>
            <div class="o01nn-tl">${tms.map(trow).join("")}${none}
              ${
                S.nt
                  ? `<div class="o01nn-tm add"><span class="tile sm t-sky">${K.ic("plus")}</span><label class="o01in">${K.ic("users-round")}<input data-s-ntv placeholder="Name of the team, for example Procurement" value="${K.esc(S.ntv)}"></label><button class="btn sm pri" data-s-ntok>Add</button><button class="btn sm" data-s-ntno>Cancel</button></div>`
                  : `<button class="o01nn-tm add" data-s-nt><span class="tile sm t-sky">${K.ic("plus")}</span><span class="t"><b>New team</b><small>${XR ? "Typed in " + K.esc(APPBRAND.name) + ": the CRM holds no team" : "Kept with the need in " + K.esc(APPBRAND.name)}</small></span></button>`
              }</div></section>`
              : ""
        }
      </div>
      <aside class="o01nn-col">
        <section class="card o01nn-c o01nn-in" style="--i:2"><div class="mh"><h3>Open requests in the CRM</h3><span class="cntb">${XR ? Math.max(0, RB.total - (RB.list.length - RB.list.filter(b => !new Set(X.needs.map(n => n.boId).filter(Boolean)).has(b.id)).length)) : X.crm.filter(b => !b.on).length}</span></div>${XR ? `<label class="o01in o01nn-rqs">${K.ic("search")}<input data-s-rq placeholder="Find a request by its title" value="${K.esc(RB.q)}"></label>` : ""}
          <div class="o01nn-rl">${reqs}</div>
          ${XR ? reqNote(K) : ""}<div class="o01nn-rf ${curReq(X) ? "on" : ""}">${K.ic(curReq(X) ? "check-check" : "corner-down-right")}${curReq(X) ? `<span>${XR ? "Client, title, place and text" : "Client, team and text"} taken from <b>${K.esc(curReq(X)?.t)}</b></span><button class="btn xs" data-s-noreq>Clear</button>` : `<span>${XR ? "A request fills the client, the title, the place and the text" : "A request fills the client, the team and the text"}</span>`}</div></section>
        <section class="card o01nn-c o01nn-in o01nn-mini" style="--i:3"><div class="o01lab">${K.ic("history")}Last needs of ${K.esc(S.pool ? "the pool" : S.client || "this client")}</div>
          ${
            (c ? c.needs.filter(X.needOpen).concat(c.needs.filter(n => !X.needOpen(n))) : [])
              .slice(0, 3)
              .map(
                n =>
                  `<div class="o01nn-ln">${logo(K, X, n.client, "xs")}<span class="e">${K.esc(n.need)}</span>${X.needClosed(n) ? `<span class="pill t-${X.needClosed(n)?.tone === "ink" ? "ink" : "mute"}">${K.esc(X.needClosed(n)?.text)}</span>` : ""}<small class="num">${n.found} found</small></div>`
              )
              .join("") || `<span class="muted">None yet</span>`
          }</section>
      </aside></div>`;
    }

    /* step 2: the job description, pasted, uploaded, from CRM or ready-made; the fields the local model found are marked in the text */
    function foundPanel(/** @type {App} */ K, /** @type {Needs} */ X) {
      /* newneed-fixes N3: real mode never offers the sample chips; with no text there is nothing to read, and the button says why it is off */
      if (XR && !S.jd.trim())
        return `<div class="mh"><h3>Found in the text</h3></div><div class="o01nn-fe" data-s-fempty><b>Nothing to read yet</b><small>Paste or upload the job description: ${K.esc(APPBRAND.name)} marks here what it finds in it.</small></div>
      <div class="o01nn-rd2"><button class="btn sm" data-s-read disabled data-tip="Paste or upload the job description first: there is no text to read">${K.ic("sparkles")}Read the text</button></div>`;
      /* found or missing only, never a value read from the text; a reading of the AI route decides the fields it covers */
      const f = found(X, S.jd).map(d =>
          S.fpres && d.id in S.fpres ? { ...d, vals: S.fpres[d.id] ? (d.vals.length ? d.vals : ["found"]) : [] } : d
        ),
        miss = f.filter(d => !d.vals.length && d.add),
        missRows = XR ? [] : miss;
      const row = (/** @type {ReturnType<typeof found>[number]} */ d) =>
        d.vals.length
          ? `<div class="o01nn-fr" data-hf="${d.id}"><span class="o01nn-fk">${K.ic(d.id === "deg" ? "shield-check" : "check")}</span><span class="t"><b>${d.l}</b><span class="o01nn-fv"><span class="chip sm">${K.ic("check")}Found</span></span></span><small class="o01nn-to">${K.ic(d.id === "client" ? "database" : d.id === "deg" ? "shield-check" : "search")}${d.to}</small></div>`
          : d.add && !XR
            ? `<div class="o01nn-fr miss"><span class="o01nn-fk">${K.ic(d.ic)}</span><span class="t"><b>${d.l}</b><span class="o01nn-fv"><em>Not found</em>${d.add.map(v => `<button class="chip sm" data-s-fadd="${K.esc(d.id)}|${K.esc(v)}">${K.ic("plus")}${K.esc(v)}</button>`).join("")}</span></span></div>`
            : "";
      return `<div class="mh"><h3>Found in the text</h3><span class="cntb">${f.filter(d => d.vals.length).length} of ${f.length}</span></div>
      <div class="o01nn-loc" data-tip="A small decision model on this computer finds the fields at each key press. No language model is called.">${K.ic("cpu")}Read on this computer as you type</div>
      <div class="o01nn-rd2"><button class="btn sm" data-s-read ${S.ai === "busy" || !S.jd.trim() ? "disabled" : ""}>${K.ic(S.ai === "busy" ? "loader" : "sparkles")}${S.ai === "busy" ? "Reading the text" : "Read the text"}</button>${S.ai === "fail" ? `<span class="o01nn-ain">${K.ic("cloud-off")}AI unavailable. Review the text in Criteria.</span>` : S.ai === "ok" ? `<span class="o01nn-ain ok">${K.ic("check-check")}${S.aiSample ? "Review the text in Criteria" : "Job description read"}</span>` : ""}</div>${S.ai === "ok" && S.aiSample ? sline() : ""}
      ${miss.length ? `<div class="o01nn-nf">${K.ic("circle-dashed")}<span>Not found: ${miss.map(d => `<b>${d.l}</b>`).join(", ")}</span></div>` : ""}
      <div class="o01nn-fl">${f
        .filter(d => d.vals.length)
        .map(row)
        .join("")}${missRows.map(row).join("")}</div>
      <div class="o01nn-fo ${miss.length ? "" : "ok"}">${K.ic(miss.length ? "corner-down-right" : "check-check")}${miss.length ? `${miss.length} field${miss.length > 1 ? "s" : ""} to add, or leave for the criteria` : "Enough for a first draft of the criteria"}</div>`;
    }
    function jd(/** @type {App} */ K, /** @type {Needs} */ X) {
      const words = S.jd.trim() ? S.jd.trim().split(/\s+/).length : 0;
      const top =
        S.tab === "crm"
          ? XR
            ? S.rfold && S.reqObj
              ? `${reqFold(K, X)}<div class="o01nn-hint">${K.ic("clipboard")}<span>Paste the job description below. Long texts are read the same way.</span></div>`
              : `${noTextNow() ? ntBox(K) : ""}<div class="o01nn-rl sm">${reqRows(K, X, "xs")}</div>${reqNote(K, true)}`
            : `<div class="o01nn-rl sm">${X.crm.map((b, i) => (b.on ? "" : `<div class="o01nn-rq ${S.req === i ? "on" : ""}" data-s-req="${i}"><i class="o01nn-rd"></i>${logo(K, X, b.c, "xs")}<span class="t"><b>${K.esc(b.t)}</b><small>${K.esc(b.c)} · ${K.esc(sdate(b.d))} <span class="o01nn-smp">sample</span></small></span></div>`)).join("")}</div>`
          : S.tab === "paste"
            ? `<div class="o01nn-hint">${K.ic("clipboard")}<span>Paste the text the client sent. Long texts are read the same way.</span><span class="sp"></span><button class="btn xs" data-s-clear>${K.ic("eraser")}Clear the text</button></div>`
            : S.tab === "upload"
              ? S.file
                ? `<div class="o01nn-file"><span class="tile sm t-soft">${K.ic("file-text")}</span><span class="t"><b>${K.esc(S.file.name || "Job description.pdf")}</b><small>${S.file.text ? "Text taken out on this computer" : "Only text files are read today: the text below stays"}</small></span>${S.file.text ? K.pill("Read", "good", "check") : `<small class="o01nn-smp">${XR ? "not read" : "sample"}</small>`}<button class="btn icon sm" data-s-nofile data-tip="Remove">${K.ic("x")}</button></div>`
                : `<button class="o01nn-drop" data-s-upload>${K.ic("file-up")}<b>Drop a PDF or a Word file</b><small>or choose a file from this computer</small></button>`
              : `<div class="o01nn-tp">${TPL.map(t => `<div class="o01nn-tpc ${S.tpl === t.id ? "on" : ""}" data-s-tpl="${t.id}"><span class="tile sm t-soft">${K.ic("file-text")}</span><span class="t"><b>${K.esc(t.t)}</b><small class="num">Used for ${t.used} needs</small></span></div>`).join("")}</div>`;
      return `<div class="o01nn-body">
      <div class="o01nn-col"><section class="card o01nn-c o01nn-in" style="--i:1">
        <div class="tabs o01nn-tabs">${[
          ["crm", "From the CRM", "database"],
          ["paste", "Paste", "clipboard"],
          ["upload", "Upload", "upload"],
          ["ready", "Ready-made", "library"]
        ]
          .map(
            ([id, l, i]) => `<button class="tab ${S.tab === id ? "on" : ""}" data-s-tab="${id}">${K.ic(i)}${l}</button>`
          )
          .join("")}</div>
        ${top}
        <label class="o01nn-nm"><span>Name of the need</span><input data-s-title value="${K.esc(S.title)}" placeholder="The job you are looking for"></label>
        <div class="o01nn-doc" data-s-doc><div class="o01nn-dh"><span>${K.ic("file-text")}Job description</span><span class="sp"></span><span class="o01nn-key"><span><i class="m"></i>Search field</span><span><i class="g"></i>Must-have</span><span><i class="u"></i>Client in the CRM</span></span><small class="num" data-s-words>${words} words</small></div>
          <div class="o01nn-q"><div class="o01nn-hl" data-s-hl aria-hidden="true">${mirror(K, X, S.jd)}</div><textarea data-s-jd spellcheck="false" placeholder="Paste the job description here">${K.esc(S.jd)}</textarea></div></div>
      </section></div>
      <aside class="o01nn-col"><section class="card o01nn-c o01nn-in o01nn-fp" style="--i:2" data-s-found>${foundPanel(K, X)}</section></aside></div>`;
    }

    /* ---- the Search criteria card as accepted on 6 Dec (drawing 27-need-search, alternative 1, states 3 to 6).
     you can use app text box at the bottom to tweak it or you can edit the boolean"; "it is from the Job description"; "When a new need the
     search is obviously empty".
     With a text and no search answered, the card of today stays. ---- */
    /** @type {["pastCompanies" | "currentCompanies" | "schools" | "fieldsOfStudy", string, string, string][]} */
    const SMORE = [
      ["pastCompanies", "history", "Past companies", "Add a company"],
      ["currentCompanies", "building-2", "Current companies", "Add a company"],
      ["schools", "graduation-cap", "Schools", "Add a school"],
      ["fieldsOfStudy", "book-open", "Fields of study", "Add a field of study"]
    ];
    /** @type {("fr" | "nl" | "en")[]} */
    const KL = ["fr", "nl", "en"];
    /* One row per REQUIRED group (a person needs one word of each); the OPTIONAL groups (offered: true, the mark the
     search screen reads) sit under "Narrow with". The one rule of what is searched: reqGroups (the Boolean and the need's first search). ---- */
    const reqGroups = (/** @type {NewNeedSearch} */ s) => s.keywords.filter(g => !g.offered);
    /* K4: the required groups of the writer, read as the search screen reads them: the read-need answer's searchFields.key holds key.groups (the
     required ones, server rule NEED_REQUIRED_GROUPS) and key.more (the offered ones); a group already marked offered stays offered. With no
     searchFields in the answer (an older server): the first group is required, as that rule says. */
    const markReq = (/** @type {ReadNeedAnswer | null} */ r, /** @type {NewNeedSearch} */ s) => {
      const k = r && r.searchFields && r.searchFields.key,
        n = k && Array.isArray(k.groups) ? k.groups.length : 1;
      let seen = 0;
      s.keywords.forEach(g => {
        if (g.offered) return;
        if (seen < n) seen++;
        else g.offered = true;
      });
      kuReset();
      return s;
    };
    /* K12: a range of years in words. No maximum (missing, null, 0, below the minimum, or the top of the scale, 30, which sNorm
     writes for a missing one): "5 or more"; no minimum: "up to 10"; both: "5 to 15"; neither: "any number of". The unit is added by the caller. */
    const yrText = (/** @type {{ min?: number | string, max?: number | string } | null | undefined} */ y) => {
      const lo = Number(y?.min) > 0 ? Number(y?.min) : 0,
        hi = Number(y && y.max),
        hasHi = Number.isFinite(hi) && hi > 0 && hi >= lo && hi < 30;
      return lo && hasHi
        ? lo === hi
          ? `${lo}`
          : `${lo} to ${hi}`
        : lo
          ? `${lo} or more`
          : hasHi
            ? `up to ${hi}`
            : "any number of";
    };
    /** @type {{ [lang: string]: string }} */
    const KLN = { fr: "French", nl: "Dutch", en: "English" },
      KSHOW = 8,
      KG_ALL = 20; /* K3: 8 chips a row; at most 20 groups in all (the writer answers up to 8) */
    const lw = (/** @type {string | undefined} */ w) => String(w).trim().toLowerCase();
    /* K2: one word once, whatever its languages (letter case ignored); the first form is shown, with the languages that hold it */
    const kwOf = (/** @type {NewNeedKeywordGroup} */ g) => {
      /** @type {{ w: string, l: ("fr" | "nl" | "en")[] }[]} */
      const out = [];
      KL.forEach(l =>
        g[l].forEach(t => {
          const w = String(t).trim();
          if (!w) return;
          const o = out.find(x => lw(x.w) === lw(w));
          if (o) {
            if (!o.l.includes(l)) o.l.push(l);
          } else out.push({ w, l: [l] });
        })
      );
      return out;
    };
    const kwWhere = (/** @type {string[]} */ l) =>
      "Searched in " + (l.length === 3 ? "French, Dutch and English" : l.map(x => KLN[x]).join(" and ")) + " profiles";
    const kwName = (/** @type {NewNeedKeywordGroup} */ g) => g.concept.trim() || kwOf(g)[0]?.w || "Unnamed group";
    const kwAdd = (/** @type {NewNeedKeywordGroup} */ g, /** @type {string[]} */ vs) =>
      vs.forEach(v =>
        KL.forEach(l => {
          if (!g[l].some(x => lw(x) === lw(v))) g[l].push(v);
        })
      );
    const kwDel = (/** @type {NewNeedKeywordGroup} */ g, /** @type {string | undefined} */ v) =>
      KL.forEach(l => {
        g[l] = g[l].filter(x => lw(x) !== lw(v));
      });
    const kwSplit = (/** @type {string | null | undefined} */ t) =>
      String(t || "")
        .split(/[,\n;]/)
        .map(x => x.replace(/\s+/g, " ").trim())
        .filter(Boolean);
    /** @type {{ name: number | null, add: number | null, edit: string | null, all: Set<number>, open: Set<number>, fresh: number | null, newg: number | null, undo: { i: number, g: NewNeedKeywordGroup } | null }} */
    const KU = {
      name: null,
      add: null,
      edit: null,
      all: new Set(),
      open: new Set(),
      fresh: null,
      newg: null,
      undo: null
    };
    const kuReset = () =>
      Object.assign(KU, {
        name: null,
        add: null,
        edit: null,
        all: new Set(),
        open: new Set(),
        fresh: null,
        newg: null
      });
    function kwBlock(/** @type {App} */ K, /** @type {NewNeedSearch} */ s) {
      const E = K.esc,
        /** @type {number[]} */
        req = [],
        /** @type {number[]} */
        opt = [];
      s.keywords.forEach((g, i) => (g.offered ? opt : req).push(i));
      const row = (/** @type {number} */ i, /** @type {boolean} */ isOpt, /** @type {number} */ nth) => {
        const g = s.keywords[i],
          ws = kwOf(g),
          all = KU.all.has(i),
          shown = all ? ws : ws.slice(0, KSHOW),
          nm = kwName(g);
        const name =
          KU.name === i
            ? `<input class="o01sr-v in o01nn-kni" data-kname="${i}" value="${E(g.concept)}" placeholder="Name of the group" aria-label="Name of the group">`
            : `<button class="o01nn-kn" data-krn="${i}" data-tip="${E(g.from ? "From the job description: " + g.from : "Rename the group")}" aria-label="${E(nm)}: rename the group">${E(nm)}</button>`;
        const chip = (/** @type {{ w: string, l: ("fr" | "nl" | "en")[] }} */ x) =>
          KU.edit === i + "|" + lw(x.w)
            ? `<input class="o01sr-v in" data-kedit="${i}" data-v="${E(x.w)}" value="${E(x.w)}" aria-label="Edit ${E(x.w)}">`
            : `<span class="o01sr-v o01nn-kw" tabindex="0" role="button" data-kw="${i}" data-v="${E(x.w)}" data-tip="${E(kwWhere(x.l))}" aria-label="${E(x.w)}. ${kwWhere(x.l)}. Enter to edit"><span class="t">${E(x.w)}</span><button class="o01sr-v-x" data-kwx="${i}" data-v="${E(x.w)}" tabindex="-1" aria-label="Remove ${E(x.w)}">${K.ic("x")}</button></span>`;
        const more =
          ws.length > KSHOW
            ? `<button class="o01sr-v add o01nn-kmore" data-kmore="${i}" aria-expanded="${all}">${all ? "Show less" : `+${ws.length - KSHOW} more`}</button>`
            : "";
        const add =
          KU.add === i
            ? `<input class="o01sr-v in" data-kin="${i}" placeholder="A word, then Enter" aria-label="Add a word to ${E(nm)}">`
            : `<button class="o01sr-v add" data-kadd="${i}">${K.ic("plus")}Add</button>`;
        const acts = isOpt
          ? `<span class="o01nn-kac"><button class="o01nn-kab" data-kreq="${i}">Require</button><button class="o01nn-kab x" data-kclose="${i}" aria-label="Close ${E(nm)}" data-tip="Close">${K.ic("chevron-up")}</button></span>`
          : `<span class="o01nn-kac"><button class="o01nn-kab" data-kopt="${i}" data-tip="Searched only when you pick it under Narrow with">Optional</button><button class="o01nn-kab x" data-kdel="${i}" aria-label="Remove ${E(nm)}" data-tip="Remove the group">${K.ic("x")}</button></span>`;
        return `<div class="o01nn-kr${isOpt ? " opt" : ""}${S.sanim ? " o01nn-fi" : ""}" ${isOpt ? `data-kopen-row="${i}"` : `data-s-kg="${i}"`} ${KU.fresh === i ? "data-kfresh" : ""}>${nth ? `<span class="o01nn-kand" aria-hidden="true">and</span>` : ""}${name}<span class="o01nn-kany">any of</span>${shown.map(chip).join("")}${more}${add}${acts}</div>`;
      };
      const nar = opt.length
        ? `<div class="o01nn-knar" data-knarrow><small>Narrow with</small>${opt
            .filter(i => !KU.open.has(i))
            .map(i => {
              const g = s.keywords[i],
                nm = kwName(g);
              return `<span class="o01nn-kof" data-kof="${i}"><button class="o01nn-kofn" data-kreq="${i}" data-tip="${E(g.from ? "From the job description: " + g.from : "Require this group")}" aria-label="Require ${E(nm)}">${K.ic("plus")}${E(nm)} <em class="num">· ${kwOf(g).length}</em></button><button class="o01nn-kofc" data-kopen="${i}" aria-label="Open ${E(nm)} to edit its words" aria-expanded="false" data-tip="Edit its words">${K.ic("chevron-down")}</button></span>`;
            })
            .join("")}</div>${opt
            .filter(i => KU.open.has(i))
            .map(i => row(i, true, 0))
            .join("")}`
        : "";
      const newg =
        s.keywords.length < KG_ALL
          ? `<button class="o01sr-v add o01nn-knew" data-knew>${K.ic("plus")}New group</button>`
          : "";
      /* the words of the job description behind the groups, required and offered, as the other rows show theirs */
      const from = [...new Set([...req, ...opt].map(i => String(s.keywords[i].from || "").trim()).filter(Boolean))]
        .map(t => `<small class="o01nn-q">“${E(t)}”</small>`)
        .join("");
      return `<div class="o01nn-kb" data-kblock>${req.length ? req.map((i, n) => row(i, false, n)).join("") + from : `<span class="o01nn-nonejd">Not in the job description</span>`}<div class="o01nn-kfoot">${newg}</div>${nar}</div>`;
    }
    const sNorm = (/** @type {RawSearch} */ o) => {
      /**
       * @template T
       * @param {T[] | null | undefined} v
       * @returns {T[]}
       */
      const a = v => (Array.isArray(v) ? v.filter(x => x != null && x !== "") : []);
      const vals = (/** @type {(string | { value?: string, from?: string })[] | null | undefined} */ v) =>
        a(v)
          .map(x =>
            typeof x === "string"
              ? { value: x, from: "" }
              : { value: String(x.value || ""), from: String(x.from || "") }
          )
          .filter(x => x.value);
      const y = o && o.years;
      return {
        location: vals(o && o.location),
        languages: a(o && o.languages)
          .map(x =>
            typeof x === "string"
              ? { value: x, level: null, from: "" }
              : { value: String(x.value || ""), level: x.level ? String(x.level) : null, from: String(x.from || "") }
          )
          .filter(x => x.value),
        keywords: a(o && o.keywords)
          .map(g => ({
            concept: String(g.concept || ""),
            fr: a(g.fr).map(String),
            nl: a(g.nl).map(String),
            en: a(g.en).map(String),
            from: String(g.from || ""),
            ...(g.offered === true ? { offered: true } : {})
          }))
          .filter(g => g.concept || g.fr.length + g.nl.length + g.en.length),
        pastCompanies: vals(o && o.pastCompanies),
        currentCompanies: vals(o && o.currentCompanies),
        schools: vals(o && o.schools),
        fieldsOfStudy: vals(o && o.fieldsOfStudy),
        years:
          y && Number.isFinite(Number(y.min))
            ? {
                min: Math.max(0, Number(y.min)),
                max: Number.isFinite(Number(y.max)) ? Number(y.max) : 30,
                from: String(y.from || "")
              }
            : null,
        notes: a(o && o.notes).map(String)
      };
    };
    const handEd = () => !!S.srch && JSON.stringify(S.srch) !== (S.rsnap || JSON.stringify(sNorm({})));
    const sFields = (/** @type {NewNeedSearch} */ s) => {
      /** @type {NNFields} */
      const f = {},
        put = (/** @type {string} */ id, /** @type {{ value: string }[]} */ xs) => {
          const inc = [...new Set(xs.map(x => x.value).filter(Boolean))];
          if (inc.length) f[id] = { inc };
        };
      put("loc", s.location);
      put("lang", s.languages);
      const rq = reqGroups(s)
          .map(g => ({ l: g.concept.trim() || kwName(g), w: kwOf(g).map(x => x.w) }))
          .filter(g => g.w.length),
        op = s.keywords
          .filter(g => g.offered)
          .map(g => ({ label: kwName(g), words: kwOf(g).map(x => x.w) }))
          .filter(g => g.words.length);
      if (rq.length || op.length)
        f.key = {
          inc: [...new Set(rq.flatMap(g => g.w))],
          groups: rq.map(g => g.w),
          labels: rq.map(g => g.l),
          ...(op.length ? { more: op } : {})
        };
      put("pastco", s.pastCompanies);
      put("comp", s.currentCompanies);
      put("school", s.schools);
      put("field", s.fieldsOfStudy);
      if (s.years)
        f.years = {
          inc: [],
          range: { min: s.years.min || null, max: s.years.max > 0 && s.years.max < 30 ? s.years.max : null }
        };
      return f;
    };
    const boolOf = (/** @type {NewNeedSearch} */ s) =>
      reqGroups(s)
        .map(
          g =>
            "(" +
            kwOf(g)
              .map(x => `"${x.w}"`)
              .join(" OR ") +
            ")"
        )
        .join(" AND "); /* newneed-kw K2 and K8: each word once, the required groups only */
    /* the lines a change would make, read before it is applied: + added, − removed, ~ changed, per field */
    const sDiff = (/** @type {NewNeedSearch} */ a, /** @type {NewNeedSearch} */ b) => {
      /** @type {string[][]} */
      const out = [],
        /** @type {["location" | "languages" | "pastCompanies" | "currentCompanies" | "schools" | "fieldsOfStudy", string][]} */
        L = [
          ["location", "Location"],
          ["languages", "Languages"],
          ["pastCompanies", "Past companies"],
          ["currentCompanies", "Current companies"],
          ["schools", "Schools"],
          ["fieldsOfStudy", "Fields of study"]
        ];
      L.forEach(([k, l]) => {
        const A = a[k].map(x => x.value),
          B = b[k].map(x => x.value);
        B.filter(v => !A.includes(v)).forEach(v => out.push(["+", l, v]));
        A.filter(v => !B.includes(v)).forEach(v => out.push(["−", l, v]));
      });
      const tA = a.keywords.flatMap(g => [...g.fr, ...g.nl, ...g.en]),
        tB = b.keywords.flatMap(g => [...g.fr, ...g.nl, ...g.en]);
      tB.filter(v => !tA.includes(v)).forEach(v => out.push(["+", "Keywords", v]));
      tA.filter(v => !tB.includes(v)).forEach(v => out.push(["−", "Keywords", v]));
      const yr = (/** @type {NewNeedSearch["years"]} */ y) => (y ? `${yrText(y)} years` : "no range"); /* K12 */
      if (yr(a.years) !== yr(b.years)) out.push(["~", "Years of experience", `${yr(a.years)} → ${yr(b.years)}`]);
      return out;
    };
    /* today's search with the values of another added: each list keeps its values and takes the new ones; a keyword group of a new name
     is added; a range of years replaces today's */
    /** @returns {NewNeedSearch} */
    const sAdd = (/** @type {NewNeedSearch} */ a, /** @type {NewNeedSearch} */ b) => {
      const n = JSON.parse(JSON.stringify(a)),
        has = (/** @type {{ value: string }[]} */ L, /** @type {string} */ v) => L.some(x => lw(x.value) === lw(v));
      /** @type {("location" | "languages" | "pastCompanies" | "currentCompanies" | "schools" | "fieldsOfStudy")[]} */
      const keys = ["location", "languages", "pastCompanies", "currentCompanies", "schools", "fieldsOfStudy"];
      keys.forEach(k =>
        b[k].forEach(x => {
          if (!has(n[k], x.value)) n[k].push(x);
        })
      );
      b.keywords.forEach(g => {
        if (!n.keywords.some((/** @type {NewNeedKeywordGroup} */ h) => lw(kwName(h)) === lw(kwName(g))))
          n.keywords.push(g);
      });
      if (b.years) n.years = b.years;
      return n;
    };
    const YMAX = 30,
      yClamp = (/** @type {number | string} */ v) => Math.max(0, Math.min(YMAX, Math.round(Number(v) || 0)));
    function yrLine(/** @type {App} */ K, /** @type {NewNeedSearch["years"]} */ y) {
      const E = K.esc,
        an = S.yanim ? " o01nn-fi" : "",
        note = `<small class="o01nn-ynote">${y && y.from ? `“${E(y.from)}”` : y ? "Set by you" : "Not in the job description"}</small>`;
      const box = (/** @type {string} */ k, /** @type {number | string} */ v, /** @type {string} */ l) =>
        `<span class="o01nn-ys"><button data-s-yr="${k}|-1" aria-label="Fewer years ${l}">−</button><input class="num" type="number" min="0" max="${YMAX}" step="1" data-s-y${k} value="${v}"${y ? "" : ` placeholder="any"`} aria-label="Years of experience ${l}"><button data-s-yr="${k}|1" aria-label="More years ${l}">+</button></span>`;
      /* no range: the same two controls, empty; a number typed or a step of either starts the range; "Add a range" starts it at 5 to 15 */
      if (!y)
        return `<div class="o01nn-yl"><div class="o01nn-yctl${an}"><span class="o01nn-yw">from</span>${box("min", "", "at least")}<span class="o01nn-yw">to</span>${box("max", "", "at most")}<span class="o01nn-yw">years</span><button class="btn xs o01nn-yb" data-s-yset>${K.ic("plus")}Add a range</button></div>${note}</div>`;
      const lo = yClamp(y.min),
        hi = Math.max(lo, yClamp(y.max));
      return `<div class="o01nn-yl"><div class="o01nn-yctl${an}" data-s-yrs><span class="o01nn-yw">from</span>${box("min", lo, "at least")}<span class="o01nn-yw">to</span>${box("max", hi, "at most")}<span class="o01nn-yw">years</span>
      <span class="o01nn-ysl" style="--a:${lo / YMAX};--b:${hi / YMAX}"><u></u><input type="range" min="0" max="${YMAX}" step="1" value="${lo}" data-s-yh="min" aria-label="Years of experience at least"><input type="range" min="0" max="${YMAX}" step="1" value="${hi}" data-s-yh="max" aria-label="Years of experience at most"></span>
      <button class="btn xs o01nn-yb" data-s-yclr data-tip="Back to any number of years">Clear</button></div>${note}</div>`;
    }
    /* the line follows a value in place (no redraw: the focus and the drag stay); the lower value never passes the upper */
    function yrSet(/** @type {HTMLElement} */ root, /** @type {string} */ k, /** @type {number} */ v) {
      const y = S.srch && S.srch.years;
      if (!y) return;
      v = yClamp(v);
      if (k === "min") y.min = Math.min(v, yClamp(y.max));
      else y.max = Math.max(v, yClamp(y.min));
      const r = root.querySelector("[data-s-yrs]");
      if (!r) return;
      const set = (/** @type {string} */ sel, /** @type {number} */ val) => {
        const e = r.querySelector(sel);
        if (e instanceof HTMLInputElement && String(e.value) !== String(val)) e.value = String(val);
      };
      set("[data-s-ymin]", y.min);
      set("[data-s-ymax]", y.max);
      set('[data-s-yh="min"]', y.min);
      set('[data-s-yh="max"]', y.max);
      const sl = r.querySelector(".o01nn-ysl");
      if (sl instanceof HTMLElement) {
        sl.style.setProperty("--a", String(y.min / YMAX));
        sl.style.setProperty("--b", String(y.max / YMAX));
      }
      S.boolTxt = null;
    }
    function searchCard(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ headMh) {
      const txt = !!S.jd.trim(),
        s = S.srch || (txt ? sNorm({}) : null),
        E = K.esc,
        an = S.sanim ? " o01nn-fi" : "",
        q = (/** @type {string[]} */ list) =>
          [...new Set(list.filter(Boolean))].map(t => `<small class="o01nn-q">“${E(t)}”</small>`).join("");
      const row = (
        /** @type {string} */ i,
        /** @type {string} */ l,
        /** @type {string} */ v,
        /** @type {string} */ k,
        la = ""
      ) =>
        `<div class="o01nn-sr o01nn-sr2"${k ? ` data-s-row="${k}"` : ""}><span class="l">${K.ic(i)}${l}${la}</span><div class="v">${v}</div></div>`;
      const chip = (/** @type {string} */ k, /** @type {number} */ j, /** @type {string} */ t, extra = "") =>
        `<span class="chip sm${an}">${E(t)}${extra}<button data-s-xdel="${k}|${j}" data-tip="Remove">${K.ic("x")}</button></span>`;
      const add = (/** @type {string} */ k, /** @type {string} */ ph) =>
        `<label class="o01nn-ai o01nn-ai2">${K.ic("plus")}<input data-s-xadd="${k}"${k === "location" ? ' data-o01pk autocomplete="off"' : ""} placeholder="${ph}"></label>`; /* place-pick L2: Location offers the places of the people search */
      const none = (/** @type {string} */ k, /** @type {string} */ ph) =>
        `<span class="o01nn-nonejd">Not in the job description</span>${add(k, ph)}`;
      const rules = X.real ? teamRules() : (X.groups.find(g => g.id === "rules") || { exc: [] }).exc;
      const ww =
        !!O01WW &&
        (S.reading || S.sgo); /* writer-wait W2: while the writer works the card's place shows the card scene */
      const card = (/** @type {string} */ st, /** @type {string} */ inner) =>
        `<section class="card o01nn-c o01nn-in o01nn-scard${ww ? " ww-on" : ""}" style="--i:1${ww && S.wwH ? `;min-height:${S.wwH}px` : ""}" data-s-scard="${st}"${S.reading || ww ? ` inert aria-busy="true"` : ""}>${headMh}${!ww && S.sSample && S.srch ? sline() : ""}${ww ? O01WW.card("nn") : inner}</section>`;
      const wayA = (/** @type {string[]} */ [w, i, t, d]) =>
        `<a class="card hov o01way" ${w === "hand" ? "data-s-hand" : `data-s-pop="${w}"`} role="button" tabindex="0"><span class="tile t-soft">${K.ic(i)}</span><span class="t"><b>${t}</b><small>${d}</small></span></a>`;
      const WP = [
          "jd",
          "sparkles",
          "A prompt",
          K.esc(APPBRAND.name) + " detects the filters. A client brief can be attached."
        ],
        WS = ["similar", "users", "A similar profile or CV", "The search grows round after round"],
        WB = ["boolean", "braces", "A Boolean", "Your expression, searched as written"];
      const ntc = XR && S.reqNoText && !!S.reqObj && !txt; /* newneed-fixes N4 */
      if (!s)
        return card(
          "empty",
          `<div class="o01nn-stop"><span class="o01nn-by">${K.ic(ntc ? "file-question" : "sparkles")}<span>${ntc ? "The CRM holds no job description for this request. Start the search from its title, or describe the person." : "A need with no job description has <b>no search yet</b>. Start it one of these ways."}</span></span></div>
      <div class="o01box o01nn-sbox"><div class="o01q"><textarea data-s-sq rows="2" spellcheck="false" placeholder="Describe who you are looking for: a place, languages, keywords…">${E(S.sq || "")}</textarea></div>
        <div class="o01bx"><label class="btn sm" data-s-sbriefl>${K.ic("paperclip")}${S.sbrief ? E(S.sbrief.name) : "Attach a client brief"}<input type="file" data-s-sbrief hidden accept=".txt,.md,.pdf,.doc,.docx"></label><span class="muted">${K.esc(APPBRAND.name)} writes the search from your words${S.sbrief && S.sbrief.text ? " and the brief" : ""}</span><span class="sp"></span><button class="btn pri" data-s-sgo ${S.ai === "busy" ? "disabled" : ""}>${K.ic("sparkles")}${S.ai === "busy" ? K.esc(APPBRAND.name) + " writes the search" : "Write the search"}</button></div></div>
      <div class="o01nn-or2"><span>Or start from</span></div><div class="o01nn-ways">${[WS, WB, ["hand", "sliders-horizontal", "Filters by hand", `Every ${APPSERVICE.searchName} filter, one by one`]].map(wayA).join("")}</div>`
        );
      const vals = (
        /** @type {"location" | "pastCompanies" | "currentCompanies" | "schools" | "fieldsOfStudy"} */ k,
        /** @type {string} */ ph
      ) =>
        s[k].length
          ? s[k].map((x, j) => chip(k, j, x.value)).join("") + q(s[k].map(x => x.from)) + add(k, ph)
          : none(k, ph);
      const lang = s.languages.length
        ? s.languages
            .map((x, j) =>
              chip("languages", j, x.value, x.level ? `<small class="o01nn-lv" data-s-lv>${E(x.level)}</small>` : "")
            )
            .join("") +
          q(s.languages.map(x => x.from)) +
          add("languages", "Add a language")
        : none("languages", "Add a language");
      const kwRow = kwBlock(K, s); /* newneed-kw: the rows of the search screen (K1 to K7) */
      /* The note on the source sits on its own line under the controls. yrLine draws it; mountSearch's yr handlers keep it in step. */
      const y = s.years,
        rng = yrLine(K, y);
      const filled =
        SMORE.filter(([k]) => s[k].length)
          .map(([k, i, l]) => `<span class="chip sm">${K.ic(i)}${l}<b class="num">${s[k].length}</b></span>`)
          .join("") +
        (y ? `<span class="chip sm">${K.ic("clock")}Years of experience<b class="num">${yrText(y)}</b></span>` : "");
      const nFilled = SMORE.filter(([k]) => s[k].length).length + (y ? 1 : 0);
      const rest = [
        ["hourglass", "Years in the current company"],
        ["award", "Seniority"],
        ["factory", "Industries"],
        ["scroll-text", "Degrees"]
      ];
      const rulesRow = `<div class="o01nn-rules">${K.ic("shield")}<span>Always left out:</span>${rules.map(v => `<span class="chip sm x">${K.ic("ban")}${E(v)}</span>`).join("")}</div>`;
      const notes = s.notes.length
        ? `<div class="o01nn-notes" data-s-notes>${K.ic("info")}<span>${s.notes.map(E).join(" ")}</span></div>`
        : "";
      const tw = S.tw || { q: "" },
        twBox = tw.diff
          ? `<div class="o01nn-twd" data-s-twd><div class="h">${K.ic("sparkles")}<b>${K.esc(APPBRAND.name)} would change</b><small>“${E(tw.q)}”</small><span class="sp"></span><span class="o01nn-twn" data-s-twn${tw.nwhy ? ` data-tip="${E(tw.nwhy)}"` : ""}>${tw.n != null ? `<b class="num">${fmt(tw.n)}</b> people in ${APPSERVICE.search} after the change` : "No new count"}</span></div>${tw.diff.length ? `<ul>${tw.diff.map(([m, l, v]) => `<li class="${m === "+" ? "add" : m === "−" ? "rm" : "ch"}"><i>${m}</i><span>${E(l)}</span><b>${E(v)}</b></li>`).join("")}</ul>` : `<p class="muted">Nothing would change.</p>`}<div class="a"><button class="btn sm" data-s-twno>Cancel</button><button class="btn pri sm" data-s-twok ${tw.diff.length ? "" : "disabled"}>${K.ic("check")}Apply</button></div></div>`
          : tw.err
            ? `<p class="o01nn-twe" data-s-twe>${K.ic("info")}${E(tw.err)}</p>`
            : "";
      const twLine = `${twBox}<label class="o01nn-tw">${K.ic("sparkles")}<input data-s-twq placeholder="Tweak this search in your words: “also Luxembourg”, “no freelancers”" ${tw.busy ? "disabled" : ""}><span class="kbds">${tw.busy ? `<i class="o01nn-spin"></i>` : K.kbd("↵")}</span></label>`;
      const top = (/** @type {string} */ t) =>
        `<div class="o01nn-stop"><span class="o01nn-by">${K.ic("sparkles")}<span>${t}</span></span><span class="sp"></span><div class="o01nn-seg" role="tablist">${[
          ["manual", "sliders-horizontal", "Manual"],
          ["bool", "braces", "Boolean"]
        ]
          .map(
            ([v, i, l]) =>
              `<button role="tab" aria-selected="${S.sv === v}" class="${S.sv === v ? "on" : ""}" data-s-sv="${v}">${K.ic(i)}${l}</button>`
          )
          .join("")}</div></div>`;
      const tail = `${rulesRow}${twLine}<div class="o01nn-or2"><span>Or start over from</span></div><div class="o01nn-ways">${[WP, WS, WB].map(wayA).join("")}</div>`;
      if (S.sv === "bool")
        return card(
          "bool",
          `${top("Written by " + K.esc(APPBRAND.name) + " from <b>the job description</b> · the same search, as a Boolean you can edit")}${S.reading ? `<div class="o01nn-gline" data-s-gline><i class="o01nn-spin"></i><span>${K.esc(APPBRAND.name)} reads the job description…</span></div>` : ""}
      <textarea class="o01nn-bool" data-s-bool2 spellcheck="false" rows="3">${E(S.boolTxt != null ? S.boolTxt : boolOf(s))}</textarea>
      <div class="o01nn-xp"><span class="muted">${K.ic("check")}${APPSERVICE.searchHead} filters kept beside the Boolean:</span>${s.location.map(x => `<span class="chip sm">${K.ic("map-pin")}${E(x.value)}</span>`).join("")}${s.languages.length ? `<span class="chip sm">${K.ic("languages")}${E(s.languages.map(x => x.value).join(", "))}</span>` : ""}${filled}</div>${tail}`
        );
      /* The sample data keeps its drawn reading and its button: no AI call starts by itself there. */
      /* On reaching Criteria with
       a text that differs from it (after a trim), it reads again by itself when the list is empty or holds only drafted rows nobody changed (S.dtouch);
       otherwise the criteria card offers "Draft again from the text". One reading at a time: a change during a reading is read when it ends
       (readJd drops an answer for an older text, and this check runs again on the redraw). A blank text starts nothing. */
      const jtx = String(S.jd || "").trim(),
        chg = !!jtx && S.srchFor != null && String(S.srchFor).trim() !== jtx,
        autoOk = !S.ac.length || (!S.dtouch && S.ac.every(c => c.drafted));
      if (
        (X.real === true || AUTOREAD) &&
        S.ai !== "busy" &&
        jtx &&
        ((!S.srch && !S.snull && S.autoRead !== S.jd) || (chg && autoOk))
      ) {
        S.autoRead = S.jd;
        setTimeout(() => readJd(K, X), 0);
      }
      const gline =
        !S.srch || S.snull || S.reading
          ? `<div class="o01nn-gline" data-s-gline>${S.ai === "busy" ? `<i class="o01nn-spin"></i><span>${K.esc(APPBRAND.name)} reads the job description…</span>` : `${K.ic("info")}<span>${S.snull ? K.esc(APPBRAND.name) + " could not write the search from this text. Add filters by hand, or read the text again." : K.esc(APPBRAND.name) + " has not read this job description yet. Add filters by hand, or read the text."}</span><button class="btn sm" data-s-reread>${K.ic("rotate-ccw")}${S.snull ? "Read again" : "Read the text"}</button>`}</div>`
          : "";
      return card(
        "manual",
        `${top(S.srch && !S.snull ? `Written by ${K.esc(APPBRAND.name)} from <b>the job description</b>${S.req != null && !S.pool && S.tab === "crm" ? " · here it comes from the CRM" : ""}` : "The search of this job description")}${gline}
      <div class="o01nn-srl o01nn-full">${row("map-pin", "Location", vals("location", "Add a place"), "location")}${row("languages", "Languages", lang, "languages")}${row("key-round", "Keywords", kwRow, "keywords")}${S.smore ? SMORE.map(([k, i, l, ph]) => row(i, l, vals(k, ph), k)).join("") + row("clock", "Years of experience", rng, "years") : ""}</div>${notes}
      ${
        S.smore
          ? `<div class="o01nn-xp open"><button class="o01nn-xpb" data-s-smore aria-expanded="true">${K.ic("chevron-up")}Fewer filters</button><span class="muted">Then</span>${rest.map(([i, l]) => `<button class="chip sm" data-s-hand>${K.ic(i)}${l}</button>`).join("")}<button class="chip sm" data-s-hand>${K.ic("sliders-horizontal")}${Math.max(0, X.groups.length - 9)} more</button></div>`
          : `<div class="o01nn-xp"><button class="o01nn-xpb" data-s-smore aria-expanded="false">${K.ic("chevron-down")}More filters</button>${nFilled ? `<span class="muted">${nFilled} more ${nFilled === 1 ? "is" : "are"} filled from the job description:</span>${filled}` : `<span class="muted">No other filter is filled from the job description</span>`}</div>`
      }${tail}`
      );
    }
    /* the route that reads a job description; a tweak sends the sentence and the search of today (the server builder adds `tweak` and `search`) */
    /* ai-sample-line: the line of a sample answer (public/app/ui/ai-sample-line.js), drawn beside the answer it speaks of */
    const sline = () => (AiSampleLine ? AiSampleLine.html(true) : "");
    let readSample = false;
    /* the local reader's search of a sentence: the places, languages and keywords it marks, each with its own words; null when it marks none */
    const localSearch = (/** @type {string} */ text) => {
      const t = String(text || ""),
        /** @type {{ f: string, v: string, from: string }[]} */
        sp = [];
      DET.filter(d => ["loc", "lang", "key"].includes(d.id)).forEach(d => {
        const re = d.re;
        if (!re) return;
        re.lastIndex = 0;
        let mm;
        while ((mm = re.exec(t)))
          sp.push({ f: d.id, v: mm[0].trim().replace(/^\w/, c => c.toUpperCase()), from: mm[0].trim() });
      });
      const of = (/** @type {string} */ id) => {
        const seen = new Set();
        return sp.filter(x => x.f === id && !seen.has(lw(x.v)) && seen.add(lw(x.v)));
      };
      const s = sNorm({
        location: of("loc").map(x => ({ value: x.v, from: x.from })),
        languages: of("lang").map(x => ({ value: x.v, from: x.from })),
        keywords: of("key").map(x => ({ concept: x.v, en: [x.from.toLowerCase()], from: x.from }))
      });
      return s.location.length + s.languages.length + s.keywords.length ? s : null;
    };
    const sEmpty = (/** @type {NewNeedSearch | null} */ s) =>
      !s ||
      (!(
        s.location.length +
        s.languages.length +
        s.keywords.length +
        s.pastCompanies.length +
        s.currentCompanies.length +
        s.schools.length +
        s.fieldsOfStudy.length
      ) &&
        !s.years);
    /* a sample answer (no AI model set) that reads nothing from these words gives way to the local reader's search of the sentence (sample still) */
    function readSearch(/** @type {ReadNeedBody} */ body) {
      let p;
      try {
        p = AppStore.ai("read-need", body);
      } catch (e) {
        p = Promise.reject(e);
      }
      return p
        .then(r => {
          readSample = !!r && (r.searchSample ?? r.sample) === true;
          return r;
        }) /* the search card's own flag: the search's step, not read-need's */
        .then(r => (r && typeof r === "object" && r.search ? markReq(r, sNorm(r.search)) : null))
        .then(s => (readSample && sEmpty(s) && !body.tweak ? localSearch(body.text) || s : s));
    }
    /* the pop-ups of "Or start over from". A prompt: the sentence, an attached client brief, the filters Moonshine detects in them (read
     600 ms after the typing stops), "Use this search" puts that search in place of today's. A Boolean: the Boolean window of Search start,
     whose "Use this search" makes its expression the search. A similar profile: the window of Search start as it is. */
    const useBtn = (/** @type {App} */ K) =>
      `<button class="btn pri" data-s-puse>${K.ic("check")}Use this search</button>`;
    /** @type {{ t: ReturnType<typeof setTimeout> | null, key: string | null, busy: boolean, r: NewNeedSearch | null, smp: boolean }} */
    const PQ = { t: null, key: null, busy: false, r: null, smp: false };
    const pqText = () =>
      [String(S.pq || "").trim(), S.pbrief && S.pbrief.text ? S.pbrief.text.trim() : ""].filter(Boolean).join("\n\n");
    function pqDet(/** @type {App} */ K) {
      const E = K.esc,
        r = PQ.key === pqText() ? PQ.r : null;
      if (!pqText()) return `<span class="muted">Type a sentence or attach a brief: the filters show here</span>`;
      if (PQ.busy || PQ.key !== pqText())
        return `<span class="muted"><i class="o01nn-spin"></i>${K.esc(APPBRAND.name)} reads it…</span>`;
      if (!r) return `<span class="muted">No filter detected in these words</span>`;
      const ch = (/** @type {string} */ i, /** @type {string} */ l, /** @type {string} */ v) =>
        `<span class="chip sm">${K.ic(i)}<b>${l}</b>${E(v)}</span>`;
      const out = [
        ...r.location.map(x => ch("map-pin", "Location", x.value)),
        ...r.languages.map(x => ch("languages", "Language", x.value)),
        ...r.keywords.map(g => ch("key-round", "Keywords", kwName(g))),
        ...SMORE.flatMap(([k, i, l]) => r[k].map(x => ch(i, l, x.value))),
        ...(r.years ? [ch("clock", "Years of experience", yrText(r.years))] : [])
      ];
      return (out.join("") || `<span class="muted">No filter detected in these words</span>`) + (PQ.smp ? sline() : "");
    }
    function pqRead(/** @type {App} */ K) {
      const tx = pqText();
      if (PQ.t) clearTimeout(PQ.t);
      if (!tx) {
        PQ.key = null;
        PQ.r = null;
        return pqPaint(K);
      }
      PQ.t = setTimeout(() => {
        PQ.busy = true;
        PQ.key = tx;
        pqPaint(K);
        readSearch({ text: tx })
          .then(r => {
            if (PQ.key !== tx) return;
            PQ.r = r;
            PQ.smp = !!r && readSample;
          })
          .catch(() => {
            if (PQ.key === tx) PQ.r = null;
          })
          .then(() => {
            if (PQ.key === tx) {
              PQ.busy = false;
              pqPaint(K);
            }
          });
      }, 600);
      pqPaint(K);
    }
    const pqPaint = (/** @type {App} */ K) => {
      const d = document.querySelector("#view [data-s-pdet]");
      if (d) d.innerHTML = pqDet(K);
      const b = document.querySelector("#view [data-s-puse]");
      if (b instanceof HTMLButtonElement) b.disabled = !pqText();
    };
    function promptPop(/** @type {App} */ K) {
      const E = K.esc;
      return `<div class="o01ov o01nn-pop" popover="manual" data-s-close data-s-popov><div class="o01sheet w-jd o01nn-pw" role="dialog" aria-modal="true" aria-labelledby="o01nn-pwh"><header><span class="tile sm t-soft">${K.ic("sparkles")}</span><h2 id="o01nn-pwh">A prompt</h2><span class="muted">${K.esc(APPBRAND.name)} detects the filters. A client brief can be attached.</span><span class="sp"></span><button class="btn icon sm" data-s-close data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01sb"><textarea class="o01ta" data-s-npq rows="3" spellcheck="false" placeholder="Describe who you are looking for: a place, languages, keywords…">${E(S.pq || "")}</textarea>
        <div class="o01bx"><label class="btn sm" data-s-pbriefl>${K.ic("paperclip")}${S.pbrief ? E(S.pbrief.name) : "Attach a client brief"}<input type="file" data-s-pbrief hidden accept=".txt,.md,.pdf,.doc,.docx"></label><span class="muted">${K.esc(APPBRAND.name)} writes the search from your words${S.pbrief && S.pbrief.text ? " and the brief" : ""}</span></div>
        <div class="o01lab">The filters detected</div><div class="o01sg" data-s-pdet>${pqDet(K)}</div></div>
      <footer><span class="sp"></span><button class="btn" data-s-close>Cancel</button>${useBtn(K).replace("data-s-puse", `data-s-puse${pqText() ? "" : " disabled"}`)}</footer></div></div>`;
    }
    function popHtml(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (!S.pop) return "";
      if (S.pop === "jd") return promptPop(K);
      if (typeof O01SHEET !== "function") return "";
      const o = S.pop === "boolean" ? { bool: S.boolTxt != null ? S.boolTxt : S.srch ? boolOf(S.srch) : "" } : {};
      let h = O01SHEET(K, X, S.pop, o).replace(
        '<div class="o01ov" data-s-close>',
        '<div class="o01ov o01nn-pop" popover="manual" data-s-close data-s-popov>'
      );
      if (S.pop === "boolean") h = h.replace(/<button class="btn pri" data-s-run[^>]*>[\s\S]*?<\/button>/, useBtn(K));
      return h;
    }
    /* "Use this search" of a pop-up: the search of the prompt (read again when its answer is not there yet), or the Boolean as written */
    function popUse(/** @type {App} */ K, /** @type {Needs} */ X) {
      const w = S.pop,
        done = (sv = "manual") => {
          S.pop = null;
          S.tw = null;
          S.sv = sv;
          S.sanim = true;
          again(K);
          const f = document.querySelector(`#view [data-s-sv="${sv}"]`);
          if (f instanceof HTMLElement) f.focus({ preventScroll: true });
        };
      if (w === "boolean") {
        const ta = document.querySelector("#view .o01sheet [data-s-bool]"),
          v = ta instanceof HTMLTextAreaElement ? ta.value.trim() : "";
        if (!v) return K.toast("Write the Boolean first");
        S.srch = sNorm({});
        S.snull = false;
        S.sSample = false;
        S.boolTxt = v;
        return done("bool");
      }
      const tx = pqText();
      if (!tx) return;
      const put = (/** @type {NewNeedSearch | null} */ r) => {
        if (!r) return K.toast(`${APPBRAND.name} wrote no search from these words`);
        S.srch = r;
        S.snull = false;
        S.sSample = PQ.smp;
        S.boolTxt = null;
        S.pq = "";
        S.pbrief = null;
        PQ.key = null;
        PQ.r = null;
        done();
      };
      if (PQ.key === tx && !PQ.busy) return put(PQ.r);
      if (PQ.t) clearTimeout(PQ.t);
      PQ.key = tx;
      PQ.busy = true;
      pqPaint(K);
      readSearch({ text: tx })
        .then(r => {
          PQ.busy = false;
          PQ.r = r;
          PQ.smp = !!r && readSample;
          if (S.pop === "jd" && PQ.key === tx) put(r);
        })
        .catch(() => {
          PQ.busy = false;
          pqPaint(K);
          K.toast(`${APPBRAND.name} is not reached. Try again, or start from a Boolean.`);
        });
    }

    const askHtml = (/** @type {App} */ K) =>
      S.ask
        ? `<div class="o01ov" data-s-askov><div class="o01sheet o01nn-askw" role="alertdialog" aria-modal="true" aria-labelledby="o01nn-askh" aria-describedby="o01nn-askd"><header><span class="tile sm t-soft">${K.ic("rotate-ccw")}</span><h2 id="o01nn-askh">Read the text again?</h2></header>
    <p class="o01nn-askb" id="o01nn-askd">This replaces your changes.</p><footer><span class="sp"></span><button class="btn sm" data-s-askno>Keep mine</button><button class="btn sm pri" data-s-askok>Replace my changes</button></footer></div></div>`
        : "";
    function closePop(/** @type {App} */ K) {
      const w = S.pop;
      S.pop = null;
      again(K);
      const b = document.querySelector(`#view [data-s-pop="${w}"]`);
      if (b instanceof HTMLElement) b.focus({ preventScroll: true });
    }
    /* the card's own handlers: one listener per kind, on the step's root (a redraw gives a new root) */
    function mountSearch(/** @type {HTMLElement} */ root, /** @type {App} */ K, /** @type {Needs} */ X) {
      if (S.sqSel) {
        S.sqSel = false;
        const f = root.querySelector("[data-s-sq]");
        if (f instanceof HTMLTextAreaElement) {
          f.focus({ preventScroll: true });
          f.select();
        }
      } /* N4 */
      S.sanim = false;
      S.yanim = false; /* the entrance plays once, on the draw that brought the search (or the years line's new state) */
      const pv = root.querySelector("[data-s-popov]");
      if (pv instanceof HTMLElement && typeof pv.showPopover === "function") {
        try {
          pv.showPopover();
        } catch (e) {
          /* already open */
        }
        const f = pv.querySelector("textarea, .btn[data-s-close]");
        if (f instanceof HTMLElement) f.focus({ preventScroll: true });
      }
      const back = (/** @type {string} */ sel) => {
        again(K);
        const f = document.querySelector("#view " + sel);
        if (f instanceof HTMLElement) f.focus({ preventScroll: true });
      };
      const s = () => S.srch || (S.srch = sNorm({}));
      /** @type {(k: string) => k is "location" | "languages" | "pastCompanies" | "currentCompanies" | "schools" | "fieldsOfStudy"} */
      const isValueKey = k =>
        ["location", "languages", "pastCompanies", "currentCompanies", "schools", "fieldsOfStudy"].includes(k);
      /* Y3: a control of the empty range starts it at 5 to 15, with the number typed in that control when there is one */
      const yStart = (/** @type {string} */ k, /** @type {number | null} */ v) => {
        const y = (s().years = { min: 5, max: 15, from: "" });
        if (v != null) {
          v = yClamp(v);
          if (k === "min") {
            y.min = v;
            y.max = Math.max(y.max, v);
          } else {
            y.max = v;
            y.min = Math.min(y.min, v);
          }
        }
        S.yanim = true;
        S.boolTxt = null;
        back(`[data-s-y${k}]`);
      };
      root.addEventListener("click", e => {
        const tg = e.target instanceof Element ? e.target : null;
        if (S.pop && (tg?.matches("[data-s-popov]") || tg?.closest("[data-s-popov] button[data-s-close]"))) {
          e.preventDefault();
          return closePop(K);
        }
        if (S.ask && (tg?.matches("[data-s-askov]") || tg?.closest("[data-s-askno]"))) {
          e.preventDefault();
          S.ask = false;
          return back("[data-s-reread]");
        }
        if (S.pop && tg?.closest("[data-s-popov] [data-s-puse]")) {
          e.preventDefault();
          const b = tg.closest("[data-s-puse]");
          if (!(b instanceof HTMLButtonElement && b.disabled)) popUse(K, X);
          return;
        }
        if (S.ask && tg?.closest("[data-s-askok]")) {
          e.preventDefault();
          S.ask = false;
          return readJd(K, X, true);
        }
        const t = tg?.closest(
          "[data-s-sv],[data-s-smore],[data-s-xdel],[data-s-yr],[data-s-yset],[data-s-yclr],[data-s-pop],[data-s-hand],[data-s-twok],[data-s-twno],[data-s-sgo],[data-s-reread]"
        );
        if (!(t instanceof HTMLElement) || ("disabled" in t && t.disabled)) return;
        const d = t.dataset;
        e.preventDefault();
        if (d.sSv) {
          S.sv = d.sSv;
          return back(`[data-s-sv="${d.sSv}"]`);
        }
        if (t.hasAttribute("data-s-smore")) {
          S.smore = !S.smore;
          return back("[data-s-smore]");
        }
        if (d.sXdel) {
          const [k, j] = d.sXdel.split("|");
          if (!isValueKey(k)) return;
          s()[k].splice(+j, 1);
          return back(`[data-s-xadd="${k}"]`);
        }
        if (d.sYr) {
          const [k, v] = d.sYr.split("|"),
            y = s().years;
          if (!y) return yStart(k, null);
          yrSet(root, k, (k === "min" ? y.min : y.max) + +v);
          return;
        } /* Y2: in place, the others follow */
        if (t.hasAttribute("data-s-yset")) {
          s().years = { min: 5, max: 15, from: "" };
          S.yanim = true;
          S.boolTxt = null;
          return back("[data-s-ymin]");
        } /* Y3: a range to start from, then any control */
        if (t.hasAttribute("data-s-yclr")) {
          s().years = null;
          S.yanim = true;
          S.boolTxt = null;
          return back("[data-s-yset]");
        } /* Y4: "Any" stores no range */
        if (d.sPop) {
          S.pop = d.sPop;
          return again(K);
        }
        if (t.hasAttribute("data-s-hand")) {
          if (!S.srch) {
            S.srch = sNorm({});
            S.snull = false;
          }
          S.smore = true;
          return again(K);
        }
        if (t.hasAttribute("data-s-reread")) {
          if (handEd()) {
            S.ask = true;
            return back("[data-s-askno]");
          }
          return readJd(K, X);
        }
        if (t.hasAttribute("data-s-twno")) {
          S.tw = null;
          return back("[data-s-twq]");
        }
        if (t.hasAttribute("data-s-twok")) {
          S.srch = S.tw?.next ?? null;
          S.boolTxt = null;
          S.tw = null;
          S.sanim = true;
          return back("[data-s-twq]");
        }
        if (t.hasAttribute("data-s-sgo")) {
          const text = [String(S.sq || "").trim(), S.sbrief && S.sbrief.text ? S.sbrief.text.trim() : ""]
            .filter(Boolean)
            .join("\n\n");
          if (!text) return K.toast("Describe who you are looking for first");
          S.ai = "busy";
          S.wwH = wwHeight();
          S.sgo = true;
          again(K);
          const fin = () => {
            S.sgo = false;
            S.ai = "ok";
            again(K);
          }; /* writer-wait W3: the hand-over on a search, the scene stops at once otherwise */
          return readSearch({ text })
            .then(r => {
              if (r && O01WW)
                return O01WW.handover(
                  "nn",
                  wwWords(r),
                  () => {
                    S.srch = r;
                    S.sanim = true;
                    fin();
                  },
                  "#view [data-s-scard]"
                );
              if (O01WW) O01WW.stop("nn");
              S.srch = r;
              S.sanim = !!r;
              S.sSample = !!r && readSample;
              if (!r) K.toast(`${APPBRAND.name} wrote no search from these words`);
              fin();
            })
            .catch(() => {
              if (O01WW) O01WW.stop("nn");
              K.toast(`${APPBRAND.name} is not reached. Start from a Boolean or the filters by hand.`);
              fin();
            });
        }
      });
      root.addEventListener(
        "keydown",
        e => {
          if (S.ask && e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            S.ask = false;
            return back("[data-s-reread]");
          }
        },
        true
      );
      root.addEventListener(
        "keydown",
        e => {
          const t = e.target;
          if (e.key !== "Enter" || !(t instanceof HTMLInputElement) || !t.matches("[data-s-xadd],[data-s-twq]")) return;
          e.preventDefault();
          e.stopPropagation();
          const v = t.value.trim(),
            d = t.dataset;
          if (!v) return;
          if (d.sXadd) {
            if (!isValueKey(d.sXadd)) return;
            /** @type {NewNeedValue[]} */
            const L = s()[d.sXadd];
            const item = d.sXadd === "languages" ? { value: v, level: null, from: "" } : { value: v, from: "" };
            if (!L.some(x => x.value.toLowerCase() === v.toLowerCase())) L.push(item);
            return back(`[data-s-xadd="${d.sXadd}"]`);
          }
          if (t.hasAttribute("data-s-twq")) {
            const q0 = v,
              now = s();
            S.tw = { q: q0, busy: true };
            again(K);
            /* signed in: the sentence is read as a search of its own and its values are added to today's search (sAdd) */
            (XR
              ? readSearch({ text: q0 }).then(r => (r ? sAdd(now, r) : null))
              : readSearch({ text: S.jd, tweak: q0, search: now })
            )
              /* the new count: the people search's count of the changed search (signed in), else the sample's count */
              .then(nx =>
                !nx
                  ? null
                  : (XR ? psCount(lcFields(nx).f) : Promise.resolve({ n: count(), why: "" })).then(c => ({ nx, c }))
              )
              .then(a => {
                S.tw = a
                  ? { q: q0, diff: sDiff(now, a.nx), next: a.nx, n: a.c.n, nwhy: a.c.why || "" }
                  : {
                      q: q0,
                      err: `${APPBRAND.name} wrote no change from these words. Try other words, or change the fields by hand.`
                    };
              })
              .catch(() => {
                S.tw = { q: q0, err: `${APPBRAND.name} is not reached. Change the fields by hand, or try again.` };
              })
              .then(() => back(S.tw && S.tw.diff && S.tw.diff.length ? "[data-s-twok]" : "[data-s-twq]"));
          }
        },
        true
      );
      root.addEventListener("input", e => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) return;
        if (t.matches("[data-s-sq]")) S.sq = t.value;
        else if (t.matches("[data-s-npq]")) {
          S.pq = t.value;
          pqRead(K);
        } else if (t.matches("[data-s-bool2]")) {
          S.boolTxt = t.value;
          persist();
          keepDraft(X);
        } else if (t.matches("[data-s-yh]")) yrSet(root, t.dataset.sYh ?? "", Number(t.value));
      }); /* Y2: a handle, by mouse or arrow keys, moves the range and the boxes */
      /* Y2: the slider by mouse: the handle nearest the pointer follows it; on two handles at one value, the first move decides (left: the lower one).
       The keyboard stays the inputs' own (arrow keys, Home, End); the handle used keeps the focus. */
      root.addEventListener("pointerdown", e => {
        const sl = near(e, ".o01nn-ysl"),
          y = S.srch && S.srch.years;
        if (!sl || !y || e.button !== 0) return;
        e.preventDefault();
        const q = sl.getBoundingClientRect(),
          val = (/** @type {number} */ x) => yClamp(((x - q.left - 8) / Math.max(1, q.width - 16)) * YMAX),
          v0 = val(e.clientX),
          x0 = e.clientX,
          dl = Math.abs(v0 - y.min),
          dh = Math.abs(v0 - y.max);
        /** @type {string | null} */
        let k = dl < dh ? "min" : dh < dl ? "max" : y.min === y.max ? null : v0 < y.min ? "min" : "max";
        if (k) yrSet(root, k, v0);
        const mv = (/** @type {PointerEvent} */ ev) => {
          if (!k) {
            if (Math.abs(ev.clientX - x0) < 2) return;
            k = ev.clientX < x0 ? "min" : "max";
          }
          yrSet(root, k, val(ev.clientX));
        };
        const up = () => {
          sl.removeEventListener("pointermove", mv);
          sl.removeEventListener("pointerup", up);
          sl.removeEventListener("pointercancel", up);
          sl.classList.remove("drag");
          const h = sl.querySelector(`[data-s-yh="${k || "max"}"]`);
          if (h instanceof HTMLElement) h.focus({ preventScroll: true });
        };
        try {
          sl.setPointerCapture(e.pointerId);
        } catch (er) {
          /* no capture: the moves still reach the track */
        }
        sl.classList.add("drag");
        sl.addEventListener("pointermove", mv);
        sl.addEventListener("pointerup", up);
        sl.addEventListener("pointercancel", up);
      });
      /* Y2: a box takes a typed number on Enter or when it is left; the arrow keys step it */
      const yBox = (/** @type {HTMLInputElement} */ t) => {
        const k = t.hasAttribute("data-s-ymin") ? "min" : "max",
          y = S.srch && S.srch.years,
          v = String(t.value).trim();
        if (!y) {
          if (/^\d{1,2}$/.test(v)) yStart(k, +v);
          else t.value = "";
          return;
        }
        if (/^\d{1,2}$/.test(v)) yrSet(root, k, +v);
        else t.value = String(k === "min" ? y.min : y.max);
      };
      root.addEventListener("change", e => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement)) return;
        if (t.matches("[data-s-ymin],[data-s-ymax]")) yBox(t);
        /* a client brief on the empty search: a text file is read on this computer and sent with the words; another file is kept by its name */
        if (t.matches("[data-s-sbrief]") && t.files && t.files[0]) {
          const fl = t.files[0];
          if (/^text\//.test(fl.type) || /\.(txt|md|text)$/i.test(fl.name))
            fl.text()
              .then(tx => {
                S.sbrief = { name: fl.name, text: tx.slice(0, 20000) };
                again(K);
              })
              .catch(() => {
                S.sbrief = { name: fl.name, text: "" };
                again(K);
              });
          else {
            S.sbrief = { name: fl.name, text: "" };
            again(K);
          }
        }
        /* the brief of the prompt pop-up, read the same way; the filters are read again with it */
        if (t.matches("[data-s-pbrief]") && t.files && t.files[0]) {
          const fl = t.files[0],
            keep = (/** @type {string} */ tx) => {
              S.pbrief = { name: fl.name, text: tx };
              again(K);
              pqRead(K);
            };
          if (/^text\//.test(fl.type) || /\.(txt|md|text)$/i.test(fl.name))
            fl.text()
              .then(tx => keep(tx.slice(0, 20000)))
              .catch(() => keep(""));
          else keep("");
        }
      });
      root.addEventListener("keydown", e => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement) || !t.matches("[data-s-ymin],[data-s-ymax]")) return;
        const y = S.srch && S.srch.years;
        if (!y) {
          if (e.key === "Enter" || e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const k = t.hasAttribute("data-s-ymin") ? "min" : "max",
              v = String(t.value).trim();
            yStart(k, /^\d{1,2}$/.test(v) ? +v : null);
          }
          return;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          yBox(t);
        } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const k = t.hasAttribute("data-s-ymin") ? "min" : "max";
          yrSet(root, k, (k === "min" ? y.min : y.max) + (e.key === "ArrowUp" ? 1 : -1));
        }
      });
      mountKw(root, K, s, back);
    }
    /* the keyword block's own handlers (K1 to K9): one field open at a time; Enter keeps, Escape gives up; the field to type in keeps the focus */
    /** @type {{ t: ReturnType<typeof setTimeout> | undefined, on: number, K: App | undefined }} */
    const KWT = { t: undefined, on: 0, K: undefined };
    function kwToast(/** @type {App} */ K) {
      const t = document.getElementById("toast");
      if (!t) return;
      clearTimeout(KWT.t);
      t.innerHTML = `<span>Group removed</span><button data-kundo>Undo</button>`;
      t.classList.add("on");
      KWT.t = setTimeout(() => {
        t.classList.remove("on");
        KU.undo = null;
      }, 6000);
      if (!KWT.on) {
        KWT.on = 1;
        document.addEventListener("click", e => {
          if (!(e.target instanceof Element) || !e.target.closest("#toast [data-kundo]") || !KU.undo) return;
          e.preventDefault();
          const u = KU.undo;
          KU.undo = null;
          clearTimeout(KWT.t);
          t.classList.remove("on");
          if (S.srch) {
            S.srch.keywords.splice(Math.min(u.i, S.srch.keywords.length), 0, u.g);
            kuReset();
            KU.fresh = u.i;
            if (KWT.K) again(KWT.K);
            const f = document.querySelector(`#view [data-krn="${u.i}"]`);
            if (f instanceof HTMLElement) f.focus({ preventScroll: true });
          }
        });
      }
      KWT.K = K;
    }
    function mountKw(
      /** @type {HTMLElement} */ root,
      /** @type {App} */ K,
      /** @type {() => NewNeedSearch} */ s,
      /** @type {(sel: string) => void} */ back
    ) {
      const box = root.querySelector("[data-kblock]");
      if (!(box instanceof HTMLElement)) return;
      const G = (/** @type {string | number | undefined} */ i) => s().keywords[Number(i)],
        shut = () => Object.assign(KU, { name: null, add: null, edit: null }),
        reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      /* K4: a group made required comes in as a row, its height from 0 (the lines under it slide, never jump) */
      const cutTip = () => {
        if (!box.isConnected) return;
        const cut = [...box.querySelectorAll("[data-kw]")].filter(ch => {
          const t = ch.querySelector(".t");
          return t && t.scrollWidth > t.clientWidth + 1;
        });
        box.querySelectorAll("[data-kw]").forEach(ch => {
          if (!(ch instanceof HTMLElement)) return;
          const pre = ch.dataset.v + ". ",
            tip = String(ch.dataset.tip),
            has = tip.startsWith(pre),
            on = cut.includes(ch);
          if (on && !has) ch.dataset.tip = pre + tip;
          else if (!on && has) ch.dataset.tip = tip.slice(pre.length);
        });
      };
      cutTip();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(cutTip);
      const fr = box.querySelector("[data-kfresh]");
      if (fr instanceof HTMLElement) {
        KU.fresh = null;
        if (!reduce && fr.animate) {
          const h = fr.getBoundingClientRect().height;
          fr.style.overflow = "hidden";
          fr.animate(
            [
              { height: "0px", opacity: 0 },
              { height: h + "px", opacity: 1 }
            ],
            { duration: 190, easing: "cubic-bezier(.2,.7,.2,1)" }
          ).onfinish = () => {
            fr.style.overflow = "";
          };
        }
      }
      const addAll = (/** @type {string | undefined} */ i, /** @type {string} */ text) => {
        const vs = kwSplit(text);
        if (!vs.length) return;
        kwAdd(G(i), vs);
        KU.add = Number(i);
        back(`[data-kin="${i}"]`);
      };
      box.addEventListener("click", e => {
        const t = (e.target instanceof Element ? e.target : null)?.closest(
          "[data-krn],[data-kwx],[data-kmore],[data-kadd],[data-kopt],[data-kdel],[data-kreq],[data-kopen],[data-kclose],[data-knew]"
        );
        if (!(t instanceof HTMLElement) || !box.contains(t)) return;
        const d = t.dataset;
        e.preventDefault();
        e.stopPropagation();
        if (d.krn != null) {
          shut();
          KU.name = +d.krn;
          return back(`[data-kname="${d.krn}"]`);
        }
        if (d.kwx != null) {
          kwDel(G(d.kwx), d.v);
          shut();
          return back(`[data-kadd="${d.kwx}"]`);
        }
        if (d.kmore != null) {
          const i = +d.kmore;
          KU.all.has(i) ? KU.all.delete(i) : KU.all.add(i);
          return back(`[data-kmore="${i}"]`);
        }
        if (d.kadd != null) {
          shut();
          KU.add = +d.kadd;
          return back(`[data-kin="${d.kadd}"]`);
        }
        if (d.kopt != null) {
          const g = G(d.kopt);
          g.offered = true;
          shut();
          KU.open.delete(+d.kopt);
          S.boolTxt = null;
          return back(`[data-kof="${d.kopt}"] [data-kreq]`);
        }
        if (d.kdel != null) {
          const i = +d.kdel;
          KU.undo = { i, g: s().keywords[i] };
          s().keywords.splice(i, 1);
          kuReset();
          S.boolTxt = null;
          again(K);
          kwToast(K);
          const f = document.querySelector("#view [data-knew]");
          if (f instanceof HTMLElement) f.focus({ preventScroll: true });
          return;
        }
        if (d.kreq != null) {
          const i = +d.kreq;
          delete G(i).offered;
          KU.open.delete(i);
          shut();
          KU.fresh = i;
          S.boolTxt = null;
          return back(`[data-krn="${i}"]`);
        }
        if (d.kopen != null) {
          KU.open.add(+d.kopen);
          shut();
          return back(`[data-kopen-row="${d.kopen}"] [data-kadd]`);
        }
        if (d.kclose != null) {
          KU.open.delete(+d.kclose);
          shut();
          return back(`[data-kopen="${d.kclose}"]`);
        }
        if (t.hasAttribute("data-knew")) {
          s().keywords.push({ concept: "", fr: [], nl: [], en: [], from: "" });
          const i = s().keywords.length - 1;
          shut();
          KU.name = i;
          KU.newg = i;
          return back(`[data-kname="${i}"]`);
        }
      });
      /* K2: a double click on a chip edits its text in place */
      box.addEventListener("dblclick", e => {
        const tg = e.target instanceof Element ? e.target : null,
          c = tg?.closest("[data-kw]");
        if (!(c instanceof HTMLElement) || tg?.closest("[data-kwx]")) return;
        e.preventDefault();
        shut();
        KU.edit = c.dataset.kw + "|" + lw(c.dataset.v);
        back(`[data-kedit="${c.dataset.kw}"]`);
      });
      box.addEventListener(
        "keydown",
        e => {
          const t = e.target;
          if (!(t instanceof HTMLElement)) return;
          const d = t.dataset;
          /* K9: Enter and Space act on a chip (edit), Delete or Backspace removes it */
          if (d.kw != null && t.matches("[data-kw]")) {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              shut();
              KU.edit = d.kw + "|" + lw(d.v);
              return back(`[data-kedit="${d.kw}"]`);
            }
            if (e.key === "Delete" || e.key === "Backspace") {
              e.preventDefault();
              kwDel(G(d.kw), d.v);
              return back(`[data-kadd="${d.kw}"]`);
            }
            return;
          }
          if (!(t instanceof HTMLInputElement)) return;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            const i = d.kname ?? d.kin ?? d.kedit;
            const g = G(i);
            if (d.kname != null && KU.newg === Number(i) && g && !g.concept.trim() && !kwOf(g).length) {
              s().keywords.splice(Number(i), 1);
              shut();
              KU.newg = null;
              return back("[data-knew]");
            }
            shut();
            KU.newg = null;
            return back(
              d.kname != null
                ? `[data-krn="${i}"]`
                : d.kin != null
                  ? `[data-kadd="${i}"]`
                  : `[data-kw="${i}"][data-v="${CSS.escape(String(d.v))}"]`
            );
          }
          if (e.key !== "Enter") return;
          e.preventDefault();
          e.stopPropagation();
          const v = t.value.replace(/\s+/g, " ").trim();
          if (d.kname != null) {
            const i = +d.kname,
              g = G(i);
            g.concept = v.slice(0, 80);
            shut();
            if (KU.newg === i) {
              KU.newg = null;
              KU.add = i;
              return back(`[data-kin="${i}"]`);
            }
            return back(`[data-krn="${i}"]`);
          }
          if (d.kin != null) return addAll(d.kin, v);
          if (d.kedit != null) {
            const g = G(d.kedit),
              old = String(d.v);
            shut();
            if (!v) kwDel(g, old);
            else if (lw(v) !== lw(old) || v !== old)
              KL.forEach(l => {
                const j = g[l].findIndex(x => lw(x) === lw(old));
                if (j < 0) return;
                g[l][j] = v;
                g[l] = g[l].filter((x, k) => k === j || lw(x) !== lw(v));
              });
            return back(
              v
                ? `[data-kw="${d.kedit}"][data-v="${CSS.escape(kwOf(g).find(x => lw(x.w) === lw(v))?.w ?? v)}"]`
                : `[data-kadd="${d.kedit}"]`
            );
          }
        },
        true
      );
      /* K1: a comma in a typed text adds the words before it; a pasted text with commas or new lines adds every word */
      box.addEventListener("input", e => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement) || !t.matches("[data-kin]") || !/[,;]/.test(t.value)) return;
        const parts = t.value.split(/[,;]/),
          last = parts.pop() ?? "";
        const i = t.dataset.kin;
        kwAdd(G(i), kwSplit(parts.join(",")));
        KU.add = Number(i);
        back(`[data-kin="${i}"]`);
        const f = document.querySelector(`#view [data-kin="${i}"]`);
        if (f instanceof HTMLInputElement) f.value = last.trimStart();
      });
      box.addEventListener("paste", e => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement) || !t.matches("[data-kin]")) return;
        const x = e.clipboardData?.getData("text") ?? "";
        if (!/[,;\n]/.test(x)) return;
        e.preventDefault();
        addAll(t.dataset.kin, t.value + "," + x);
      });
    }

    /* step 3: the search criteria (the fields of the people search, no weight) and the assessment criteria (with weights) */
    /* crit-add F1: a criterion added by hand: the focus in its name with the placeholder selected, so what the recruiter types replaces it */
    const selName = (/** @type {Element | null} */ f) => {
      if (!(f instanceof HTMLElement)) return;
      f.focus();
      const r = document.createRange();
      r.selectNodeContents(f);
      const g = window.getSelection();
      g?.removeAllRanges();
      g?.addRange(r);
    };
    /* crit-add r2 (b): the line shows when the text differs from the one last read, nothing is being read, the list holds criteria, and Moonshine will not read
     by itself (a drafted row was changed, a hand row is there, or sample mode, which never reads by itself) */
    const staleTxt = (/** @type {Needs} */ X) => {
      const txt = String(S.jd || "").trim();
      if (!txt || S.srchFor == null || String(S.srchFor).trim() === txt || S.ai === "busy" || !S.ac.length)
        return false;
      return X.real !== true || !!S.dtouch || !S.ac.every(c => c.drafted);
    };
    const wsum = () => S.ac.filter(c => !c.must).reduce((a, c) => a + (S.w[c.id] || 0), 0);
    const SHADES = [
      "var(--chart)",
      "color-mix(in srgb, var(--chart) 75%, #fff)",
      "color-mix(in srgb, var(--chart) 50%, #fff)",
      "color-mix(in srgb, var(--chart) 25%, #fff)",
      "#4b5563",
      "#9aa3ae"
    ];
    function wstack(/** @type {App} */ K) {
      const sc = S.ac.filter(c => !c.must);
      return `<div class="o01nn-ws" data-s-wstack>${sc.map((c, i) => `<i style="flex:${Math.max(0.001, S.w[c.id])};background:${SHADES[i % SHADES.length]}" data-tip="${K.esc(c.name)}: ${S.w[c.id]}%"></i>`).join("")}</div>`;
    }
    function criteria(/** @type {App} */ K, /** @type {Needs} */ X) {
      draftSearch(K, X);
      if (!S.sv) S.sv = "manual";
      const useNew = true;
      /* newneed-fixes N4: a request with no text: the sentence box starts from what CRM holds, once per request, selected so that typing replaces it */
      if (XR && S.reqNoText && S.reqObj && !S.jd.trim() && !S.srch && S.sqFor !== S.reqObj.id) {
        S.sq = ntSentence();
        S.sqFor = S.reqObj.id;
        S.sqSel = true;
      }
      const set = (S.sc || []).filter(g => g.inc.length || g.exc.length || g.id === S.open),
        musts = S.ac.filter(c => c.must),
        sc = S.ac.filter(c => !c.must),
        src = wsrc(X);
      const grow = (
        /** @type {NewNeedSearchGroup} */ g
      ) => `<div class="o01nn-sr ${S.open === g.id ? "on" : ""}"><span class="l">${K.ic(g.ic)}${K.esc(g.l)}</span><div class="v">${g.inc.map(v => `<span class="chip sm">${K.esc(v)}<button data-s-sdel="${g.id}|inc|${K.esc(v)}" data-tip="Remove">${K.ic("x")}</button></span>`).join("")}${g.exc.map(v => `<span class="chip sm x">${K.ic("ban")}${K.esc(v)}<button data-s-sdel="${g.id}|exc|${K.esc(v)}" data-tip="Remove">${K.ic("x")}</button></span>`).join("")}
        ${
          S.open === g.id
            ? `<label class="o01nn-ai">${K.ic("plus")}<input data-s-sadd="${g.id}" placeholder="Add a value"></label>${g.sug
                .slice(0, 3)
                .map(
                  v =>
                    `<button class="chip sm o01nn-sg" data-s-ssug="${g.id}|${K.esc(v)}">${K.ic("plus")}${K.esc(v)}</button>`
                )
                .join("")}`
            : `<button class="o01nn-plus" data-s-sopen="${g.id}" data-tip="Add a value">${K.ic("plus")}</button>`
        }</div></div>`;
      const more = (S.sc || []).filter(g => !g.inc.length && !g.exc.length && g.id !== S.open);
      /* crit-clear C2: a drafted criterion = its label, under it ONE description line (what, when the answer has it) and one quiet source line; a criterion
       added by hand keeps its one line as before */
      const ccLines = (/** @type {NewNeedCriterion} */ c) =>
        !c.drafted
          ? `<small data-tip="${K.esc(c.def)}">${K.esc(c.def)}</small>`
          : `${c.what ? `<small class="o01cc-what" data-o01cc-what data-tip="${K.esc(c.what)}">${K.esc(c.what)}</small>` : ""}${c.origin === "assumed" ? `<span class="o01cc-src" data-o01cc-src>Suggested by ${K.esc(APPBRAND.name)}, not in the text</span>` : c.quote ? `<span class="o01cc-src" data-o01cc-src data-tip="${K.esc(c.quote)}">From the job text: "${K.esc(c.quote)}"</span>` : `<span class="o01cc-src" data-o01cc-src>From the job text</span>`}`;
      const mrow = (/** @type {NewNeedCriterion} */ c) =>
        `<div class="o01nn-ar must" data-s-row="${c.id}"><span class="tile sm t-ink">${K.ic(String(c.ic))}</span><span class="t"><b><span class="o01nn-ed" contenteditable="true" spellcheck="false" data-s-cname="${c.id}">${K.esc(c.name)}</span>${c.isNew ? `<span class="pill t-sky">New</span>` : ""}</b>${ccLines(c)}</span><span class="pill t-ink">${K.ic("shield-check")}Yes or no</span><button class="o01nn-x" data-s-ctype="${c.id}" data-tip="Make it a scored criterion">${K.ic("gauge")}</button><button class="o01nn-x" data-s-crm="${c.id}" data-tip="Remove">${K.ic("x")}</button><button class="o01nn-x" data-s-ropen="${c.id}" data-tip="${S.rowOpen === c.id ? "Fold" : "Open: name, what it means, kind"}" aria-expanded="${S.rowOpen === c.id}">${K.ic(S.rowOpen === c.id ? "chevron-up" : "chevron-down")}</button></div>${body(c)}`;
      const lib = (/** @type {NewNeedCriterion} */ c) =>
        S.libNote === c.id
          ? `<span class="o01nn-lib" data-s-libnote>Added as scored.<button class="btn xs" data-s-libmust="${c.id}">Make it a must-have</button></span>`
          : "";
      const body = (/** @type {NewNeedCriterion} */ c) => {
        if (S.rowOpen !== c.id || !O01CRPOP) return "";
        return `<div class="o01nn-rb" data-s-rbody="${c.id}"><label class="o01nn-rf"><span>Name</span><input data-s-rname value="${K.esc(c.name)}"></label><label class="o01nn-rf"><span>What it means</span><textarea data-s-rdef rows="3">${K.esc(c.what || c.def || "")}</textarea></label>
        <div class="o01nn-rf"><span>Kind</span><span class="o01seg"><button class="${c.must ? "on" : ""}" data-s-rkind="must">Must-have</button><button class="${c.must ? "" : "on"}" data-s-rkind="nice">Scored</button></span></div></div>`;
      };
      const srow = (
        /** @type {NewNeedCriterion} */ c
      ) => `<div class="o01nn-ar" data-s-row="${c.id}"><span class="tile sm ${c.type === "Intrinsic" ? "t-blue" : "t-soft"}">${K.ic(String(c.ic))}</span><span class="t"><b><span class="o01nn-ed" contenteditable="true" spellcheck="false" data-s-cname="${c.id}">${K.esc(c.name)}</span>${c.type === "Intrinsic" ? `<span class="pill t-info">Intrinsic</span>` : ""}${c.isNew ? `<span class="pill t-sky">New</span>` : ""}</b>${ccLines(c)}</span>
      <label class="o01nn-wr" data-tip="Weight in the score"><input type="range" min="0" max="100" step="1" value="${S.w[c.id]}" data-s-w="${c.id}"><b class="num" data-s-wv="${c.id}">${S.w[c.id]}%</b></label>${lib(c)}<button class="o01nn-x" data-s-ctype="${c.id}" data-tip="Make it a must-have">${K.ic("shield-check")}</button><button class="o01nn-x" data-s-crm="${c.id}" data-tip="Remove">${K.ic("x")}</button><button class="o01nn-x" data-s-ropen="${c.id}" data-tip="${S.rowOpen === c.id ? "Fold" : "Open: name, what it means, kind"}" aria-expanded="${S.rowOpen === c.id}">${K.ic(S.rowOpen === c.id ? "chevron-up" : "chevron-down")}</button></div>${body(c)}`;
      const have = new Set(S.ac.map(c => c.name));
      return `${window.NeedClarification.card(K, S)}${useNew ? searchCard(K, X, `<div class="mh"><h3>Search criteria</h3><span class="chip sm">No weight</span><span class="chip sm">${K.ic("search")}${APPSERVICE.searchHead} filters</span><span class="sp"></span>${cntHtml(K, X)}</div>`) : ""}<div class="o01nn-body">
      <div class="o01nn-col">
        ${
          useNew
            ? ""
            : `<section class="card o01nn-c o01nn-in" style="--i:1"><div class="mh"><h3>Search criteria</h3><span class="chip sm">No weight</span><span class="chip sm">${K.ic("search")}${APPSERVICE.searchHead} fields</span><span class="sp"></span><span class="o01nn-cnt" data-tip="People who match in ${APPSERVICE.search}, then in the CRM">${XR ? `<small>Counted when the search runs</small>` : `<b class="num">${fmt(count())}</b><small>in ${APPSERVICE.search}</small><i></i><b class="num">${fmt(bcount())}</b><small>in the CRM</small>`}</span></div>
          <div class="o01nn-srl">${set.map(grow).join("")}</div>
          <div class="o01nn-lg">${K.ic("ban")}<span>A red value leaves people out. These fields only filter the search: they carry no weight.</span></div>
          <div class="o01nn-more"><span class="muted">Add a field</span>${more
            .slice(0, 3)
            .map(g => `<button class="chip sm" data-s-sopen="${g.id}">${K.ic(g.ic)}${K.esc(g.l)}</button>`)
            .join(
              ""
            )}<button class="chip sm ${S.allf ? "on" : ""}" data-s-mf data-tip="Every field of ${APPSERVICE.search}, as in Select manually">${K.ic("sliders-horizontal")}${X.groups.length - set.length - Math.min(3, more.length)} more fields</button></div>${
            S.allf
              ? `<div class="o01nn-more o01nn-allf">${X.groups
                  .filter(g => !set.some(x => x.id === g.id) && !more.slice(0, 3).some(x => x.id === g.id))
                  .map(g => `<button class="chip sm" data-s-fpick="${g.id}">${K.ic(g.ic)}${K.esc(g.l)}</button>`)
                  .join("")}</div>`
              : ""
          }</section>`
        }
        <section class="card o01nn-c o01nn-in" style="--i:2"><div class="mh"><h3>Assessment criteria</h3><span class="cntb">${S.ac.length}</span>${S.ac.length ? `<span class="o01cc-n" data-o01cc-count>${musts.length} must-have, ${sc.length} scored</span>` : ""}<span class="sp"></span><span class="o01nn-sync">${K.ic(S.drafted ? "sparkles" : "pen-line")}${S.ai === "busy" ? K.esc(APPBRAND.name) + " reads the text" : S.drafted ? ("Drafted by " + K.esc(APPBRAND.name) + " from the text") : S.ac.length ? "Added by you" : "No criterion drafted yet"}</span>
          <button class="btn sm pri" data-s-addwin data-tip="Add criteria  N">${K.ic("plus")}Add criteria<kbd class="o01nn-kbd">N</kbd></button><button class="btn sm" data-s-read ${S.ai === "busy" || !S.jd.trim() ? "disabled" : ""}>${K.ic("sparkles")}Draft from the job text</button></div>${S.aiSample && S.ai === "ok" ? sline() : ""}
          ${S.undo ? `<p class="o01nn-none muted" data-s-undoline>${K.ic("trash-2")}Removed ${K.esc(S.undo.c.name)}.<button class="btn xs" data-s-undo>Undo  Z</button></p>` : ""}
          ${S.wline ? `<p class="o01nn-none muted" data-s-wline>${K.ic("scale")}${K.esc(S.wline)}</p>` : ""}
          ${S.ac.length ? "" : `<p class="o01nn-none muted" data-s-nocrit>${K.ic(S.ai === "busy" ? "loader" : "list-plus")}${S.ai === "busy" ? K.esc(APPBRAND.name) + " reads the text of the request" : S.ai === "fail" ? ("No criterion drafted yet: " + K.esc(APPBRAND.name) + " could not read the text now. Add criteria, or draft them again from the job text.") : (K.esc(APPBRAND.name) + " scores every person on these. Must-haves are a yes or a no; scored criteria count with a weight. Add criteria, or draft them from the job text.")}${S.ai !== "busy" ? `<span class="o01nn-emb"><button class="btn pri" data-s-addwin>${K.ic("plus")}Add criteria</button>${S.jd.trim() ? `<button class="btn" data-s-read>${K.ic("sparkles")}Draft from the job text</button>` : ""}</span>` : ""}</p>`}
          ${staleTxt(X) ? `<p class="o01nn-none muted" data-s-txchg>${K.ic("file-diff")}The job text changed since ${K.esc(APPBRAND.name)} drafted these criteria.<button class="btn xs" data-s-redraft>${K.ic("sparkles")}Draft again from the text</button></p>` : ""}
          <div class="o01nn-al"><div class="o01nn-ah"><span>Must-have, yes or no</span><span class="chip sm">${K.ic("shield")}A person who fails one is ranked below everyone who passes.</span></div>${musts.map(mrow).join("")}
            <div class="o01nn-ah"><span>Scored, with a weight</span><span class="sp"></span><b class="num ${wsum() === 100 ? "" : "bad"}" data-s-wsum>${wsum()}%</b></div>${sc.map(srow).join("")}</div>
          <p class="o01nn-lgd" data-s-legend>${K.ic("info")}<span>The AI reads each person against these words and quotes the line of the profile it relies on. You set the weight; a new scored criterion comes in at 15 and the others shrink so the sum stays 100.</span></p></section>
      </div>
      <aside class="o01nn-col">
        <section class="card o01nn-c o01nn-in" style="--i:2"><div class="o01nn-src ${src.k}"><span class="tile sm ${src.k === "none" ? "t-soft" : "t-sky"}">${K.ic(src.ic)}</span><span class="t"><b>${K.esc(src.t)}</b><small>${K.esc(src.s)}</small></span></div>
          ${wstack(K)}
          <div class="o01wl o01nn-wl">${sc.map((c, i) => `<div><span><i class="o01nn-sw" style="background:${SHADES[i % SHADES.length]}"></i><em class="e">${K.esc(c.name)}</em></span><i><u data-s-wb="${c.id}" style="width:${S.w[c.id]}%"></u></i><b class="num" data-s-wv="${c.id}">${S.w[c.id]}%</b></div>`).join("")}</div>
          ${src.k === "hand" ? `<button class="btn sm o01nn-rs" data-s-wreset>${K.ic("rotate-ccw")}Back to the weights of ${S.team && TW[S.team] ? "the team" : S.client || "the start"}</button>` : ""}
          <div class="o01nn-next">${K.ic("scale")}<span>${src.k === "none" ? "No weights to start from. Set them in Calibration." : "Check them in Calibration."}</span></div></section>
        <section class="card o01nn-c o01nn-in o01nn-how" style="--i:3"><div class="o01lab">How a person is scored</div>
          <div class="o01nn-hw"><span class="tile sm t-ink">${K.ic("shield-check")}</span><span>The AI reads each person on each criterion: met, likely, not stated or not met</span></div>
          <div class="o01nn-hw"><span class="tile sm t-soft">${K.ic("gauge")}</span><span>Each scored criterion counts with its weight</span></div>
          <div class="o01nn-hw"><span class="tile sm t-sky">${K.ic("sigma")}</span><span>The sum gives a score out of 100. A failed must-have ranks a person last</span></div></section>
      </aside></div>`;
    }

    /*
     K1/K10 entering the step asks the firm's own database for the best matches of THIS need (POST /api/v3/copy/match, frozen contract; building:
     asked again after retryAfterMs, at most 30 times), then each person's record and CV together (GET copy/person, copy/person/cv). Sample mode: the
     page's sample people, as the round of screen-criteria.js uses them, no call.
     K8 the pairs and the weights are the engine's (calib-engine.js through calib-dock.js). No AI reads a person before
     the need exists, so the profiles carry no score here: the answers teach the weights.
     K9 the picks (pair ids and pick) are S.pick and the weights S.w: both are in the form's draft (KEEP), so Back, a reload and the stepper keep them. */
    /** @type {CalState} */
    const CL = {
      key: null,
      busy: false,
      err: null,
      few: null,
      list: [],
      total: 0,
      tries: 0,
      wide: false,
      prev: null,
      dl: 0,
      slide: false,
      pop: false,
      cv: null
    };
    const calSc = () => (S.ac || []).filter(c => !c.must);
    const calR = () => {
      if (!S.pick || typeof S.pick !== "object")
        S.pick = { list: [], at: 0, skip: 0, w0: null, done: false, skipped: false };
      return S.pick;
    };
    const cyr = (/** @type {string | number | null | undefined} */ v) => {
      const m = /(\d{4})/.exec(String(v == null ? "" : v));
      return m ? m[1] : "";
    };
    const cspan = (
      /** @type {string | number | null | undefined} */ f,
      /** @type {string | number | null | undefined} */ t
    ) => {
      const a = cyr(f),
        z = cyr(t);
      return a && z ? (a === z ? a : `${a} to ${z}`) : a ? `${a} to today` : z;
    };
    const ctx = (/** @type {CopyLabel} */ v) =>
      typeof v === "string"
        ? v.trim()
        : v && typeof v === "object"
          ? String(v.name || v.language || v.label || v.title || "").trim()
          : "";
    /* one shape for a person of the step: what the card shows (no picture, no birth date, no age, no gender) and `prof`, what the score reads */
    function calSample(/** @type {App} */ K, /** @type {Person} */ p) {
      const roles = (p.positions || [])
        .slice(0, 3)
        .map(x => ({
          t: x.title || "",
          c: x.company || "",
          y: cspan(x.from, x.to),
          d: String(x.description || "").trim()
        }))
        .filter(x => x.t || x.c);
      return {
        cid: "s" + K.idx(p),
        name: p.short || p.name || "",
        title: p.headline || p.current || "",
        place: K.city(p) || "",
        years: p.years_total != null ? `${p.years_total} years` : "",
        roles,
        edu: (p.education || [])
          .map(e => (typeof e === "string" ? e : [e.degree, e.field, e.school].filter(Boolean).join(", ")))
          .filter(Boolean)
          .slice(0, 2),
        langs: [...new Set((p.languages || []).map(ctx).filter(Boolean))],
        skills: [...new Set((p.skills || []).map(ctx).filter(Boolean))],
        cv: false,
        rec: null,
        prof: p
      };
    }
    /**
     * @param {Partial<MatchLine> | null} l
     * @param {Partial<MatchPerson> | null} d
     * @param {CopyReply | null} cvA
     * @returns {CalPerson}
     */
    function calCopy(l, d, cvA) {
      l = l || {};
      d = d || {};
      const pos = Array.isArray(d.positions) ? d.positions.filter(Boolean) : [],
        rec = cvA && Array.isArray(cvA.records) && cvA.records[0] ? cvA.records[0] : null;
      const roles = (
        pos.length
          ? pos.map(x => ({
              t: x.title || "",
              c: x.company || "",
              y: cspan(x.from, x.to),
              d: String(x.description || "").trim()
            }))
          : rec
            ? (rec.experiences || []).map(x => ({ t: x.role || "", c: x.org || "", y: cspan(x.start, x.end) }))
            : []
      )
        .filter(x => x.t || x.c)
        .slice(0, 3);
      const dip = (Array.isArray(d.diplomas) ? d.diplomas : d.diplomas ? [d.diplomas] : []).map(ctx).filter(Boolean);
      const edu = (
        dip.length
          ? dip
          : rec
            ? (rec.degrees || []).map(g => [g.title, g.school, g.year].filter(Boolean).join(", "))
            : []
      )
        .filter(Boolean)
        .slice(0, 2);
      const langs = (
        Array.isArray(d.languageLevels) && d.languageLevels.length
          ? d.languageLevels.map(x => ctx(x))
          : (d.languages || l.languages || []).map(ctx)
      ).filter(Boolean);
      const skills = [...new Set((d.skills || l.skills || []).map(ctx).filter(Boolean))],
        ex = d.experience || l.experience,
        yl = ex && typeof ex === "object" ? String(ex.label || "") : "";
      const title = String(d.title || l.title || ""),
        place = [d.city || l.city, d.country || l.country].filter(Boolean).join(", ");
      return {
        cid: String(l.id || d.id),
        name: String(d.short || d.name || l.short || l.name || ""),
        title,
        place,
        years: yl && !/not stated/i.test(yl) ? yl : "",
        roles,
        edu,
        langs,
        skills,
        cv: l.hasCv === true || !!rec,
        rec,
        prof: {
          name: d.name || l.name || "",
          headline: title,
          summary: d.summary || "",
          location: place,
          skills,
          languages: langs,
          education: dip.map(t => ({ degree: t })),
          positions: pos.map(x => ({
            title: x.title || "",
            company: x.company || "",
            from: +cyr(x.from) || null,
            to: x.to ? +cyr(x.to) || null : null,
            description: x.description || ""
          }))
        }
      };
    }
    function calPeople(/** @type {App} */ K) {
      if (!XR)
        return [...K.P]
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || K.idx(a) - K.idx(b))
          .map(p => calSample(K, p));
      return CL.wide ? CL.list : CL.list.filter(p => p.cv);
    }
    const calCompany = () => {
      const c = RC.list.find(x => x.name === S.client);
      return c && c.id ? String(c.id) : null;
    };
    const calKey = () => JSON.stringify([S.title.trim(), S.jd.trim(), S.srch, S.client, CL.wide]);
    /** @param {boolean} [force] */
    /**
     * @param {App} K
     * @param {Needs} X
     * @param {boolean} [force]
     */
    async function calStart(K, X, force) {
      if (!XR) return;
      const key = calKey();
      if (!force && CL.key === key) return;
      Object.assign(CL, {
        key,
        busy: true,
        err: null,
        few: null,
        list: [],
        total: 0,
        tries: 0,
        pop: false,
        cv: null
      });
      redraw(K);
      const me = O01ME || {},
        body = {
          title: S.title.trim(),
          text: S.jd.trim(),
          spec: S.srch || null,
          date: new Date().toISOString().slice(0, 10),
          companyId: calCompany(),
          managerId: me.id != null ? String(me.id) : null,
          withCv: !CL.wide,
          limit: 30
        };
      /** @type {CopyReply} */
      let r;
      for (;;) {
        r = await copyAsk("POST", "/match", body);
        if (CL.key !== key) return;
        if (r && r.available === true && r.building === true) {
          if (++CL.tries >= 30) {
            r = {
              available: false,
              reason: "The search of your database is still being prepared. Try again in a minute."
            };
            break;
          }
          await new Promise(f => setTimeout(f, Math.max(100, Math.min(15000, Number(r.retryAfterMs) || 1000))));
          if (CL.key !== key) return;
          continue;
        }
        break;
      }
      if (!r || r.available !== true || !Array.isArray(r.people)) {
        CL.busy = false;
        CL.err = (r && r.reason) || "The search of your database did not answer";
        return redraw(K);
      }
      const ppl = r.people.filter(p => p && p.id).slice(0, 30);
      const det = await Promise.all(
        ppl.map(p =>
          Promise.all([
            copyAsk("GET", "/person?id=" + encodeURIComponent(p.id)),
            copyAsk("GET", "/person/cv?person=" + encodeURIComponent(p.id))
          ])
        )
      );
      if (CL.key !== key) return;
      CL.list = ppl.map((p, i) =>
        calCopy(
          p,
          det[i][0] && det[i][0].available !== false ? (det[i][0].person ?? null) : null,
          det[i][1] && det[i][1].available !== false ? det[i][1] : null
        )
      );
      CL.total = CL.list.filter(p => p.cv).length;
      if (!CL.wide && CL.total < 1) {
        CL.few = { n: CL.total, more: 0 };
        const r2 = await copyAsk("POST", "/match", { ...body, withCv: false });
        if (CL.key !== key) return;
        CL.few.more = r2 && r2.available === true && Array.isArray(r2.people) ? r2.people.length : 0;
        /* too few with a CV and enough without: the choices start at once with people without a CV, and a line says so */
        if (CL.few.more >= 1) {
          CL.wide = true;
          CL.auto = true;
          return calStart(K, X, true);
        }
      }
      CL.busy = false;
      redraw(K);
    }
    const calReset = () => {
      const R = calR();
      const w0 = R.w0;
      if (w0)
        Object.keys(w0).forEach(id => {
          if (S.w[id] != null) S.w[id] = w0[id];
        });
      if ("wby0" in R && S.wby === "calib") S.wby = R.wby0 ?? null;
      S.pick = { list: [], at: 0, skip: 0, w0: null, done: false, skipped: false };
      CL.prev = null;
      CL.dl = 0;
    };

    function calCard(
      /** @type {App} */ K,
      /** @type {CalPerson} */ p,
      /** @type {string} */ side,
      /** @type {string[]} */ kw
    ) {
      const sec = (/** @type {string} */ l, /** @type {string} */ body) =>
        body ? `<div class="o01cal-sec" data-cal-sec><div class="o01lab">${l}</div>${body}</div>` : "";
      const mk = (/** @type {string} */ s) =>
        kw.some(w => {
          const a = s.toLowerCase();
          return a.includes(w) || w.includes(a);
        });
      const meta = [
        p.place ? `<span>${K.ic("map-pin")}${K.esc(p.place)}</span>` : "",
        p.years ? `<span>${K.ic("clock")}${K.esc(p.years)}</span>` : ""
      ]
        .filter(Boolean)
        .join("");
      return `<article class="o01cal-pf" data-cal-card="${side}"><header class="o01cal-ph"><span class="o01cal-ab">${side}</span><span class="t"><b data-cal-name>${K.esc(p.name)}</b>${p.title ? `<small data-cal-title>${K.esc(p.title)}</small>` : ""}</span>${p.cv ? `<button class="chip sm o01cal-cv" data-cal-cv="${K.esc(p.cid)}">${K.ic("file-text")}CV</button>` : ""}</header>
      ${meta ? `<div class="o01cal-meta">${meta}</div>` : ""}
      ${sec("Last roles", p.roles.map(x => `<div class="o01cal-ro" data-cal-role><b>${K.esc(x.t || x.c)}</b><small>${K.esc([x.t ? x.c : "", x.y].filter(Boolean).join(" · "))}</small></div>`).join(""))}
      ${sec("Education", p.edu.map(t => `<div class="o01cal-ed">${K.esc(t)}</div>`).join(""))}
      ${sec(
        "Languages",
        p.langs.length
          ? `<div class="o01cal-ch">${p.langs
              .slice(0, 6)
              .map(t => `<span class="chip sm">${K.esc(t)}</span>`)
              .join("")}</div>`
          : ""
      )}
      ${sec(
        "Skills",
        p.skills.length
          ? `<div class="o01cal-ch">${p.skills
              .slice(0, 8)
              .map(t => `<span class="chip sm o01cal-sk ${mk(t) ? "on" : ""}" data-cal-skill>${K.esc(t)}</span>`)
              .join("")}</div>`
          : ""
      )}</article>`;
    }
    function calWeights(/** @type {App} */ K, /** @type {NewNeedCriterion[]} */ sc) {
      const fresh = CL.prev && Date.now() - CL.dl < 2000;
      return `<section class="card o01nn-c o01nn-in" style="--i:2" data-cal-weights><div class="mh"><h3>Weights</h3><span class="sp"></span><span class="muted num" data-cal-total>Total ${sc.reduce((a, c) => a + (S.w[c.id] || 0), 0)}</span></div><p class="o01cal-wsrc muted" data-cal-wsrc>${K.esc(wsrc(data(K)).t)}</p>
      ${wstack(K)}<div class="o01wl o01nn-wl o01cal-wl">${sc
        .map((c, i) => {
          const d = fresh ? (S.w[c.id] || 0) - (CL.prev?.[c.id] || 0) : 0;
          return `<div><span><i class="o01nn-sw" style="background:${SHADES[i % SHADES.length]}"></i><em class="e">${K.esc(c.name)}</em></span><i><u data-cal-wb="${c.id}" style="width:${S.w[c.id] || 0}%"></u></i><b class="num" data-cal-wv="${c.id}">${S.w[c.id] || 0}%</b>${d ? `<em class="o01cal-d ${d > 0 ? "up" : "dn"}">${d > 0 ? "+" : ""}${d}</em>` : `<span class="o01cal-dz"></span>`}</div>`;
        })
        .join("")}</div></section>`;
    }
    function calSide(/** @type {App} */ K, /** @type {CalPerson[]} */ ppl) {
      const n = ppl.length,
        db = XR
          ? `<b class="num">${CL.wide ? n : CL.total}</b> best matches${CL.wide ? "" : " with a CV"}`
          : `<b class="num">${n}</b> sample people`;
      const pop = CL.pop
        ? `<div class="o01cal-pop" data-cal-pop role="dialog" aria-label="The people of the choices">${ppl.map(p => `<div data-cal-who><b>${K.esc(p.name)}</b><small>${K.esc(p.title)}</small></div>`).join("")}</div>`
        : "";
      const who = CL.cv ? ppl.find(p => p.cid === CL.cv) || CL.list.find(p => p.cid === CL.cv) : null,
        rec = who && who.rec;
      const side = who
        ? `<section class="card o01nn-c o01cal-side" data-cal-side role="dialog" aria-label="CV of ${K.esc(who.name)}"><div class="mh"><h3>${K.esc(who.name)}</h3><span class="sp"></span><button class="btn xs icon" data-cal-cvx aria-label="Close">${K.ic("x")}</button></div>
      ${
        rec
          ? `<div class="o01cal-file">${K.ic("file-text")}<span>${K.esc(rec.name || "CV")}</span></div>${rec.role ? `<p class="o01cal-cvr">${K.esc(rec.role)}</p>` : ""}
      ${
        (rec.experiences || []).length
          ? `<div class="o01lab">Experience in the CV</div>${(rec.experiences || [])
              .slice(0, 8)
              .map(
                x =>
                  `<div class="o01cal-ro"><b>${K.esc(x.role || x.org || "")}</b><small>${K.esc([x.role ? x.org : "", cspan(x.start, x.end), x.place].filter(Boolean).join(" · "))}</small></div>`
              )
              .join("")}`
          : ""
      }
      ${(rec.degrees || []).length ? `<div class="o01lab">Degrees</div>${(rec.degrees || []).map(g => `<div class="o01cal-ed">${K.esc([g.title, g.school, g.year].filter(Boolean).join(", "))}</div>`).join("")}` : ""}`
          : `<p class="muted">${K.esc(APPBRAND.name)} holds no CV record for this person yet.</p>`
      }</section>`
        : "";
      return `${side}<section class="card o01nn-c o01nn-in o01cal-db" style="--i:3" data-cal-db><div class="o01lab">${XR ? "From your database" : "From the sample"}</div><div class="o01cal-dbl">${K.ic(XR ? "database" : "users")}<span>${db}</span><button class="lnk" data-cal-see aria-expanded="${CL.pop}">See them</button></div>${pop}</section>`;
    }
    /* The people are the step's people with
     no reading (no AI reads a person before the need exists); the save is S.pick.list ({ a, b, k }, k "A", "B", "same", or "cannot" which teaches nothing) and S.w (the engine's weights). */
    function calPersons(/** @type {CalPerson[]} */ ppl) {
      return ppl.map(p => {
        return {
          id: p.cid,
          name: p.name,
          title: p.title,
          place: p.place,
          years: p.years,
          about: String((p.prof && p.prof.summary) || "").trim(),
          roles: p.roles,
          edu: p.edu,
          langs: p.langs,
          skills: p.skills,
          scores: {},
          unread: true
        };
      });
    }
    function calDock(/** @type {App} */ K) {
      const sc = calSc(),
        ppl = calPeople(K),
        R = calR(),
        key = JSON.stringify([
          ppl.map(p => p.cid),
          sc.map(c => [c.id, c.name]),
          (S.ac || []).filter(c => c.must).map(c => c.id),
          R.w0 ? sc.map(c => R.w0?.[c.id]) : sc.map(c => S.w[c.id])
        ]);
      if (CL.dock && CL.dockKey === key && CL.reviewState === R) return CL.dock;
      if (CL.dock) CL.dock.destroy();
      const w0 = R.w0 || S.w,
        tot = sc.reduce((a, c) => a + (+w0[c.id] || 0), 0);
      CL.dockKey = key;
      CL.reviewState = R;
      CL.dock = O01CALDOCK.review({
        people: calPersons(ppl),
        criteria: sc.map(c => ({ id: c.id, name: c.name, w0: tot > 0 ? +w0[c.id] || 0 : 1 })),
        musts: (S.ac || []).filter(c => c.must).map(c => ({ id: c.id, name: c.name })),
        reviews: R.reviews,
        applied: R.applied,
        onReview(reviews, weights) {
          calR().reviews = reviews;
          if (weights) {
            calR().applied = reviews.length;
            Object.assign(S.w, weights);
            S.wby = "review";
          }
          persist();
        },
        saved: (R.list || []).filter(e => e && e.a != null && e.b != null),
        /* the footer's "Next" is quiet while the panel has pairs to show; filled again when the calibration cannot run or its weights were used */
        onView(v) {
          const nb = document.querySelector("#view .o01nn-ft [data-s-next]");
          if (nb) nb.classList.toggle("pri", Boolean(v.step === "empty" || v.used));
        },
        onSave(list, w, applied) {
          const R2 = calR();
          if (!R2.w0) R2.w0 = { ...S.w };
          if (!("wby0" in R2)) R2.wby0 = S.wby;
          R2.list = list;
          R2.at = list.length;
          R2.skipped = false;
          R2.done = false;
          if (S.cal === "later") S.cal = "now";
          /* A criterion it left out (an accepted
           "unused" proposal) stays in the need's list with weight 0, so the scored weights still sum to 100; the card never deletes a criterion. */
          if (applied && list.some(e => e.k !== "cannot")) {
            sc.forEach(c => {
              S.w[c.id] = applied.weights[c.id] != null ? applied.weights[c.id] : 0;
            });
            S.wby = "calib";
          }
          // Pair decisions are a draft until the recruiter applies the proposed weights.
          else if (!list.length) {
            const w0 = R2.w0;
            Object.keys(w0).forEach(id => {
              if (S.w[id] != null) S.w[id] = w0[id];
            });
            if (S.wby === "calib") S.wby = R2.wby0 ?? null;
          }
          persist();
        },
        onLater() {
          const reviews = calR().reviews;
          calReset();
          calR().reviews = reviews;
          if (CL.dock) {
            CL.dock.destroy();
            CL.dock = null;
          }
          calR().skipped = true;
          S.cal = "later";
          persist();
          CL.go?.("schedule");
        }
      });
      return CL.dock;
    }
    function calibrate(/** @type {App} */ K, /** @type {Needs} */ X) {
      CL.K = K;
      const R = calR(),
        sc = calSc(),
        ppl = calPeople(K);
      const hand = `<button class="btn sm" data-cal-hand>${K.ic("sliders-horizontal")}Set the weights by hand</button>`;
      /* with no choices on screen the step still offers "Calibrate later": the weights as they are, then the schedule */
      const line = (/** @type {string} */ ic, /** @type {string} */ t, /** @type {string} */ btn) =>
        `<div class="o01nn-bnone o01cal-state" data-cal-state>${K.ic(ic)}<span>${t}</span>${btn}<button class="o01cal-later" data-cal-later>Calibrate later</button></div>`;
      let main;
      if (!S.ac.length) main = line("scale", "Add a criterion before reviewing people.", hand);
      else if (XR && (CL.busy || CL.key !== calKey()))
        main = `<div class="o01nn-bnone o01cal-wait" data-cal-wait>${K.ic("loader")}<span>Finding people in your database</span><span data-cal-state><button class="o01cal-later" data-cal-later>Calibrate later</button></span></div>`;
      else if (XR && CL.err) main = line("cloud-off", K.esc(CL.err), hand);
      else if (XR && CL.few && !CL.wide)
        main = line(
          "users",
          `${CL.few.n} ${CL.few.n === 1 ? "person" : "people"} with a CV ${CL.few.n === 1 ? "matches" : "match"} this need.${CL.few.more >= 1 ? ` ${CL.few.more} match without a CV.` : ""}`,
          CL.few.more >= 1
            ? `<button class="btn sm" data-cal-wide>${K.ic("users")}Use people without a CV too</button>`
            : hand
        );
      const skipped = R.skipped
        ? `<p class="o01cal-skp muted" data-cal-skipped>${K.ic("clock")}<span>Calibration skipped for now. The weights stay as set by hand.</span></p>`
        : "";
      if (main)
        return `<div class="o01nn-body o01cal"><div class="o01nn-col">${skipped}<section class="card o01nn-c o01nn-in" style="--i:1">${main}</section></div><aside class="o01nn-col">${calWeights(K, sc)}</aside></div>`;
      /* the step's one line over the choices: what they are, and whose profiles they show when too few people have a CV */
      const intro = `<p class="o01cal-skp muted" data-cal-intro>${K.ic("scale")}<span>Review one profile at a time. Your weights stay the same until you approve a change.${XR && CL.auto && CL.wide ? " No matching CVs found. Showing profiles without a CV." : ""}</span></p>`;
      return `<div class="o01nn-body o01cal o01cal-one"><div class="o01nn-col">${skipped}${intro}<div data-cal-dock></div></div></div>`;
    }
    /** @type {WeakSet<HTMLElement>} */
    const CALMOUNTED = new WeakSet();
    /* the step's own clicks (mount, step calibrate); the dock's keys are its own (calib-dock.js) */
    function calMount(
      /** @type {HTMLElement} */ root,
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {(to: string) => void} */ go
    ) {
      CL.go = go;
      if (XR && S.ac.length && CL.key !== calKey() && !CL.busy) calStart(K, X);
      const h = one(root, "[data-cal-dock]");
      if (h) calDock(K).mount(h);
      if (CALMOUNTED.has(root)) return;
      CALMOUNTED.add(root);
      root.addEventListener("click", e => {
        const t =
          e.target instanceof Element
            ? e.target.closest("[data-cal-hand],[data-cal-wide],[data-cal-state] [data-cal-later]")
            : null;
        if (!(t instanceof HTMLElement) || ("disabled" in t && t.disabled)) return;
        if (t.hasAttribute("data-cal-hand")) return go("criteria");
        if (t.hasAttribute("data-cal-later")) {
          calReset();
          if (CL.dock) {
            CL.dock.destroy();
            CL.dock = null;
          }
          calR().skipped = true;
          S.cal = "later";
          persist();
          return go("schedule");
        }
        if (t.hasAttribute("data-cal-wide")) {
          CL.wide = true;
          calStart(K, X, true);
        }
      });
    }

    /* step 5: the sources and when the search runs */
    function schedule(/** @type {App} */ K, /** @type {Needs} */ X) {
      draftSearch(K, X);
      const r = runs(),
        li = count(),
        bo = bcount();
      const srcC = (
        /** @type {string} */ l,
        /** @type {string} */ i,
        /** @type {number} */ n,
        /** @type {string} */ s
      ) =>
        `<div class="o01nn-sc ${S.src.has(l) ? "on" : ""}" data-s-src="${l}"><span class="tile ${S.src.has(l) ? "t-ink" : "t-soft"}">${K.ic(i)}</span><span class="t"><b>${l === "CRM" ? "CRM" : APPSERVICE.searchHead}</b><small>${s}</small></span><span class="n"><b class="num">${S.src.has(l) ? (XR ? "on" : fmt(n)) : "off"}</b><small>${S.src.has(l) && !XR ? "match now" : ""}</small></span><i class="o01sw"></i></div>`;
      const seg = (/** @type {"first" | "until" | "unit"} */ k, /** @type {(string | number | boolean)[][]} */ opts) =>
        `<div class="o01seg">${opts.map(([v, l]) => `<button class="${String(S[k]) === String(v) ? "on" : ""}" data-s-set="${k}|${v}">${l}</button>`).join("")}</div>`;
      return `<div class="o01nn-body">
      <div class="o01nn-col">
        <section class="card o01nn-c o01nn-in" style="--i:1"><div class="mh"><h3>Where ${K.esc(APPBRAND.name)} searches</h3><span class="sp"></span><span class="o01nn-sync">${K.ic("history")}Earlier searches always included</span></div>
          <div class="o01nn-scs">${srcC("LinkedIn", "search", li, `Your seat of ${APPSERVICE.search}`)}${srcC("CRM", "database", bo, "The firm's CRM")}</div>
          ${S.src.size ? "" : `<div class="o01nn-warn">${K.ic("triangle-alert")}Pick at least one source</div>`}</section>
        <section class="card o01nn-c o01nn-in" style="--i:2"><div class="mh"><h3>When it runs</h3></div>
          <div class="o01nn-fm">
            <div class="o01nn-fr2"><span class="l">First run</span>${seg("first", [
              ["now", "Now, when the need is created"],
              ["tomorrow", "Tomorrow at 07:00"]
            ])}</div>
            <div class="o01nn-fr2"><span class="l">Repeat</span><a class="o01nn-tg ${S.rep ? "on" : ""}" data-s-rep><i class="o01sw"></i><span>${S.rep ? "On: new people are marked new on the need" : "Off: it runs once"}</span></a></div>
            ${
              S.rep
                ? `<div class="o01nn-fr2"><span class="l">Every</span><span class="o01nn-num"><button data-s-n="-1" ${S.n > 1 ? "" : "disabled"}>${K.ic("minus")}</button><b class="num">${S.n}</b><button data-s-n="1" ${S.n < 12 ? "" : "disabled"}>${K.ic("plus")}</button></span>${seg(
                    "unit",
                    [
                      ["hour", unitL("hour", S.n)],
                      ["day", unitL("day", S.n)],
                      ["week", unitL("week", S.n)],
                      ["month", unitL("month", S.n)]
                    ]
                  )}</div>
            ${
              S.unit === "month"
                ? `<div class="o01nn-fr2"><span class="l">On</span><span class="muted">The ${NOW.getDate()}th of the month</span></div>`
                : `<div class="o01nn-fr2"><span class="l">On</span><div class="o01nn-days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button class="${S.days.has(d) ? "on" : ""}" data-s-day="${d}" data-tip="${DN[d]}">${DN[d].slice(0, 2)}</button>`).join("")}</div><span class="o01nn-qk">${[
                    ["Weekdays", "12345"],
                    ["Every day", "0123456"]
                  ]
                    .map(([l, v]) => `<button class="chip sm" data-s-days="${v}">${l}</button>`)
                    .join("")}</span></div>`
            }
            ${S.unit === "hour" ? "" : `<div class="o01nn-fr2"><span class="l">At</span><label class="o01in o01nn-tm2">${K.ic("clock")}<input type="time" data-s-time value="${S.time}"></label><span class="o01nn-qk">${["07:00", "12:00", "18:00"].map(t => `<button class="chip sm ${S.time === t ? "on" : ""}" data-s-tset="${t}">${t}</button>`).join("")}</span></div>`}
            <div class="o01nn-fr2"><span class="l">Until</span>${seg("until", [
              [
                "close",
                XR
                  ? S.closes
                    ? "The closing date, " + cdate(S.closes)
                    : "The closing date"
                  : "The closing date, 11 December"
              ],
              ["never", "No end"]
            ])}${XR && S.until === "close" ? `<label class="o01in o01nn-tm2" data-tip="Typed in ${K.esc(APPBRAND.name)}: the CRM holds no closing date">${K.ic("calendar")}<input type="date" data-s-closes value="${K.esc(S.closes || "")}"></label>` : ""}</div>`
                : ""
            }
          </div></section>
      </div>
      <aside class="o01nn-col">
        <section class="card o01nn-c o01nn-in" style="--i:2"><div class="mh"><h3>Next runs</h3><span class="sp"></span><span class="cntb">${S.rep ? (S.until === "close" ? r.more : r.more >= 400 ? "400+" : r.more) : 1}</span></div>
          <div class="o01nn-rn">${r.list
            .slice(0, 6)
            .map(
              (d, i) =>
                `<div class="${i ? "" : "first"}"><span class="o01nn-cal"><small>${MN[d.getMonth()].slice(0, 3)}</small><b class="num">${d.getDate()}</b></span><span class="t"><b>${dlab(d)}</b><small class="num">${!i && S.first === "now" ? "Now, when the need is created" : hm(d) + (i ? "" : " · first run")}</small></span>${i ? `<span class="muted num">Run ${i + 1}</span>` : K.pill("First", "info", "play")}</div>`
            )
            .join("")}</div>
          ${r.more > 6 ? `<div class="o01nn-rf">${K.ic("more-horizontal")}<span>${S.until === "close" && !(XR && !S.closes) ? `${r.more - 6} more until ${XR ? cdate(S.closes) : "11 December"}` : "and on, with no end"}</span></div>` : ""}</section>
        <section class="card o01nn-c o01nn-in o01nn-how" style="--i:3"><div class="o01lab">In one line</div><p class="o01nn-sent">${K.esc(sentence())}</p></section>
      </aside></div>`;
    }

    /* First run "Now": the created need's search starts on the people search at once (POST /api/v3/people-search/run, people-run.mjs).
     The run's id is kept with the search, so the Searches screen goes on with it; the people of its first pages join the need (O01NEEDADD).
     S.frun: { busy, source, found, err } for the done step. Sample mode (no session): nothing is asked. */
    function firstRun(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      const at = S.madeAt,
        s = at != null ? X.searches[at] : null;
      if (!XR || !s || S.first !== "now" || !S.src.has("LinkedIn")) return;
      /* the places and languages go as values of the people search's own lists, as the count sends them (lcFields) */
      const f = S.srch ? lcFields(S.srch).f : {},
        body = reqOf(f, at, S.place || "");
      S.frun = { busy: true, source: "", found: 0, err: null };
      Object.assign(s, {
        runKey: "nn-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10),
        runCrit: body.criteria
      });
      X.save("searches");
      fetch("/api/v3/people-search/run", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ criteria: body.criteria, key: s.runKey })
      })
        .then(r =>
          r.ok
            ? r.json()
            : r
                .json()
                .catch(() => null)
                .then(j => {
                  throw new Error((j && j.error && j.error.message) || "The people search did not answer");
                })
        )
        .then(j => {
          if (!j || !j.runId) throw new Error("The people search did not answer");
          const ppl = Array.isArray(j.people) ? j.people.filter(Boolean) : [];
          Object.assign(s, {
            runId: j.runId,
            run: { id: j.runId },
            state: j.status === "done" ? "Done" : "Running",
            found: (j.progress && +j.progress.found) || ppl.length,
            last: new Date().toISOString()
          });
          X.save("searches");
          S.frun = {
            busy: false,
            source: String(j.source || ""),
            found: s.found,
            err: j.error ? String(j.error) : null
          };
          return runAdd(K, X, n, s, at, ppl);
        })
        .catch(e => {
          S.frun = {
            busy: false,
            source: "",
            found: 0,
            err: String((e && e.message) || "The people search did not answer")
          };
        })
        .then(() => {
          if (S.created) keepMade();
          redraw(K);
        });
    }
    /* runAdd: the people of the first run join the need (O01NEEDADD); once the store has written them, the search is marked runIn so
     they are added once (a page left before that write reads the run again: runBack; a person added twice is one person).
     The open need page or New need is drawn again with them. */
    function runAdd(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n,
      /** @type {Search} */ s,
      /** @type {number | null | undefined} */ at,
      /** @type {ServicePerson[]} */ ppl
    ) {
      return Promise.all(ppl.map(p => runPerson(K, X, p, s.name)))
        .then(all => {
          const qs = all.filter(q => q !== null);
          if (qs.length && typeof O01NEEDADD === "function")
            O01NEEDADD(n, qs, { search: s.name, s: 0, sx: at ?? undefined, run: s.runId });
          return (AppStore && typeof AppStore.flush === "function" ? AppStore.flush() : Promise.resolve()).then(
            () => qs
          );
        })
        .then(qs => {
          s.runIn = true;
          X.save("searches");
          if (document.querySelector("#view .o01nn")) again(K);
          else if (qs.length && document.querySelector("#view .scr.v-o01-need")) K.redraw();
        });
    }
    /* runBack: a page that was left (a reload) before the first run answered reads that run and adds its people to the need, once:
     by the run id kept on the search (GET /api/v3/people-search/run/:id), else by the click key of the start, which answers the
     same run (POST /api/v3/people-search/run with the same criteria and key: no second run). */
    function runBack(/** @type {App} */ K, /** @type {Needs} */ X) {
      const at = S.madeAt,
        s = at != null && Array.isArray(X.searches) ? X.searches[at] : null;
      if (!XR || !s || !(s.runId || s.runKey) || s.runIn || S.back) return;
      const n = X.needs.find(x => x && x.i === s.need) || X.needs[s.need ?? -1] || null;
      if (!n) return;
      S.back = true;
      const ask = s.runId
        ? fetch("/api/v3/people-search/run/" + encodeURIComponent(s.runId), { credentials: "same-origin" })
        : fetch("/api/v3/people-search/run", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ criteria: s.runCrit, key: s.runKey })
          });
      ask
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          if (!j || !j.runId) return;
          const ppl = Array.isArray(j.people) ? j.people.filter(Boolean) : [];
          if (!s.runId)
            Object.assign(s, {
              runId: j.runId,
              run: { id: j.runId },
              state: j.status === "done" ? "Done" : "Running",
              found: (j.progress && +j.progress.found) || ppl.length,
              last: new Date().toISOString()
            });
          if (!S.frun || S.frun.busy)
            S.frun = {
              busy: false,
              source: String(j.source || ""),
              found: s.found || ppl.length,
              err: j.error ? String(j.error) : null
            };
          return runAdd(K, X, n, s, at, ppl);
        })
        .catch(() => null)
        .then(() => {
          S.back = false;
        });
    }
    /* runPerson: one person of a run (the server's shape, people-connector.mjs personOf) as a person of the page, a Promise of it or null.
     A person the page already holds is that person: the same id, or the sample person whose roster id the sample people search answers.
     Anyone else is kept as a found record (X.keepFound), with the run's fields in the page's shape. */
    function runPerson(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {ServicePerson} */ p,
      /** @type {string} */ search
    ) {
      if (!p || p.id == null) return Promise.resolve(null);
      const id = String(p.id),
        had = K.P.find(q => q && (String(q.id) === id || (p.source === "sample" && q.roster === id)));
      if (had) return Promise.resolve(had);
      if (typeof X.keepFound !== "function") return Promise.resolve(null);
      const name = String(p.name || ""),
        parts = name.split(/\s+/).filter(Boolean),
        exp = Array.isArray(p.experience) ? p.experience : [];
      const q = {
        id,
        pdl: true,
        name,
        short: name,
        initials: parts
          .slice(0, 2)
          .map(w => w[0].toUpperCase())
          .join(""),
        headline: p.headline || "",
        location: p.location || "",
        current: [p.title, p.company].filter(Boolean).join(" at "),
        skills: Array.isArray(p.skills) ? p.skills : [],
        languages: (Array.isArray(p.languages) ? p.languages : []).map(l => ({ name: l })),
        positions: exp.map(e => ({
          title: e.title || "",
          company: e.company || "",
          from: e.from || null,
          to: e.to || null
        })),
        education: Array.isArray(p.education) ? p.education : []
      };
      return X.keepFound(q, { search }).catch(() => null);
    }
    /* "the sample people search", "the people search": the run's connector named in the screens' word */
    const onSearch = (/** @type {string} */ src) => {
      const nm = APPSERVICE.searchName;
      return `the ${src && !/\s/.test(src) && src === src.toLowerCase() && !nm.toLowerCase().includes(src) ? src + " " : ""}${nm}`;
    };
    const srcWord = (/** @type {string} */ s) =>
      s === "CRM" ? "CRM" : APPSERVICE.searchName; /* the two sources: the CRM and the people search */

    /* firstFive: the first 5 people of the created need in the order of its page (O01NEEDPPL: the need's ranking, best score
     first, a person who fails a must-have after the others), each with the score ring of the need */
    const needTop = (/** @type {Needs} */ X) => {
      const n = X.open,
        P = O01NEEDPPL;
      return n && P && typeof P.of === "function" ? (P.of(n).people || []).slice(0, 5) : [];
    };
    function firstFive(/** @type {App} */ K, /** @type {Needs} */ X) {
      const n = X.open,
        top = needTop(X);
      if (!top.length) return "";
      return `<div class="o01lab">Found so far, best score first</div>
      <div class="o01nn-fd">${top.map((p, i) => `<div class="o01nn-fp2" style="--j:${i}" data-s-top="${K.idx(p)}">${K.av(p, 32)}<span class="t"><b>${K.esc(p.short || p.name || "")}</b><small class="e">${K.esc(p.current || p.headline || "")}</small></span><span class="o01nn-ws2">${K.ic("search")}</span>${X.ringOf(p, 30, n)}</div>`).join("")}</div>`;
    }

    /* the end: the need exists and its first search runs */
    function done(/** @type {App} */ K, /** @type {Needs} */ X) {
      draftSearch(K, X);
      const own = X.open && Array.isArray(X.open.people) ? X.open.people : [],
        top = XR
          ? needTop(X)
          : K.P.filter(p => own.includes(K.idx(p)))
              .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
              .slice(0, 5),
        sc = S.ac.filter(c => !c.must),
        li = count(),
        bo = bcount(),
        src = wsrc(X);
      const rec = [
        ["building-2", "Client", S.pool ? "No client, for the pool" : [S.client, S.team].filter(Boolean).join(" · ")],
        [
          "file-text",
          "Job description",
          S.req != null && S.tab === "crm"
            ? `From CRM, ${S.jd.trim().split(/\s+/).length} words`
            : `${S.jd.trim().split(/\s+/).length} words`
        ],
        /* signed in: the values of the search and the scored criteria by name */
        [
          "list-checks",
          "Criteria",
          XR && S.srch
            ? [
                [...S.srch.location, ...S.srch.languages]
                  .map(x => x.value)
                  .concat(S.srch.keywords.map(kwName))
                  .join(", ") || "No search value",
                `${S.ac.filter(c => c.must).length} must-haves`,
                `scored: ${sc.map(c => c.name).join(", ") || "none"}`
              ].join(" · ")
            : `${(S.sc || []).reduce((a, g) => a + g.inc.length + g.exc.length, 0)} search values · ${S.ac.filter(c => c.must).length} must-haves · ${sc.length} scored`
        ],
        ["scale", "Weights", src.t],
        ["calendar-clock", "Schedule", sentence()]
      ];
      return `<div class="o01nn-dn">
      <section class="card o01nn-hero o01nn-in" style="--i:1"><span class="o01nn-big">${K.ic(S.saving ? "loader" : "check")}</span><div class="t"><h2>${S.saving ? "Saving the need" : "The need is created"}</h2><small>${K.esc(S.title || "New need")} · ${K.esc(S.pool ? "for the pool" : [S.client, S.team].filter(Boolean).join(" · "))} · ${S.saving ? "being saved in " + K.esc(APPBRAND.name) : "saved in " + K.esc(APPBRAND.name)}</small></div><span class="sp"></span>
        <button class="btn" data-s-again>${K.ic("plus")}Another need</button>${S.cal === "now" && top.length ? `<button class="btn" data-go="o01-need">Open the need${K.ic("arrow-right")}</button><button class="btn pri" data-go="o01-criteria" data-s-calgo>${K.ic("scale")}Calibrate</button>` : `<button class="btn pri" data-go="o01-need">Open the need${K.ic("arrow-right")}</button>`}</section>
      <div class="o01nn-body">
        <div class="o01nn-col">
          ${
            S.frun
              ? `<section class="card o01nn-c o01nn-in" style="--i:2" data-s-frun><div class="mh"><h3>First search</h3>${S.frun.busy ? `<span class="pill t-good" data-s-fsrun><i class="live"></i>Starting</span>` : S.frun.err && !S.frun.source ? `<span class="pill t-mute">${K.ic("cloud-off")}Not run</span>` : `<span class="pill t-good" data-s-fsrun><i class="live"></i>Running</span>`}<span class="sp"></span><span class="muted">Started today ${hm(new Date())}</span></div>
            ${S.frun.busy ? bmsg(K, "loader", `The first search starts on ${K.esc(onSearch(""))}`) : S.frun.err && !S.frun.source ? bmsg(K, "cloud-off", `${K.esc(S.frun.err)}. Open the need and run its search from Searches.`) : bmsg(K, "search", `The first search runs on ${K.esc(onSearch(S.frun.source))}: <b class="num">${S.frun.found}</b> found so far. They show under People on the need.`)}${S.src.has("CRM") ? bmsg(K, "database", LC.crm == null ? "The CRM is read from its copy in " + K.esc(APPBRAND.name) + ": it gave no count for this search." : `The CRM is read from its copy in ${K.esc(APPBRAND.name)}: <b class="num">${LC.crm}</b> found in the CRM.`) : ""}${firstFive(K, X)}</section>`
              : `<section class="card o01nn-c o01nn-in" style="--i:2"><div class="mh"><h3>First search</h3>${top.length ? `<span class="pill t-good" data-s-fsrun><i class="live"></i>Running</span>` : `<span class="pill t-mute" data-s-notrun>${K.ic("clock")}Not run yet</span>`}<span class="sp"></span>${S.first === "now" && !top.length && S.madeAt != null ? `<button class="btn pri sm" data-s-runnow>${K.ic("play")}Run the search now</button>` : ""}<span class="muted">${top.length ? "Started today " + hm(new Date()) : S.first === "now" ? "Set for today " + hm(new Date()) : "Set for tomorrow 07:00"}${top.length ? "" : " · " + [...S.src].map(srcWord).join(" and ")}</span></div>
            ${
              !top.length
                ? bmsg(
                    K,
                    "search",
                    S.first === "now"
                      ? "The search has not run on this need yet. Press Run the search now: its people show here, and under People on the need, as they are found."
                      : "The search has not run on this need yet. Its people show here, and under People on the need, once it runs."
                  )
                : `<div class="o01nn-pr">${S.src.has("LinkedIn") ? `<div><span class="tile sm t-soft">${K.ic("search")}</span><span class="t"><b>${APPSERVICE.searchHead}</b><small class="num">312 of ${fmt(li)} profiles read</small></span><i class="o01nn-pg"><u style="--w:${Math.round((312 / li) * 100)}%"></u></i><b class="num">${top.length - 1} found</b></div>` : ""}
              ${S.src.has("CRM") ? `<div><span class="tile sm t-soft">${K.ic("database")}</span><span class="t"><b>CRM</b><small class="num">${fmt(bo)} of ${fmt(bo)} read</small></span><i class="o01nn-pg done"><u style="--w:100%"></u></i><b class="num">1 found</b></div>` : ""}</div>
            <div class="o01lab">Found so far, best score first</div>
            <div class="o01nn-fd">${top.map((p, i) => `<div class="o01nn-fp2" style="--j:${i}">${K.av(p, 32)}<span class="t"><b>${K.esc(p.short)}</b><small class="e">${K.esc(p.current || p.headline || "")}</small></span><span class="o01nn-ws2">${K.ic(i === 1 ? "database" : "search")}</span>${K.ring(p, 30)}</div>`).join("")}</div>`
            }</section>`
          }
        </div>
        <aside class="o01nn-col">
          ${
            S.cal === "now"
              ? top.length
                ? `<section class="card o01nn-c o01nn-in o01nn-cta" style="--i:3"><span class="tile t-ink">${K.ic("scale")}</span><span class="t"><b>Next: calibrate the weights</b><small>Review people from the first search one at a time</small></span><button class="btn pri" data-go="o01-criteria" data-s-calgo>${K.ic("scale")}Review people</button></section>`
                : `<section class="card o01nn-c o01nn-in o01nn-cta" style="--i:3"><span class="tile t-soft">${K.ic("scale")}</span><span class="t"><b>Next: calibrate the weights</b><small>Calibration opens when the first search has found people</small></span><button class="btn" data-s-calgo disabled data-tip="No person found yet">${K.ic("scale")}Review people</button></section>`
              : ""
          }
          <section class="card o01nn-c o01nn-in" style="--i:4"><div class="mh"><h3>What you set</h3></div>
            <div class="o01nn-rc">${rec.map(([i, l, v]) => `<div><span class="tile sm t-soft">${K.ic(i)}</span><span class="t"><small>${l}</small><b>${K.esc(v)}</b></span></div>`).join("")}</div></section>
        </aside></div></div>`;
    }

    /* ---------------- the view ---------------- */
    /** @type {{ [step: string]: (K: App, X: Needs) => string }} */
    const BODY = { start, jd, criteria, calibrate, schedule, done };
    /* on a phone (a window of 760 px or less) the side column of a step folds into one block "Summary" at the top: its button opens and
     closes it. The button is drawn only at that width; it carries the hidden attribute, which lane-newneed.css undoes on a phone only */
    const PHONE = window.matchMedia ? window.matchMedia("(max-width:760px)") : null;
    let sumOpen = false;
    function phoneSum(/** @type {HTMLElement} */ root) {
      if (!PHONE || !PHONE.matches) return;
      root.querySelectorAll(".o01nn-body>aside.o01nn-col").forEach(a => {
        if (a.querySelector(":scope>[data-nn-sum]")) return;
        a.classList.toggle("o01nn-sumo", sumOpen);
        a.insertAdjacentHTML(
          "afterbegin",
          `<button type="button" class="o01nn-sumb" data-nn-sum hidden aria-expanded="${sumOpen}">${APP.ic("list")}<b>Summary</b>${APP.ic("chevron-down")}</button>`
        );
        a.firstElementChild?.addEventListener("click", e => {
          e.stopPropagation();
          sumOpen = !sumOpen;
          a.classList.toggle("o01nn-sumo", sumOpen);
          a.firstElementChild?.setAttribute("aria-expanded", String(sumOpen));
        });
      });
      APP.icons();
    }
    if (PHONE)
      PHONE.addEventListener("change", () => {
        const r = one(document, "#view .scr.v-o01-newneed");
        if (r) phoneSum(r);
      });
    reg("o01-newneed", {
      title: "New need",
      icon: "briefcase",
      nav: "o01-needs",
      states: [
        ["start", "1 Client and team"],
        ["jd", "2 Job description"],
        ["criteria", "3 Criteria"],
        ["calibrate", "4 Calibration"],
        ["schedule", "5 Schedule"],
        ["done", "The first search runs"]
      ],
      crumbs: (/** @type {App} */ K, st) =>
        `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}<b>New need</b>${K.ic("chevron-right")}<span class="o01nn-cr">${STEPS[at(st)][1]}</span>`,
      acts: (/** @type {App} */ K, st) =>
        st === "done"
          ? `<button class="btn" data-go="o01-needs">${K.ic("briefcase")}<span class="lbl">All needs</span></button>`
          : `<button class="btn" data-go="o01-needs">${K.ic("x")}<span class="lbl">Cancel</span></button>`,
      html(/** @type {App} */ K, st) {
        const X = data(K);
        XR = X.real === true;
        /* A request or a client is carried only when the person arrives from that request's or client's own button
         (O01NNPICK). Coming from another screen starts again from nothing; the draft of a reload on this very screen is the only thing kept. */
        const here = !!document.querySelector("#view .scr.v-o01-newneed");
        let boot = false;
        try {
          boot = new URL(location.href).searchParams.get("view") === "o01-newneed";
        } catch (e) {
          boot = false;
        }
        /* review-fix-a N2 (judge-need-5 line 10): New need opens EMPTY. A draft the store holds is offered by one quiet line (Continue loads it,
         Discard removes it); nothing of it shows before Continue. (It was restored at once: the address already names this view when the
         page draws it, so `boot` was true on every first opening.) */
        /* takeover-a: a reload ON this screen (the page was LOADED with view=o01-newneed: LOADVIEW, read when this file ran) restores the draft at once,
         as before; any other first opening (key N, the button) offers it. drive-newneed-calib K9 needs the reload to keep the picks. */
        if (!S.init) {
          init(K, X);
          if (LOADVIEW && boot && !shared.O01NNPICK) {
            S.offer = null;
            restore();
          } else {
            S.offer = !shared.O01NNPICK ? offerOf() : null;
            if (!S.offer) clearDraft();
          }
        } else if (!here && !shared.O01NNPICK) {
          init(K, X);
          S.created = false;
          S.offer = offerOf();
          if (!S.offer && (DR().d || {}).made) clearDraft();
          RB.done = false;
          RB.list = [];
        } /* N2: the draft is offered, not cleared and not shown */
        if (shared.O01NNPICK) {
          const pk = shared.O01NNPICK;
          shared.O01NNPICK = null;
          init(K, X);
          S.created = false;
          if (XR && pk.id) {
            Object.assign(S, {
              req: 0,
              reqObj: { t: pk.t || "", c: pk.c || "", d: pk.d || "", id: pk.id, place: pk.place || null, on: false },
              boId: pk.id,
              place: pk.place || null,
              pool: false,
              client: pk.c || null,
              team: null,
              title: pk.t || "",
              titled: false,
              tab: "crm",
              tpl: null,
              file: false,
              jd: "",
              reqNoText: false,
              wby: null,
              ac: [],
              w: {},
              drafted: false
            });
            loadWeights(X);
            setTimeout(() => readReq(K, X, pk.id), 0);
          } else if (!XR && pk.sample != null && X.crm[pk.sample]) {
            const r = pk.sample,
              bq = X.crm[r];
            Object.assign(S, {
              req: r,
              pool: false,
              client: bq.c,
              team: teamsOf(X, bq.c)[0] || null,
              jd: reqText(K, r),
              tab: "crm",
              tpl: null,
              file: false,
              title: bq.t,
              titled: false,
              wby: null
            });
            loadWeights(X);
          } else if (!XR && pk.id && pk.t && pk.c) {
            /* 6 Dec (client page, "Create the need"): a request of the CRM copy that is not one of the sample requests. Its client, title and CRM
           number are carried; it has no text here, so the person pastes the job description. S.carry draws it as the picked request of step 1. */
            const tm = pk.team ? String(pk.team) : null;
            if (tm && !teamsOf(X, String(pk.c)).includes(tm)) {
              const l = (S.teams[String(pk.c)] = S.teams[String(pk.c)] || []);
              if (!l.includes(tm)) l.push(tm);
            }
            Object.assign(S, {
              client: String(pk.c),
              team: tm || teamsOf(X, pk.c)[0] || null,
              pool: false,
              req: null,
              reqObj: null,
              boId: pk.id,
              place: pk.place || null,
              carry: { t: String(pk.t), c: String(pk.c) },
              tab: "paste",
              tpl: null,
              file: false,
              jd: "",
              title: String(pk.t),
              titled: true,
              wby: null,
              reqNoText: false,
              drafted: false
            });
            loadWeights(X);
          } else if (pk.from === "jd") {
            /* empty-states r2 (popup "From a job description" of the empty Needs screen): a client and a pasted text (or a file's name) handed over; the
           popup then opens step 2. A text file's text arrives as the text; a PDF, Word or PowerPoint file arrives by its name on the Upload tab. */
            const fl =
                pk.file && typeof pk.file === "object"
                  ? { name: String(pk.file.name || "Job description"), text: !!pk.file.text }
                  : false,
              tx = String(pk.jd || "");
            Object.assign(S, {
              client: pk.client ? String(pk.client) : null,
              team: null,
              pool: !pk.client,
              req: null,
              reqObj: null,
              boId: null,
              place: null,
              carry: null,
              tab: fl && !tx ? "upload" : "paste",
              tpl: null,
              file: fl,
              jd: tx,
              title: "",
              titled: false,
              wby: null,
              reqNoText: false,
              ac: XR ? [] : S.ac,
              w: XR ? {} : S.w,
              drafted: false,
              picked1: pk.client ? String(pk.client) : null
            }); /* the handed-over client's requests are not picked over the handed-over text */
            if (tx && !S.titled) S.title = guessTitle(X, tx) || "";
            loadWeights(X);
          } else if (pk.pool) {
            /* 6 Dec (side bar, "New need for this client"): the flow opens with that client picked and nothing else decided */
            Object.assign(S, { pool: true, client: null, team: null, req: null, tab: "paste", wby: null });
            loadWeights(X);
          } else if (pk.client) {
            /* 6 Dec (client page, "New need" on a team): the team of the client arrives picked; a team New need does not know yet is kept as a team typed in Moonshine */
            const tm = pk.team ? String(pk.team) : null;
            if (tm && !teamsOf(X, String(pk.client)).includes(tm)) {
              const l = (S.teams[String(pk.client)] = S.teams[String(pk.client)] || []);
              if (!l.includes(tm)) l.push(tm);
            }
            Object.assign(S, {
              client: String(pk.client),
              team: tm,
              pool: false,
              req: null,
              reqObj: null,
              boId: null,
              place: null,
              tab: "paste",
              tpl: null,
              file: false,
              jd: "",
              title: "",
              titled: false,
              wby: null,
              reqNoText: false,
              ac: XR ? [] : S.ac,
              w: XR ? {} : S.w,
              drafted: false
            });
            loadWeights(X);
          }
        }
        if (!BODY[st]) st = "start";
        if (S.reopen) {
          S.reopen = false;
          if (S.created && st !== "done") {
            st = "done";
            setTimeout(() => K.setState("done"), 0);
          }
        } /* a reload after Create: the done step of the need just made */
        if (S.srchFor !== S.jd) S.followUps = [];
        if (st === "done" && S.created) runBack(K, X); /* a first run the page left before it answered */
        S.max = Math.max(S.max, at(st));
        /* the address names the step drawn, so a reload on this screen opens the same step with the kept draft */
        try {
          const u = new URL(location.href);
          if (u.searchParams.get("view") === "o01-newneed" && u.searchParams.get("state") !== st) {
            u.searchParams.set("state", st);
            history.replaceState(history.state, "", u.pathname + u.search + u.hash);
          }
        } catch (e) {
          /* the address stays as it is */
        }
        const offer =
          S.offer && st === "start"
            ? `<p class="o01rf-draft" data-rf-draft>${K.ic("file-clock")}<span>You started a need: <b>${K.esc(S.offer.title)}</b></span><button class="btn xs" data-rf-continue>Continue</button><button class="btn xs" data-rf-discard>Discard</button></p>`
            : "";
        const out = `<div class="o01 o01nn ${S.quiet ? "quiet" : ""} ${S.swap ? "swap" : ""}" data-step="${st}">${offer}${head(K, X, st)}${stepper(K, st)}${BODY[st](K, X)}${foot(K, X, st)}${st === "criteria" ? popHtml(K, X) + askHtml(K) + (O01CRPOP ? O01CRPOP.html(K, X) : "") : ""}</div>`;
        if (st !== "done") {
          persist();
          keepDraft(X);
        }
        return out;
      },
      mount(root, /** @type {App} */ K, /** @type {string} */ st) {
        const X = data(K),
          $ = (/** @type {string} */ s) => one(root, s);
        if (S.keep) root.scrollTop = S.top;
        S.keep = false;
        S.quiet = false;
        S.swap = false;
        if (S.ntxAnim && one(root, "[data-s-notext]")) S.ntxAnim = false; /* N2: the box enters once */
        phoneSum(root);
        const go = (/** @type {string} */ to) => {
          S.open = null;
          S.nt = false;
          S.swap = true;
          K.setState(to);
        };
        if (st === "criteria") {
          mountSearch(root, K, X);
          window.NeedClarification.mount(root, S, K, norm, again, persist);
        }
        /* addwin: the shared add window takes its own clicks, typing and keys; the head's "Add criteria" (key N) opens it */
        if (st === "criteria" && S.winAdded && S.winAdded.length && !(O01CRPOP && O01CRPOP.on())) showAdded(root);
        if (st === "criteria" && O01CRPOP) {
          const CP = O01CRPOP;
          root.addEventListener(
            "click",
            e => {
              if (CP.inside(e.target)) {
                e.stopPropagation();
                CP.click(e, K, X);
                return;
              }
              if (near(e, "[data-s-addwin]")) {
                e.stopPropagation();
                openWin(K, X);
                return;
              }
              const ro = near(e, "[data-s-ropen]");
              if (ro) {
                e.stopPropagation();
                S.rowOpen = S.rowOpen === ro.dataset.sRopen ? null : ro.dataset.sRopen;
                again(K);
                const f = one(document, "#view [data-s-rname]");
                if (f) f.focus();
                return;
              }
              const rk = near(e, "[data-s-rkind]");
              if (rk) {
                e.stopPropagation();
                const c = S.ac.find(x => x.id === S.rowOpen);
                if (!c || c.must === (rk.dataset.sRkind === "must")) return;
                if (c.drafted) S.dtouch = true;
                delete c.priority;
                if (c.must) {
                  c.must = false;
                  c.type = "Scored";
                  c.ic = "gauge";
                  S.w[c.id] = 0;
                  setW(c.id, c.w0 || 15);
                } else {
                  c.w0 = S.w[c.id];
                  c.must = true;
                  c.type = "Must-have";
                  c.ic = "shield-check";
                  delete S.w[c.id];
                  norm();
                }
                S.wby = "hand";
                persist();
                return again(K);
              }
              if (near(e, "[data-s-undo]")) {
                e.stopPropagation();
                return undoRm(K);
              }
              const lm = near(e, "[data-s-libmust]");
              if (lm) {
                e.stopPropagation();
                const c = S.ac.find(x => x.id === lm.dataset.sLibmust);
                if (c && !c.must) {
                  c.must = true;
                  c.type = "Must-have";
                  c.ic = "shield-check";
                  delete S.w[c.id];
                  norm();
                  S.wby = "hand";
                }
                S.libNote = null;
                again(K);
              }
            },
            true
          );
          root.addEventListener(
            "input",
            e => {
              if (CP.inside(e.target)) {
                e.stopPropagation();
                CP.input(e, K);
                return;
              }
              const rb = near(e, "[data-s-rbody]");
              if (!rb) return;
              const c = S.ac.find(x => x.id === rb.dataset.sRbody);
              if (!c) return;
              const tn = field(e, "[data-s-rname]"),
                td = field(e, "[data-s-rdef]");
              e.stopPropagation();
              if (c.drafted) S.dtouch = true;
              if (tn) {
                c.name = tn.value.trim() || c.name;
                const nm = one(root, `[data-s-cname="${c.id}"]`);
                if (nm) nm.textContent = c.name;
              } else if (td) {
                c.def = td.value;
                if (c.drafted) c.what = td.value; /* the drafted sentence is what the need keeps */
              }
              persist();
            },
            true
          );
          root.addEventListener(
            "change",
            e => {
              if (CP.inside(e.target)) {
                e.stopPropagation();
                CP.change(e);
              }
            },
            true
          );
          root.addEventListener(
            "keydown",
            e => {
              if (CP.inside(e.target)) {
                e.stopPropagation();
                CP.key(e, K, X);
              }
            },
            true
          );
        }
        if (!O01NNADDKEY) {
          O01NNADDKEY = 1;
          document.addEventListener(
            "keydown",
            e => {
              if ((e.key !== "z" && e.key !== "Z") || e.metaKey || e.ctrlKey || e.altKey) return;
              const t = e.target;
              if (
                (e.key === "z" || e.key === "Z") &&
                S.undo &&
                one(document, "#view [data-s-undo]") &&
                !(t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))
              ) {
                e.preventDefault();
                e.stopImmediatePropagation();
                return undoRm(APP);
              }
            },
            true
          );
          document.addEventListener(
            "keydown",
            e => {
              if ((e.key !== "n" && e.key !== "N") || e.metaKey || e.ctrlKey || e.altKey) return;
              const t = e.target,
                b = one(document, "#view [data-s-addwin]");
              if (
                !b ||
                (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) ||
                (O01CRPOP && O01CRPOP.on())
              )
                return;
              e.preventDefault();
              e.stopImmediatePropagation();
              b.click();
            },
            true
          );
        }
        if (st === "calibrate") calMount(root, K, X, go); /* calib-real: the step's own clicks, keys and first search */
        if (XR) {
          if (!RB.done && !RB.busy) loadReqs(K, X);
          if (!RC.done && !RC.busy) loadClients(K, X);
        }
        /* the job description: the marks follow each key press, the caret stays */
        const ta = oneOf(root, "[data-s-jd]", HTMLTextAreaElement),
          hl = $("[data-s-hl]");
        const fit = () => {
          if (!ta) return;
          ta.style.height = "auto";
          ta.style.height = Math.max(150, ta.scrollHeight) + "px";
        };
        const sync = () => {
          if (!ta || !hl) return;
          S.jd = ta.value;
          S.followUps = [];
          S.fpres = null;
          if (S.ai !== "busy") S.ai = null;
          hl.innerHTML = mirror(K, X, S.jd);
          const fp = $("[data-s-found]");
          if (fp) fp.innerHTML = foundPanel(K, X);
          const w = $("[data-s-words]");
          if (w) w.textContent = (S.jd.trim() ? S.jd.trim().split(/\s+/).length : 0) + " words";
          if (!S.titled) {
            const g = guessTitle(X, S.jd);
            if (g) {
              S.title = g;
              const ti = oneOf(root, "[data-s-title]", HTMLInputElement);
              if (ti) ti.value = g;
              const h = $("[data-s-htitle]");
              if (h) h.textContent = g;
            }
          }
          fit();
          K.icons();
          persist();
          syncNext(X);
        };
        if (ta) {
          fit();
          ta.addEventListener("input", sync);
        }
        root.addEventListener("mouseover", e => {
          const d = $("[data-s-doc]");
          if (!d) return;
          const r = near(e, ".o01nn-fr[data-hf]");
          if (r) d.dataset.hf = r.dataset.hf;
          else delete d.dataset.hf;
        });
        /* names of criteria edited in place */
        qsa(root, "[data-s-cname]").forEach(el => {
          el.addEventListener("keydown", e => {
            e.stopPropagation();
            if (e.key === "Enter" || e.key === "Escape") {
              e.preventDefault();
              el.blur();
            }
          });
          el.addEventListener("input", () => {
            const c = S.ac.find(x => x.id === el.dataset.sCname);
            if (c) {
              c.name = el.textContent.trim() || c.name;
              if (c.drafted) S.dtouch = true;
            }
          });
        });
        root.addEventListener("input", e => {
          const t = e.target;
          if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) return;
          const d = t.dataset;
          if (t.matches("[data-s-rq]")) {
            RB.q = t.value.trim();
            if (S.rqT) clearTimeout(S.rqT);
            S.rqT = setTimeout(() => {
              loadReqs(K, X);
            }, 300);
            return;
          }
          if (t.matches("[data-s-cq]") && XR) {
            if (S.cqT) clearTimeout(S.cqT);
            S.cqT = setTimeout(() => loadClients(K, X), 300);
          }
          if (t.matches("[data-s-cq]")) {
            S.q = t.value;
            again(K);
            const f = oneOf(document, "#view [data-s-cq]", HTMLInputElement);
            if (f) {
              f.focus();
              f.setSelectionRange(f.value.length, f.value.length);
            }
          } else if (t.matches("[data-s-title]")) {
            S.title = t.value;
            S.titled = true;
            const h = $("[data-s-htitle]");
            if (h) h.textContent = t.value.trim() || "New need";
            persist();
            syncNext(X);
          } else if (t.matches("[data-s-ntv]")) S.ntv = t.value;
          else if (d.sW) {
            setW(d.sW, +t.value);
            S.wby = "hand";
            if ((S.ac.find(c => c.id === d.sW) || {}).drafted) S.dtouch = true;
            S.ac
              .filter(c => !c.must)
              .forEach(c => {
                qsa(root, `[data-s-wv="${c.id}"]`).forEach(b => {
                  b.textContent = S.w[c.id] + "%";
                });
                qsa(root, `[data-s-wb="${c.id}"]`).forEach(u => {
                  u.style.width = S.w[c.id] + "%";
                });
                const r = oneOf(root, `input[data-s-w="${c.id}"]`, HTMLInputElement);
                if (r && r !== t) r.value = String(S.w[c.id]);
              });
            const st2 = $("[data-s-wstack]");
            if (st2) st2.outerHTML = wstack(K);
          }
        });
        root.addEventListener("change", e => {
          const t = e.target;
          if (!(t instanceof HTMLInputElement)) return;
          if (t.matches("[data-s-w]")) again(K);
          else if (t.matches("[data-s-time]")) {
            if (t.value) S.time = t.value;
            again(K);
          } else if (t.matches("[data-s-closes]")) {
            S.closes = t.value || "";
            again(K);
          }
        });
        root.addEventListener("keydown", e => {
          const t = e.target;
          if (!(t instanceof HTMLInputElement)) return;
          if (t.matches("[data-s-ntv]") && e.key === "Enter") {
            e.preventDefault();
            const b = $("[data-s-ntok]");
            if (b) b.click();
          } else if (t.matches("[data-s-sadd]") && e.key === "Enter") {
            e.preventDefault();
            const v = t.value.trim(),
              g = S.sc?.find(x => x.id === t.dataset.sSadd);
            if (v && g && !g.inc.includes(v)) {
              g.inc.push(v);
              again(K);
              const f = one(document, `#view [data-s-sadd="${g.id}"]`);
              if (f) f.focus();
            }
          }
        });
        root.addEventListener("click", e => {
          if (near(e, "[data-rf-continue]")) {
            S.offer = null;
            restore();
            persist();
            return redraw(K);
          } /* N2: Continue loads the draft */
          if (near(e, "[data-rf-discard]")) {
            S.offer = null;
            clearDraft();
            return redraw(K);
          } /* N2: Discard removes it */
          const t = near(
            e,
            "[data-s-runnow],[data-s-next],[data-s-back],[data-s-step],[data-s-client],[data-s-pool],[data-s-team],[data-s-nt],[data-s-ntok],[data-s-ntno],[data-s-req],[data-s-noreq],[data-s-tab],[data-s-tpl],[data-s-upload],[data-s-nofile],[data-s-clear],[data-s-fadd],[data-s-sopen],[data-s-sdel],[data-s-ssug],[data-s-crm],[data-s-cadd],[data-s-wreset],[data-s-cal],[data-s-src],[data-s-set],[data-s-rep],[data-s-n],[data-s-day],[data-s-days],[data-s-tset],[data-s-again],[data-s-read],[data-s-cnew],[data-s-mf],[data-s-fpick],[data-s-cown],[data-s-cownm],[data-s-ctype],[data-s-pk],[data-s-rtry],[data-s-rmore],[data-s-ctry],[data-s-qtry],[data-s-ntpaste],[data-s-rchg],[data-s-redraft]"
          );
          if (!t || ("disabled" in t && t.disabled)) {
            if (S.open && !near(e, ".o01nn-sr")) {
              S.open = null;
              again(K);
            }
            return;
          }
          const d = t.dataset,
            i = at(st),
            split = (/** @type {string} */ s) => s.split("|");
          if (st === "calibrate" && t.matches("[data-s-next],[data-s-step],[data-s-back]") && CL.dock?.pending()) {
            return K.toast("Save or clear your decision before moving on");
          }
          /* renidly-run A8: "Run the search now" opens the need's first search on the Searches screen and starts its run there (O01SRGO, as the need page's Run now) */
          if (t.hasAttribute("data-s-runnow")) {
            const at = S.madeAt,
              s = at != null ? X.searches[at] : null;
            if (!s) return K.toast("The first search was not found");
            if (typeof X.searchOK === "function" && !X.searchOK(s) && typeof X.confirmSearch === "function")
              X.confirmSearch(s, X.needs[s.need ?? -1]);
            if (O01SRGO && at != null) O01SRGO(at);
            K.go("o01-searches", null, "s=" + at);
            return K.setState("one");
          }
          if (t.hasAttribute("data-s-next")) {
            if (S.offer)
              S.offer =
                null; /* a person who goes on without Continue starts a new draft: the offered one gives way to it */
            if (st === "criteria" && S.extra.trim()) {
              $("[data-clarify-name]")?.focus();
              return K.toast("Choose how to assess your new line or clear it to continue");
            }
            if (st === "schedule" && !S.src.size) return K.toast("Pick at least one source");
            if (st === "schedule") {
              const n = create(K, X);
              /* the done step says "The need is created" once the store has written it; the first run starts then */
              if (XR && AppStore && typeof AppStore.flush === "function") {
                S.saving = true;
                AppStore.flush().then(() => {
                  S.saving = false;
                  K.toast(`${n.need} created and saved`);
                  firstRun(K, X, n);
                  redraw(K);
                });
              } else {
                K.toast(`${n.need} created and saved`);
                firstRun(K, X, n);
              }
            }
            return go(STEPS[i + 1][0]);
          }
          if (t.hasAttribute("data-s-back")) return go(STEPS[Math.max(0, i - 1)][0]);
          if (d.sStep) return go(d.sStep);
          if (d.sClient != null) {
            if (S.client !== d.sClient || S.pool) {
              S.client = d.sClient;
              S.pool = false;
              if (S.carry) {
                S.carry = null;
                S.boId = null;
                S.place = null;
              }
              const ts = teamsOf(X, S.client);
              S.team = ts[0] || null;
              if (curReq(X) && curReq(X)?.c !== S.client) {
                S.req = null;
                S.reqObj = null;
                S.boId = null;
                S.place = null;
                S.reqNoText = false;
                S.reqErr = null;
              }
              if (S.req == null && S.tab === "crm") S.tab = "paste";
              S.wby = null;
              loadWeights(X);
              if (pickFirst(K, X)) return;
            }
            return again(K);
          }
          if (t.hasAttribute("data-s-pool")) {
            S.pool = true;
            S.client = null;
            S.team = null;
            S.req = null;
            if (S.tab === "crm") S.tab = "paste";
            S.wby = null;
            loadWeights(X);
            return again(K);
          }
          if (d.sTeam != null) {
            S.team = d.sTeam || null;
            S.wby = null;
            loadWeights(X);
            const s = wsrc(X);
            K.toast(s.k === "none" ? "No weights to take over: set them in Calibration" : `${s.t} taken over`);
            return again(K);
          }
          if (t.hasAttribute("data-s-nt")) {
            S.nt = true;
            S.ntv = "";
            again(K);
            const f = one(document, "#view [data-s-ntv]");
            if (f) f.focus();
            return;
          }
          if (t.hasAttribute("data-s-ntno")) {
            S.nt = false;
            return again(K);
          }
          if (t.hasAttribute("data-s-ntok")) {
            const v = S.ntv.trim();
            if (!v) return K.toast("Type the name of the team");
            (S.teams[String(S.client)] = S.teams[String(S.client)] || []).push(v);
            S.team = v;
            S.nt = false;
            S.wby = null;
            loadWeights(X);
            return again(K);
          }
          if (d.sReq != null && XR) {
            const b = RB.list[+d.sReq];
            if (!b) return;
            if (S.reqObj && S.reqObj.id === b.id && S.rfold) return;
            Object.assign(S, {
              rfold: false,
              req: +d.sReq,
              reqObj: { ...b },
              boId: b.id || null,
              place: b.place || null,
              pool: false,
              client: b.c || null,
              team: null,
              title: b.t || "",
              titled: false,
              tab: "crm",
              tpl: null,
              file: false,
              jd: "",
              reqNoText: false,
              wby: null,
              ac: [],
              w: {},
              drafted: false
            });
            loadWeights(X);
            return readReq(K, X, b.id);
          }
          if (t.hasAttribute("data-s-ntpaste")) {
            S.rfold = true;
            again(K);
            const f = one(document, "#view [data-s-jd]");
            if (f) {
              f.focus({ preventScroll: true });
              f.scrollIntoView({ block: "nearest", behavior: "smooth" });
            }
            return;
          } /* N2 */
          if (t.hasAttribute("data-s-rchg")) {
            S.rfold = false;
            again(K);
            const f = one(document, `#view [data-s-req].on`);
            if (f) f.focus && f.focus({ preventScroll: true });
            return;
          }
          if (t.hasAttribute("data-s-rtry")) return loadReqs(K, X);
          if (t.hasAttribute("data-s-rmore")) return loadReqs(K, X, true);
          if (t.hasAttribute("data-s-ctry")) return loadClients(K, X);
          if (t.hasAttribute("data-s-qtry")) return S.reqObj ? readReq(K, X, S.reqObj.id) : undefined;
          if (d.sReq != null) {
            const r = +d.sReq,
              b = X.crm[r];
            S.req = r;
            S.carry = null;
            S.pool = false;
            S.client = b.c;
            S.team = r === 0 ? X.needs[0].clientTeam : teamsOf(X, b.c)[0] || null;
            S.jd = reqText(K, r);
            S.tab = "crm";
            S.tpl = null;
            S.file = false;
            S.title = b.t;
            S.titled = false;
            S.wby = null;
            loadWeights(X);
            return again(K);
          }
          if (t.hasAttribute("data-s-noreq")) {
            S.max = 0; /* review-fix-a N2: after Clear no step carries a tick while nothing is filled */
            const rc = S.reqObj ? S.reqObj.c : S.req != null && X.crm[S.req] ? X.crm[S.req].c : null;
            if (rc && S.client === rc) {
              S.client = null;
              S.team = null;
              S.wby = null;
              loadWeights(X);
            }
            S.req = null;
            S.reqObj = null;
            S.boId = null;
            S.place = null;
            S.reqNoText = false;
            S.reqErr = null;
            if (!S.titled) S.title = "";
            S.jd = "";
            S.carry = null;
            if (S.tab === "crm") S.tab = "paste";
            return again(K);
          }
          if (d.sTab) {
            S.tab = d.sTab;
            return again(K);
          }
          if (d.sTpl) {
            const p = TPL.find(x => x.id === d.sTpl);
            if (!p) return;
            S.tpl = p.id;
            S.jd = p.txt;
            S.req = null;
            if (!S.titled) S.title = guessTitle(X, p.txt) || p.t;
            return again(K);
          }
          if (t.hasAttribute("data-s-upload")) {
            const inp = document.createElement("input");
            inp.type = "file";
            inp.accept = ".txt,.md,.text,.pdf,.doc,.docx";
            inp.onchange = () => {
              const fl = inp.files && inp.files[0];
              if (!fl) return;
              S.req = null;
              S.fpres = null;
              S.ai = null;
              if (/^text\//.test(fl.type) || /\.(txt|md|text)$/i.test(fl.name)) {
                fl.text()
                  .then(tx => {
                    S.file = { name: fl.name, text: true };
                    S.jd = tx.slice(0, 20000);
                    if (!S.titled) S.title = guessTitle(X, S.jd) || S.title;
                    again(K);
                  })
                  .catch(() => {
                    S.file = { name: fl.name, text: false };
                    again(K);
                  });
              } else {
                S.file = { name: fl.name, text: false };
                if (!S.jd.trim()) S.jd = reqText(K, 0);
                again(K);
              }
            };
            inp.click();
            return;
          }
          if (t.hasAttribute("data-s-nofile")) {
            S.file = false;
            return again(K);
          }
          if (t.hasAttribute("data-s-clear")) {
            S.max = Math.min(
              S.max,
              i
            ); /* takeover-a: the text is empty, so the steps after it (criteria and on) lose their ticks */
            S.jd = "";
            S.req = null;
            S.followUps = [];
            S.aiSample = false;
            S.ai = null;
            S.fpres = null;
            again(K);
            const f = one(document, "#view [data-s-jd]");
            if (f) f.focus();
            return;
          }
          if (d.sFadd) {
            const [fid, v] = split(d.sFadd),
              f = DET.find(x => x.id === fid);
            if (!f) return;
            S.jd = S.jd.replace(/\s+$/, "") + (S.jd.trim() ? " " : "") + `${f.l}: ${v}.`;
            return again(K);
          }
          if (d.sSopen) {
            S.open = S.open === d.sSopen ? null : d.sSopen;
            again(K);
            const f = one(document, `#view [data-s-sadd="${d.sSopen}"]`);
            if (f) f.focus();
            return;
          }
          if (d.sSdel) {
            const [id, k, v = ""] = split(d.sSdel),
              g = S.sc?.find(x => x.id === id);
            if (!g || (k !== "inc" && k !== "exc")) return;
            g[k] = g[k].filter(x => x !== v);
            if (k === "inc" && !g.sug.includes(v)) g.sug.unshift(v);
            return again(K);
          }
          if (d.sSsug) {
            const [id, v = ""] = split(d.sSsug),
              g = S.sc?.find(x => x.id === id);
            if (!g) return;
            g.sug = g.sug.filter(x => x !== v);
            if (!g.inc.includes(v)) g.inc.push(v);
            return again(K);
          }
          if (d.sCrm) {
            const c = S.ac.find(x => x.id === d.sCrm);
            if (c && c.drafted) S.dtouch = true;
            if (c) {
              S.undo = { c, at: S.ac.indexOf(c), w: { ...S.w } };
              if (S.undoT) clearTimeout(S.undoT);
              S.undoT = setTimeout(() => {
                if (S.undo && S.undo.c === c) {
                  S.undo = null;
                  if (one(document, "#view [data-s-undoline]")) again(K);
                }
              }, 6000);
            }
            if (S.rowOpen === d.sCrm) S.rowOpen = null;
            S.ac = S.ac.filter(x => x !== c);
            if (c && !c.must) {
              delete S.w[c.id];
              norm();
            }
            K.toast(`${c ? c.name : "The criterion"} removed`);
            return again(K);
          }
          if (d.sCadd) {
            const x = INTR.find(y => y[0] === d.sCadd);
            if (!x) return;
            let k = S.ac.length + 1;
            while (S.ac.some(c => c.id === "x" + k)) k++;
            const id = "x" + k; /* crit-add F3: the next free id, so a removal no longer gives two rows the same id */
            S.ac.push({ id, name: x[0], must: false, type: "Intrinsic", ic: x[1], def: x[2], isNew: true });
            S.w[id] = 0;
            setW(id, 15);
            S.wby = "hand";
            return again(K);
          }
          if (t.hasAttribute("data-s-wreset")) {
            S.wby = null;
            loadWeights(X);
            return again(K);
          }
          if (d.sSrc) {
            S.src.has(d.sSrc) ? S.src.delete(d.sSrc) : S.src.add(d.sSrc);
            return again(K);
          }
          if (d.sSet) {
            const [k, v] = split(d.sSet);
            Object.assign(S, { [String(k)]: v });
            return again(K);
          }
          if (t.hasAttribute("data-s-rep")) {
            S.rep = !S.rep;
            return again(K);
          }
          if (d.sN) {
            S.n = Math.max(1, Math.min(12, S.n + +d.sN));
            return again(K);
          }
          if (d.sDay != null) {
            const v = +d.sDay;
            S.days.has(v) ? S.days.delete(v) : S.days.add(v);
            if (!S.days.size) {
              S.days.add(v);
              K.toast("Keep at least one day");
            }
            return again(K);
          }
          if (d.sDays) {
            S.days = new Set(d.sDays.split("").map(Number));
            return again(K);
          }
          if (d.sTset) {
            S.time = d.sTset;
            return again(K);
          }
          if (t.hasAttribute("data-s-again")) {
            S.swap = true;
            init(K, X);
            clearDraft();
            S.created = false;
            S.frun = null;
            S.ai = null;
            S.fpres = null;
            S.pick = null;
            S.allf = false;
            return K.setState("start");
          }
          if (t.hasAttribute("data-s-read")) return readJd(K, X);
          if (t.hasAttribute("data-s-redraft"))
            return readJd(K, X); /* crit-add r2 (b): hand rows stay (F2), the drafted rows are replaced */
          if (t.hasAttribute("data-s-cnew")) {
            const v = S.q.trim();
            if (!v) return;
            S.client = v;
            S.pool = false;
            S.team = null;
            S.req = null;
            S.q = "";
            if (S.tab === "crm") S.tab = "paste";
            S.wby = null;
            loadWeights(X);
            return again(K);
          }
          if (t.hasAttribute("data-s-mf")) {
            S.allf = !S.allf;
            return again(K);
          }
          if (d.sFpick) {
            const g = X.groups.find(x => x.id === d.sFpick);
            if (g && !S.sc?.find(x => x.id === g.id))
              S.sc?.push({
                id: g.id,
                l: g.l,
                ic: g.ic,
                inc: [],
                exc: [],
                sug: [...(g.sug || (g.opts || []).map(o => String(o[0])))],
                b: 0,
                be: 0
              });
            S.open = d.sFpick;
            S.allf = false;
            again(K);
            const f = one(document, `#view [data-s-sadd="${d.sFpick}"]`);
            if (f) f.focus();
            return;
          }
          if (t.hasAttribute("data-s-cownm")) {
            const id = "m" + Date.now().toString(36);
            S.ac.push({
              id,
              name: "Your must-have",
              must: true,
              type: "Must-have",
              ic: "shield-check",
              def: "Write what a person must meet: a yes or a no",
              isNew: true
            });
            again(K);
            const f = one(document, `#view [data-s-cname="${id}"]`);
            selName(f);
            return;
          }
          if (d.sCtype) {
            const c = S.ac.find(x => x.id === d.sCtype);
            if (!c) return;
            delete c.priority;
            if (c.drafted) S.dtouch = true;
            if (c.must) {
              c.must = false;
              c.type = "Scored";
              c.ic = "gauge";
              S.w[c.id] = 0;
              setW(c.id, 15);
            } else {
              c.must = true;
              c.type = "Must-have";
              c.ic = "shield-check";
              delete S.w[c.id];
              norm();
            }
            S.wby = "hand";
            return again(K);
          }
          if (t.hasAttribute("data-s-cown")) {
            const id = "o" + Date.now().toString(36);
            S.ac.push({
              id,
              name: "Your criterion",
              must: false,
              type: "Scored",
              ic: "pen-line",
              def: `Write what ${APPBRAND.name} assesses, then set its weight`,
              isNew: true
            });
            S.w[id] = 0;
            setW(id, 15);
            S.wby = "hand";
            again(K);
            const f = one(document, `#view [data-s-cname="${id}"]`);
            selName(f);
            return;
          }
        });
      },
      esc(/** @type {App} */ K) {
        if (O01CRPOP && O01CRPOP.on()) {
          O01CRPOP.key({ key: "Escape", preventDefault() {}, target: document.body }, K, data(K));
          return true;
        }
        if (S.pop) {
          closePop(K);
          return true;
        }
        if (S.tw && S.tw.diff) {
          S.tw = null;
          again(K);
          return true;
        }
        if (S.nt) {
          S.nt = false;
          again(K);
          return true;
        }
        if (S.open) {
          S.open = null;
          again(K);
          return true;
        }
      }
    });
  })();
}
