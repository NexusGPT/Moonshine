/* O01COPYSAMPLE: the invented copy of the CRM that copy.js answers from in the page's own sample mode (nostore=1, or no person signed in).
   Nothing leaves the page. Its records are the sample agency's: the 10 people of sample/roster.json with their CRM part (the sample CRM connector's
   people: kind, skills, jobs, the day a consultant is free), the clients of sample/crm/clients.json and of the connector (same ids, names, towns,
   contacts) and their open requests (sample/crm/requests.json). Every name is one of sample/invented-names.json; every mail is on example.test.
   Each call answers the shape of the server's route of the same name (server/app/routes/v3/crm-copy.mjs), with mode "sample".
   States of the drawings: "synced" (the default), "importing" (a run is reading), "noanswer" (the copy does not answer), "empty" (no import yet). */
/** @import { CopyQuery } from "../../../src/screen-types.ts" */
import { shared } from "./shared.js";

/** @typedef {[title: string, company: string, from: string, to: string | null]} SampleJob */
/** @typedef {[rid: string, first: string, last: string, title: string, town: string, kind: string, skills: string[], free: string | null, code: number, jobs: SampleJob[]]} SamplePersonRow */
/** @typedef {[id: string, first: string, last: string, role: string, team: string | null, mail: string]} SampleContactRow */
/** @typedef {[id: string, reference: string | null, title: string, contact: string | null, place: string | null, received: string]} SampleRequestRow */
/** @typedef {[cid: string, name: string, town: string | null, country: string | null, website: string | null, sector: string | null, contacts: SampleContactRow[], needs: SampleRequestRow[]]} SampleClientRow */
/** @typedef {{ code: number, kind: string, label: string, n: number }[] | { v: string, n: number }[]} FacetRows */

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const DAY = 86400000,
      iso = (/** @type {number} */ t) => new Date(t).toISOString().slice(0, 10),
      today = () => iso(Date.now());
    const SYNCED = new Date(
      Date.now() - 42 * 60000
    ).toISOString(); /* the last import ended 42 minutes before the page opened */
    /** @type {{ [code: string]: string }} */
    const CAND = { 0: "To qualify", 1: "Qualified", 2: "In process" },
      /** @type {{ [code: string]: string }} */
      RES = { 0: "Not available", 1: "On the bench", 2: "On a mission" };

    /* the people: [roster id, first, last, title, town, kind, skills, free from (a consultant), state code, jobs [title, company, from, to]] */
    /** @type {SamplePersonRow[]} */
    const PEOPLE_ROWS = [
      [
        "roster-1",
        "Ysolde",
        "Vantreck",
        "Planning data engineer",
        "Ghent",
        "resource",
        ["SQL", "Python", "Data pipelines", "Data warehouse"],
        "2026-11-20",
        1,
        [
          ["Planning data engineer", "Brivane", "2023-09-01", null],
          ["Planner", "Brivane", "2021-03-01", "2023-08-31"],
          ["Junior planner", "Talmerei", "2017-09-01", "2021-02-01"]
        ]
      ],
      [
        "roster-2",
        "Corwin",
        "Halbeck",
        "Site data engineer",
        "Antwerp",
        "resource",
        ["SQL", "Python", "Data pipelines", "Reporting"],
        "2026-12-01",
        2,
        [
          ["Site data engineer", "Lumenhal", "2022-01-01", null],
          ["Site engineer", "Lumenhal", "2019-06-01", "2021-12-31"],
          ["Field engineer", "Kadenwyck", "2015-10-01", "2019-05-01"]
        ]
      ],
      [
        "roster-3",
        "Neliah",
        "Brustor",
        "Cost data engineer",
        "Brussels",
        "resource",
        ["SQL", "Data pipelines", "Data warehouse", "Cost control"],
        "2026-12-30",
        2,
        [
          ["Cost data engineer", "Ostrelle", "2023-03-01", null],
          ["Cost engineer", "Ostrelle", "2020-01-01", "2023-02-28"],
          ["Estimator", "Ibervane", "2016-02-01", "2019-12-01"]
        ]
      ],
      [
        "roster-4",
        "Tobiah",
        "Quellmar",
        "Project data lead",
        "Leuven",
        "resource",
        ["SQL", "Python", "Reporting", "Project management"],
        "2027-01-25",
        2,
        [
          ["Project data lead", "Talmerei", "2022-05-01", null],
          ["Project manager", "Talmerei", "2018-04-01", "2022-04-30"],
          ["Site engineer", "Lumenhal", "2012-09-01", "2018-03-01"]
        ]
      ],
      [
        "roster-5",
        "Saskia",
        "Ondervel",
        "Contract data analyst",
        "Liege",
        "resource",
        ["SQL", "Reporting", "Contracts", "Claims"],
        "2027-03-15",
        2,
        [
          ["Contract data analyst", "Sorrelune", "2024-02-01", null],
          ["Contract manager", "Sorrelune", "2022-02-01", "2024-01-31"],
          ["Legal adviser", "Brivane", "2016-05-01", "2022-01-01"]
        ]
      ],
      [
        "roster-6",
        "Elric",
        "Mavendor",
        "Scheduling data analyst",
        "Namur",
        "resource",
        ["SQL", "Python", "Reporting", "Planning"],
        null,
        1,
        [
          ["Scheduling data analyst", "Kadenwyck", "2023-06-01", null],
          ["Planning engineer", "Kadenwyck", "2020-09-01", "2023-05-31"],
          ["Planner", "Ostrelle", "2017-01-01", "2020-08-01"]
        ]
      ],
      [
        "roster-7",
        "Liora",
        "Penhallow",
        "Reporting analyst",
        "Mechelen",
        "candidate",
        ["SQL", "Reporting", "Spreadsheets", "Estimating"],
        null,
        1,
        [
          ["Reporting analyst", "Ibervane", "2023-10-01", null],
          ["Quantity surveyor", "Ibervane", "2019-11-01", "2023-09-30"],
          ["Assistant surveyor", "Sorrelune", "2016-09-01", "2019-10-01"]
        ]
      ],
      [
        "roster-8",
        "Dariusz",
        "Feltrane",
        "BIM data coordinator",
        "Bruges",
        "candidate",
        ["SQL", "Python", "Building information models", "Structural design"],
        null,
        2,
        [
          ["BIM data coordinator", "Brivane", "2024-04-01", null],
          ["Design engineer", "Brivane", "2021-07-01", "2024-03-31"],
          ["Draughtsman", "Kadenwyck", "2018-09-01", "2021-06-01"]
        ]
      ],
      [
        "roster-9",
        "Amaya",
        "Corvellin",
        "Tender data analyst",
        "Hasselt",
        "candidate",
        ["SQL", "Reporting", "Tenders", "Estimating"],
        null,
        0,
        [
          ["Tender data analyst", "Lumenhal", "2026-03-01", null],
          ["Tender manager", "Lumenhal", "2017-03-01", "2026-02-28"],
          ["Sales engineer", "Talmerei", "2012-10-01", "2017-02-01"]
        ]
      ],
      [
        "roster-10",
        "Bram",
        "Tolvaneer",
        "Safety data analyst",
        "Mons",
        "candidate",
        ["Reporting", "Dashboards", "Spreadsheets", "Safety rules"],
        null,
        0,
        [
          ["Safety data analyst", "Ostrelle", "2026-02-01", null],
          ["Safety engineer", "Ostrelle", "2020-05-01", "2026-01-31"],
          ["Prevention adviser", "Ibervane", "2015-03-01", "2020-04-01"]
        ]
      ]
    ];
    const PEOPLE = PEOPLE_ROWS.map(([rid, first, last, title, town, kind, skills, free, code, jobs], i) => ({
      id: kind + ":" + rid,
      kind: kind === "candidate" ? "candidate" : "consultant",
      name: first + " " + last,
      short: first + " " + last[0] + ".",
      title,
      city: town,
      country: "Belgium",
      experience: null,
      skills,
      languages: [],
      state: { code, label: (kind === "candidate" ? CAND : RES)[code] },
      doNotContact: false,
      availability: kind === "resource" ? free : null,
      linkedin: null,
      linkedinFrom: null,
      since: iso(Date.UTC(2025, 2 + i, 3)),
      owner: null,
      updatedAt: new Date(Date.UTC(2026, 10, 30 - i, 9)).toISOString(),
      removedAt: null,
      photo: null,
      _first: first,
      _last: last,
      _rid: rid,
      _jobs: jobs
    }));
    /** @typedef {(typeof PEOPLE)[number]} SamplePerson */
    const line = (/** @type {SamplePerson} */ p) => Object.fromEntries(Object.entries(p).filter(([k]) => k[0] !== "_"));

    /* the clients: [crm id, name, town, country, website, sector, contacts [crm id, first, last, role, team, mail], requests [crm id, reference, title, contact, place, received]] */
    /** @type {SampleClientRow[]} */
    const CLIENTS_ROWS = [
      [
        "client-brivane",
        "Brivane Group",
        "Lyon",
        "France",
        "https://brivane.example.test",
        "Data and software",
        [
          [
            "sample-contact-1",
            "Maelis",
            "Drovanek",
            "Head of data",
            "Team North",
            "maelis.drovanek@brivane.example.test"
          ],
          [
            "sample-contact-2",
            "Oskarn",
            "Telbrisse",
            "Talent partner",
            "Team North",
            "oskarn.telbrisse@brivane.example.test"
          ]
        ],
        [["need-brivane-1", "REQ-0001", "Data engineer", "sample-contact-1", "Belgium", "2026-11-02"]]
      ],
      [
        "client-lumenhal",
        "Lumenhal SAS",
        "Nantes",
        "France",
        "https://lumenhal.example.test",
        "Construction",
        [
          [
            "sample-contact-3",
            "Ferelith",
            "Ambrecourt",
            "Works director",
            "Works",
            "ferelith.ambrecourt@lumenhal.example.test"
          ]
        ],
        [["need-lumenhal-1", "REQ-0002", "Site works manager", "sample-contact-3", "Nantes", "2026-11-20"]]
      ],
      [
        "client-ostrelle",
        "Ostrelle SA",
        "Lille",
        "France",
        null,
        "Engineering",
        [["sample-contact-4", "Joryn", "Kastelvar", "Hiring desk", null, "hiring.ostrelle@example.test"]],
        [["need-ostrelle-1", null, "Quantity surveyor", null, null, "2026-11-15"]]
      ],
      ["client-talmerei", "Talmerei", null, null, "https://talmerei.example.test", null, [], []],
      [
        "client-kadenwyck",
        "Kadenwyck",
        null,
        null,
        null,
        null,
        [],
        [["need-kadenwyck-1", null, "Safety engineer for a food plant", null, null, "2026-10-28"]]
      ]
    ];
    const CLIENTS = CLIENTS_ROWS.map(([cid, name, town, country, website, sector, contacts, needs], i) => ({
      cid,
      name,
      town,
      country,
      website,
      sector,
      contacts,
      needs,
      since: iso(Date.UTC(2023 + (i % 3), i * 2, 12))
    }));
    const NO_TEAM = "No team stated";
    const NONE_REL = () => ({ level: "none", requests12: 0, filled12: 0, points: 0, place: null, of: 0 });
    const byOutcome = () => ({
      idea: 0,
      sent: 0,
      meeting: 0,
      go: 0,
      "declined-client": 0,
      "declined-person": 0,
      unknown: 0
    });
    /** @typedef {(typeof CLIENTS)[number]} SampleClient */
    const domainOf = (/** @type {string | null} */ w) =>
      w
        ? String(w)
            .replace(/^https?:\/\//, "")
            .replace(/\/.*$/, "")
        : null;

    const S = { state: "synced", delay: 0, at: SYNCED };
    const fail = (/** @type {string} */ reason) => ({ mode: "sample", available: false, reason });
    const EMPTY = "The copy is empty: no import has run yet",
      NOANSWER = "The copy did not answer",
      NOT_HELD = "The copy does not hold this record";
    const off = () =>
      S.state === "noanswer"
        ? fail(NOANSWER)
        : S.state === "empty"
          ? Object.assign(fail(EMPTY), { empty: true })
          : null;
    const plain = (/** @type {string | null | undefined} */ s) =>
      String(s == null ? "" : s)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .trim();
    /**
     * @template T
     * @param {T[]} list
     * @param {CopyQuery} q
     * @param {number} dflt
     */
    const page = (list, q, dflt) => {
      const o = Math.max(0, Number(q.offset) || 0),
        l = q.limit === 0 ? 0 : Math.max(0, Math.min(200, q.limit == null ? dflt : +q.limit));
      return { offset: o, limit: l, rows: list.slice(o, o + l) };
    };

    /* the people of the copy a question keeps: the rules of server/app/crm-copy/read/people-sql.mjs over this small list */
    const freeWithin = (/** @type {SamplePerson} */ p, /** @type {number} */ days) =>
      p.kind === "consultant" &&
      p.availability != null &&
      /^\d{4}-\d{2}-\d{2}$/.test(p.availability) &&
      p.availability >= today() &&
      p.availability <= iso(Date.parse(today()) + days * DAY);
    /** @type {{ [view: string]: (p: SamplePerson) => boolean }} */
    const VIEWS = {
      all: () => true,
      consultants: p => p.kind === "consultant",
      bench: p => p.kind === "consultant" && p.state.code === 1
    };
    /**
     * @param {CopyQuery} q
     * @param {boolean} [skipView]
     */
    function keep(q, skipView) {
      const words = plain(q.q).split(/\s+/).filter(Boolean),
        days = Number(q.withinDays) || 60,
        view = q.view ? VIEWS[q.view] : undefined;
      return PEOPLE.filter(p => {
        if (q.removed === "only") return false;
        if (q.kind && p.kind !== q.kind) return false;
        if (!skipView && q.view === "free60" && !freeWithin(p, days)) return false;
        if (!skipView && view && !view(p)) return false;
        if (Array.isArray(q.states) && q.states.length && !q.states.includes(p.state.code)) return false;
        if (Array.isArray(q.skills) && !q.skills.every(s => p.skills.some(k => plain(k) === plain(s)))) return false;
        if (Array.isArray(q.towns) && q.towns.length && !q.towns.includes(p.city)) return false;
        if (Array.isArray(q.owners) && q.owners.length) return false;
        if (Array.isArray(q.ids) && q.ids.length && !q.ids.includes(p.id)) return false;
        if (Array.isArray(q.clients) && q.clients.length) return false;
        if (q.minYears != null || q.maxYears != null) return false; /* no experience is stated in this copy */
        if (!skipView && Array.isArray(q.exceptIds) && q.exceptIds.includes(p.id)) return false;
        const hay = plain([p.name, p.title, p.skills.join(" ")].join(" "));
        return words.every(w => hay.includes(w));
      });
    }
    /** @type {{ [sort: string]: (p: SamplePerson) => string | number | null }} */
    const SORT = {
      name: p => plain(p.name),
      state: p => p.state.code,
      town: p => plain(p.city),
      owner: () => null,
      experience: () => null,
      availability: p => p.availability,
      updated: p => p.updatedAt
    };
    /**
     * @param {SamplePerson[]} list
     * @param {CopyQuery} q
     */
    function order(list, q) {
      const words = plain(q.q).split(/\s+/).filter(Boolean),
        sort = q.sort || (words.length ? "relevance" : "updated"),
        d = q.dir ? (q.dir === "desc" ? -1 : 1) : sort === "updated" ? -1 : 1;
      if (sort === "relevance")
        return list
          .slice()
          .sort(
            (a, b) =>
              (plain(a.name).startsWith(words[0]) ? 0 : 1) - (plain(b.name).startsWith(words[0]) ? 0 : 1) ||
              (a.id < b.id ? -1 : 1)
          );
      const f = SORT[sort] || SORT.updated;
      return list.slice().sort((a, b) => {
        const x = f(a),
          y = f(b);
        if (x === y) return a.id < b.id ? -1 : 1;
        if (x == null) return 1;
        if (y == null) return -1;
        return (x < y ? -1 : 1) * d;
      });
    }
    const count = (/** @type {SamplePerson[]} */ list, /** @type {(p: SamplePerson) => string[]} */ f) => {
      /** @type {Map<string, number>} */
      const m = new Map();
      list.forEach(p => f(p).forEach(v => m.set(v, (m.get(v) || 0) + 1)));
      return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, 30);
    };
    /** @type {{ [facet: string]: (L: SamplePerson[], fq?: string) => FacetRows }} */
    const FACETS = {
      state: L => {
        /** @type {Map<string, number>} */
        const m = new Map();
        L.forEach(p => {
          const k = p.kind + "|" + p.state.code;
          m.set(k, (m.get(k) || 0) + 1);
        });
        return [...m]
          .map(([k, n]) => {
            const [kind, code] = k.split("|");
            return {
              code: +code,
              kind: kind === "consultant" ? "resource" : "candidate",
              label: (kind === "consultant" ? RES : CAND)[code],
              n
            };
          })
          .sort((a, b) => b.n - a.n || a.code - b.code);
      },
      skill: (L, fq) =>
        count(L, p => p.skills.filter(s => !fq || plain(s).includes(plain(fq)))).map(([v, n]) => ({ v, n })),
      town: (L, fq) =>
        count(L, p => [p.city].filter(t => t && (!fq || plain(t).includes(plain(fq))))).map(([v, n]) => ({ v, n })),
      owner: () => []
    };

    /* the open requests and contacts of a client, as the server's client route answers them */
    const contactOf = (/** @type {SampleClient} */ c, /** @type {SampleContactRow} */ k) => ({
      id: "contact:" + k[0],
      name: k[1] + " " + k[2],
      role: k[3],
      department: k[4],
      email: k[5],
      phone: null,
      town: c.town,
      state: 1,
      lastContact: null,
      removedAt: null
    });
    const needOf = (/** @type {SampleClient} */ c, /** @type {SampleRequestRow} */ n) => {
      const k = c.contacts.find(x => x[0] === n[3]);
      return {
        id: "opportunity:" + n[0],
        reference: n[1],
        title: n[2],
        state: { code: 5, label: "Open" },
        open: true,
        team: (k && k[4]) || NO_TEAM,
        contact: k ? { id: "contact:" + k[0], name: k[1] + " " + k[2] } : null,
        manager: null,
        place: n[4],
        start: null,
        end: null,
        received: n[5],
        answerDue: null,
        closed: null,
        proposals: 0,
        byOutcome: byOutcome()
      };
    };
    const clientLine = (/** @type {SampleClient} */ c) => ({
      id: "company:" + c.cid,
      crmNumber: c.cid,
      name: c.name,
      state: { code: 1, label: "Client" },
      town: c.town,
      sector: c.sector,
      domain: domainOf(c.website),
      owner: null,
      contacts: c.contacts.length,
      needs: c.needs.length,
      openNeeds: c.needs.length,
      proposals: 0,
      lastContact: null,
      removedAt: null,
      lastContactType: null,
      sent: 0,
      accepted: 0,
      placedNow: 0,
      relationship: NONE_REL(),
      logo: null
    });
    function clientRecord(/** @type {SampleClient} */ c) {
      const needs = c.needs.map(n => needOf(c, n)),
        /** @type {Map<string, { name: string, contacts: number, needs: number, openNeeds: number, proposals: number, byOutcome: ReturnType<typeof byOutcome> }>} */
        teams = new Map();
      c.contacts.forEach(k => {
        const t = k[4] || NO_TEAM;
        const e = teams.get(t) || {
          name: t,
          contacts: 0,
          needs: 0,
          openNeeds: 0,
          proposals: 0,
          byOutcome: byOutcome()
        };
        e.contacts++;
        teams.set(t, e);
      });
      needs.forEach(n => {
        const e = teams.get(n.team) || {
          name: n.team,
          contacts: 0,
          needs: 0,
          openNeeds: 0,
          proposals: 0,
          byOutcome: byOutcome()
        };
        e.needs++;
        e.openNeeds++;
        teams.set(n.team, e);
      });
      return {
        mode: "sample",
        available: true,
        syncedAt: S.at,
        client: {
          id: "company:" + c.cid,
          crmNumber: c.cid,
          name: c.name,
          state: { code: 1, label: "Client" },
          town: c.town,
          country: c.country,
          website: c.website,
          domain: domainOf(c.website),
          domainSource: c.website ? "crm" : null,
          sector: c.sector,
          phone: null,
          staff: null,
          parent: null,
          owner: null,
          since: c.since,
          updatedAt: S.at,
          removedAt: null,
          lastContact: null,
          sent: 0,
          accepted: 0,
          placedNow: 0,
          relationship: NONE_REL()
        },
        contacts: c.contacts.map(k => contactOf(c, k)),
        teams: [...teams.values()].sort(
          (a, b) => Number(a.name === NO_TEAM) - Number(b.name === NO_TEAM) || a.name.localeCompare(b.name)
        ),
        needs,
        proposals: { total: 0, offset: 0, limit: 200, rows: [] },
        placed: [],
        activity: { total: 0, offset: 0, limit: 100, rows: [] }
      };
    }
    const findClient = (/** @type {{ id?: string, name?: string }} */ kk) => {
      if (kk && kk.id) {
        const id = String(kk.id).replace(/^company:/, "");
        return CLIENTS.filter(c => c.cid === id);
      }
      const n = plain(kk && kk.name);
      return n ? CLIENTS.filter(c => plain(c.name) === n) : [];
    };

    const counts = () =>
      S.state === "empty"
        ? {
            candidate: 0,
            resource: 0,
            company: 0,
            contact: 0,
            opportunity: 0,
            positioning: 0,
            action: 0,
            removedPeople: 0
          }
        : {
            candidate: PEOPLE.filter(p => p.kind === "candidate").length,
            resource: PEOPLE.filter(p => p.kind === "consultant").length,
            company: CLIENTS.length,
            contact: CLIENTS.reduce((a, c) => a + c.contacts.length, 0),
            opportunity: CLIENTS.reduce((a, c) => a + c.needs.length, 0),
            positioning: 0,
            action: 0,
            removedPeople: 0
          };

    const api = {
      get state() {
        return S.state;
      },
      get delay() {
        return S.delay;
      },
      set delay(ms) {
        S.delay = Math.max(0, +ms || 0);
      },
      set(/** @type {string} */ state) {
        if (!["synced", "importing", "noanswer", "empty"].includes(state)) return false;
        S.state = state;
        if (state === "synced") S.at = new Date().toISOString();
        return true;
      },
      start() {
        S.state = "importing";
      },
      status() {
        if (S.state === "noanswer") return fail(NOANSWER);
        const now = new Date().toISOString(),
          c = counts(),
          run =
            S.state === "importing"
              ? {
                  id: "sample-run",
                  kind: "manual",
                  state: "running",
                  startedAt: now,
                  heartbeatAt: now,
                  progress: {
                    objects: {
                      candidate: { total: c.candidate, read: Math.ceil(c.candidate / 2) },
                      resource: { total: c.resource, read: Math.ceil(c.resource / 2) },
                      company: { total: c.company, read: 2 }
                    }
                  }
                }
              : null;
        return {
          mode: "sample",
          available: true,
          crm: "not-wired",
          syncedAt: S.state === "empty" ? null : S.at,
          run,
          lastFailed: null,
          counts: c
        };
      },
      people(/** @type {CopyQuery} */ q) {
        const o = off();
        if (o) return o;
        const t0 = performance.now(),
          L = order(keep(q || {}), q || {}),
          pg = page(L, q || {}, 50);
        /** @type {{ mode: string, available: boolean, total: number, offset: number, limit: number, tookMs: number, people: ReturnType<typeof line>[], facets?: { [facet: string]: FacetRows }, views?: { [view: string]: number } }} */
        const out = {
          mode: "sample",
          available: true,
          total: L.length,
          offset: pg.offset,
          limit: pg.limit,
          tookMs: 0,
          people: pg.rows.map(line)
        };
        if (Array.isArray(q.facets) && q.facets.length) {
          const F = keep({ ...q, removed: "without" });
          /** @type {{ [facet: string]: FacetRows }} */
          const facets = {};
          out.facets = facets;
          q.facets.forEach(f => {
            if (FACETS[f]) facets[f] = FACETS[f](F, q.facetQ);
          });
        }
        if (q.counts) {
          const B = keep({ ...q, view: "all" }, true),
            ex = new Set(Array.isArray(q.exceptIds) ? q.exceptIds : []);
          out.views = {
            all: B.length,
            consultants: B.filter(VIEWS.consultants).length,
            bench: B.filter(VIEWS.bench).length,
            free60: B.filter(p => freeWithin(p, Number(q.withinDays) || 60)).length,
            notcontacted: B.filter(p => !ex.has(p.id)).length
          };
        }
        out.tookMs = Math.round((performance.now() - t0) * 10) / 10;
        return out;
      },
      person(/** @type {string} */ id) {
        const o = off();
        if (o) return o;
        const p = PEOPLE.find(x => x.id === id);
        if (!p) return fail(NOT_HELD);
        const person = {
          ...line(p),
          crmNumber: p._rid,
          emails: [p._first.toLowerCase() + "." + p._last.toLowerCase() + "@example.test"],
          phones: [],
          summary: null,
          training: null,
          diplomas: [],
          languageLevels: [],
          positions: p._jobs.map(([title, company, from, to]) => ({ title, company, from, to })),
          cvs: 0,
          sectors: [],
          mobility: [],
          source: null,
          hrManager: null
        };
        return {
          mode: "sample",
          available: true,
          person,
          history: [
            { kind: "entered", at: p.since, type: null, text: null, by: null, need: null, outcome: null, reason: null }
          ],
          syncedAt: S.at,
          detailSyncedAt: S.at
        };
      },
      clients(/** @type {CopyQuery} */ q) {
        const o = off();
        if (o) return o;
        q = q || {};
        const words = plain(q.q).split(/\s+/).filter(Boolean),
          d = q.dir === "desc" ? -1 : 1;
        let L = CLIENTS.filter(
          c =>
            words.every(w => plain(c.name).includes(w)) &&
            (!q.withOpenNeeds || c.needs.length) &&
            (!Array.isArray(q.owners) || !q.owners.length) &&
            (!Array.isArray(q.levels) || !q.levels.length || q.levels.includes("none")) &&
            (!Array.isArray(q.states) || !q.states.length || q.states.includes(1))
        ).map(clientLine);
        /** @type {{ [sort: string]: (c: ReturnType<typeof clientLine>) => number }} */
        const keys = {
          openNeeds: c => c.openNeeds,
          proposals: c => c.proposals,
          lastContact: () => 0,
          relationship: () => 0
        };
        const key = q.sort ? keys[q.sort] : undefined;
        L.sort(
          (a, b) => (key ? (key(a) - key(b)) * d : 0) || plain(a.name).localeCompare(plain(b.name)) * (key ? 1 : d)
        );
        const pg = page(L, q, q.rest ? 5000 : 50);
        return {
          mode: "sample",
          available: true,
          total: L.length,
          offset: pg.offset,
          limit: pg.limit,
          clients: pg.rows
        };
      },
      client(/** @type {{ id?: string, name?: string }} */ kk) {
        const o = off();
        if (o) return o;
        const hit = findClient(kk);
        if (!hit.length) return fail(NOT_HELD);
        return clientRecord(hit[0]);
      },
      proposals(/** @type {string} */ id, /** @type {number} */ offset) {
        const o = off();
        if (o) return o;
        return findClient({ id }).length
          ? { mode: "sample", available: true, total: 0, offset: offset || 0, limit: 200, rows: [] }
          : fail(NOT_HELD);
      },
      activity(/** @type {string} */ id, /** @type {number} */ offset) {
        const o = off();
        if (o) return o;
        return findClient({ id }).length
          ? { mode: "sample", available: true, total: 0, offset: offset || 0, limit: 100, rows: [] }
          : fail(NOT_HELD);
      }
    };
    shared.O01COPYSAMPLE = api;
  })();
}
