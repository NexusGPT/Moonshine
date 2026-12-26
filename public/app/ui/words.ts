/* The words of the settings file for the screens: the two role names, the six stage names and the brand
   (product name, logo, colours). They come from the boot read (GET /api/v3/boot?with=app, part "app"; or
   GET /api/v3/boot/app when the start read did not carry it). The settings file gives the first words; the Team
   screen's own words win where it keeps them (APPWORDS.setRoles).

   APPWORDS
     roles            { recruiter, lead }
     stages           the six stage names, in order
     role(key)        the name of a role: "recruiter" or "lead" (any other key: the recruiter's name)
     stage(i)         the name of stage i (0 to 5)
     setRoles(r)      the Team screen's words win: { recruiter?, lead? }
   APPBRAND    { name, logo, colour, accent, chart } (logo: an address of the picture, or null)
   APPSEARCH   { defaultPlace, typedPlaces }: typedPlaces true when the people search takes a place as it was typed; defaultPlace is where a people search looks when neither it nor its need names a place (the settings'
                      search.defaultPlace); "" when the settings name none, or with no session: such a search looks everywhere
   APPSENDING  { start, end, zone, place }: the hours sequences send in, "HH:MM", the time zone they and the sending day are read in,
                      and that zone in words ("Brussels"): the settings' sending_hours, as the server's jobs read them
   With no answer at all (the server is not reached), the words of the product itself: Moonshine, Recruiter,
   Team lead and the six stage names below. */
import { APPBOOT } from "./store.ts";
import type { WindowLogo } from "../../../server/connectors/contracts/_shapes.ts";
import { answerOf } from "./read-ahead.ts";

export type Brand = { name: string; logo: string | null; colour: string; accent: string; chart: string };
export type SearchWords = { defaultPlace: string; typedPlaces: boolean };
export type Service = {
  search: string;
  searchName: string;
  searchCap: string;
  searchHead: string;
  network: string;
  networkName: string;
  networkCap: string;
  networkHead: string;
  networkLogo?: WindowLogo;
  email: string;
  emailName: string;
  emailCap: string;
  emailHead: string;
  messaging: string;
  messagingName: string;
  messagingCap: string;
  messagingHead: string;
  live: boolean | null;
  campaigns: boolean;
  replies: boolean;
  searchContact: boolean;
  searchFeedback: boolean;
};
export type StageKeys = {
  sourced: string;
  selected: string;
  contacted: string;
  replied: string;
  interviewed: string;
  submitted: string;
};
export type Words = {
  roles: { recruiter: string; lead: string };
  stages: string[];
  role(k: string): string;
  stage(i: number): string;
  short(i: number): string;
  setRoles(r: { recruiter?: unknown; lead?: unknown } | null | undefined): void;
  KEYS: readonly string[];
  KEY: Readonly<StageKeys>;
  step(v: unknown): number;
  key<T>(v: T): string | T;
  stageOf<T>(v: T): string | T;
  roleKey(v: unknown): "lead" | "recruiter";
  roleOf(v: unknown): string;
};
export let APPBRAND: Brand;
export let APPSEARCH: SearchWords;
export let APPSERVICE: Service;
export let APPWORDS: Words;
export let APPSENDING: { start: string; end: string; zone: string; place: string };

/** A count with its word: "1 need", "3 needs"; `words` for a plural that is not the word and an s. */
export function plural(n: number, word: string, words?: string) {
  return `${n} ${n === 1 ? word : words || `${word}s`}`;
}

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const BASE = {
      roles: { recruiter: "Recruiter", lead: "Team lead" },
      stages: [
        "Sourced",
        "Selected",
        "Contacted",
        "Replied",
        "Interviewed",
        "Submitted"
      ] /* the funnel's six steps (screen-need.ts STEPS) */,
      brand: { name: "Moonshine", logo: null, colour: "#141414", accent: "#F2B33D", chart: "#0078d7" },
      sending: { start: "09:00", end: "17:00", zone: "Europe/Brussels", place: "Brussels" }
    };
    function read() {
      const b = APPBOOT && APPBOOT.app;
      if (b) return b;
      try {
        const x = answerOf("/api/v3/boot/app");
        if (x.status === 200) return JSON.parse(x.responseText);
      } catch (e) {
        /* no server: the product's own words */
      }
      return null;
    }
    const app = read() || {};
    const w = app.words || {};
    const roles = Object.assign({}, BASE.roles, w.roles || {});
    const stages = Array.isArray(w.stages) && w.stages.length === 6 ? w.stages.slice() : BASE.stages.slice();
    /* The fixed KEYS of the six steps as records and code keep them (a person's p.stage, a compared value). A key is
     never drawn: a screen draws stageOf(key) or stage(i). The kit's own key "Interview" is step 4. */
    const KEYS = Object.freeze(["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]);
    const KEY = Object.freeze({
      sourced: KEYS[0],
      selected: KEYS[1],
      contacted: KEYS[2],
      replied: KEYS[3],
      interviewed: KEYS[4],
      submitted: KEYS[5]
    });
    const step = (v: unknown) => {
      const s = String(v == null ? "" : v)
        .trim()
        .toLowerCase();
      const i = KEYS.findIndex(k => k.toLowerCase() === s);
      return i >= 0 ? i : s === "interview" ? 4 : -1;
    };
    /* The role a stored member holds: "lead" or "Team lead" is the lead; any other ("recruiter", "Member", "Senior member") the recruiter. */
    const roleKey = (v: unknown) => {
      const s = String(v == null ? "" : v)
        .trim()
        .toLowerCase();
      return s === "lead" || s === "team lead" ? "lead" : "recruiter";
    };
    APPWORDS = {
      roles,
      stages,
      role: k => roles[k === "lead" ? "lead" : "recruiter"],
      stage: i => stages[i] ?? "",
      /* the short form a narrow funnel column draws: the product's own fifth name keeps its short "Interview"; a name of the settings is drawn whole */
      short: i => (i === 4 && stages[4] === BASE.stages[4] ? "Interview" : (stages[i] ?? "")),
      setRoles: r => {
        if (r && r.recruiter) roles.recruiter = String(r.recruiter);
        if (r && r.lead) roles.lead = String(r.lead);
      },
      KEYS,
      KEY,
      step,
      key: v => {
        const i = KEYS.findIndex(
          k =>
            k.toLowerCase() ===
            String(v == null ? "" : v)
              .trim()
              .toLowerCase()
        );
        return i >= 0 ? KEYS[i] : v;
      },
      stageOf: v => {
        const i = step(v);
        return i >= 0 ? stages[i] : v;
      },
      roleKey,
      roleOf: v => roles[roleKey(v)]
    };
    APPBRAND = Object.assign({}, BASE.brand, app.brand || {});
    APPSEARCH = {
      defaultPlace: app.search && typeof app.search.defaultPlace === "string" ? app.search.defaultPlace.trim() : "",
      typedPlaces: app.search?.typedPlaces === true
    };
    APPSENDING = { ...BASE.sending, ...app.sending };
    /* The names of the outside services a screen draws, from the connectors of the boot answer: app.connectors[kind].label
     and app.messaging.channels [{ id, label }]. A screen never writes a service's name itself; it draws:
       APPSERVICE.search    the people-search connector's label (where people are found, its fields, its profile pages)
       APPSERVICE.network   the label of the messaging channel "network" or "linkedin" (invitations, messages, paid messages, conversations)
       APPSERVICE.email     the label of the messaging channel "email" (the mailbox the emails go from)
       APPSERVICE.messaging the messaging connector's label (the service the accounts connect through)
     With no answer, an answer with no label, or a service nobody chose (state "none"), neutral words: never an outside
     service's name. */
    const SBARE: { [key: string]: string } = {
      search: "people search",
      network: "network",
      email: "e-mail",
      messaging: "messaging"
    };
    const SBASE: { [key: string]: string } = {
      search: "the people search",
      network: "the network",
      email: "e-mail",
      messaging: "messaging"
    };
    const con = app.connectors || {},
      chans = app.messaging && Array.isArray(app.messaging.channels) ? app.messaging.channels : [];
    /* a channel label written as a phrase ("a mail", "an invitation") or as the neutral word itself ("E-mail") is a plain word, not a
       name: the neutral words are used */
    const chan = (id: string) => {
      const c = chans.find((x: { id?: string; label?: string } | null) => x && x.id === id);
      const label = String(c?.label ?? "");
      return label && !/^(a|an|the)\s/i.test(label) && label.toLowerCase() !== SBARE[id] ? label : null;
    };
    /* a service nobody connected (the sample one, on own data) has no name to say: the neutral words are used */
    const lab = (k: string) => (con[k]?.label && con[k].state !== "none" ? String(con[k].label) : null);
    /* Four forms of each, so a sentence reads with a name and with the neutral word:
       search      "Scoutbase" | "the people search"   (after a preposition: "from", "in", "with")
       searchName  "Scoutbase" | "people search"       (after "a", "the", "your", "no", "every", or before a noun)
       searchCap   "Scoutbase" | "The people search"   (a sentence's subject)
       searchHead  "Scoutbase" | "People search"       (a label on its own, a title, a column head) */
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    const given: { [key: string]: string | null } = {
      search: lab("people-search"),
      network: chan("network") ?? chan("linkedin"),
      email: chan("email"),
      messaging: lab("messaging")
    };
    APPSERVICE = {
      search: "",
      searchName: "",
      searchCap: "",
      searchHead: "",
      network: "",
      networkName: "",
      networkCap: "",
      networkHead: "",
      email: "",
      emailName: "",
      emailCap: "",
      emailHead: "",
      messaging: "",
      messagingName: "",
      messagingCap: "",
      messagingHead: "",
      live: null,
      campaigns: false,
      replies: false,
      searchContact: false,
      searchFeedback: false
    };
    /* whether the messaging connection sends for real now (its live(), boot.ts app.messaging.live); null when not known */
    const live = app.messaging && typeof app.messaging.live === "boolean" ? app.messaging.live : null;
    for (const k of Object.keys(SBASE)) {
      const g = given[k];
      Object.assign(APPSERVICE, {
        [k]: g || SBASE[k],
        [k + "Name"]: g || SBARE[k],
        [k + "Cap"]: g || cap(SBASE[k]),
        [k + "Head"]: g || cap(SBARE[k])
      });
    }
    APPSERVICE.live = live;
    APPSERVICE.networkLogo = chans.find(
      (x: { id?: string } | null) => x?.id === "network" || x?.id === "linkedin"
    )?.logo;
    /* whether the messaging connection runs each sequence as its own campaign (boot.ts app.messaging.campaigns) */
    APPSERVICE.campaigns = !!(app.messaging && app.messaging.campaigns === true);
    /* whether the messaging connection answers a conversation of the Inbox itself (boot.ts app.messaging.replies) */
    APPSERVICE.replies = !!(app.messaging && app.messaging.replies === true);
    /* whether the people search gives a found person's e-mail and phone on a click (boot.ts app.search.contact) */
    APPSERVICE.searchContact = !!(app.search && app.search.contact === true);
    /* whether the people search wants to know who fits (boot.ts app.search.feedback, found-feedback.ts) */
    APPSERVICE.searchFeedback = app.search?.feedback === true;
  })();
}
