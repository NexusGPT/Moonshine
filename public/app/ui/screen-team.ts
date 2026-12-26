/* The Team screen (view o01-team): the members of the team with their needs, accounts and week, and the team's rules of contact.
   This file holds what is true and what a click changes; ui/team/*.tsx draws it.
   REAL: a signed-in person's members (the server's, team-list.ts), their accounts and sends (their connection rows), the needs
   each one owns, the people of the needs and which of them work at a client of the agency (computed from their profiles).
   SAMPLE, without a sign-in: the accounts, the sends and the last activity of the kit's own members. */
import type { App, Member, Need, Needs, Person } from "../../../src/screen-types.ts";
import type { SeqApi } from "./screen-sequences.ts";
export type Acc = [state: string, detail: string];
export type Today = { [limit: string]: number };
type Accounts = { network?: boolean; email?: boolean; week?: number[]; today?: Today };
export type DocMember = {
  id: string;
  n: string;
  i: string;
  role: string;
  team: string;
  active: boolean;
  target: number;
  ind: string[];
  kit?: number | null;
  me?: boolean;
  email?: string;
  access?: string;
  ends?: string | null;
  server?: boolean;
  userId?: string | null;
};
export type Invite = { mail: string; role: string; needs: number[]; at: string; state: string };
export type Limits = { [limit: string]: number };
export type Rules = {
  lim: Limits;
  who: number;
  free: number;
  clients: string[] | null;
  back: string[];
  why: { [id: string]: { scope: string; reason: string } };
  wait?: number;
  cliEdited?: boolean;
};
export type Doc = { teams: string[]; members: DocMember[]; invites: Invite[]; rules: Rules; seq: number };
export type Brief = {
  n: string;
  i: string;
  me?: boolean;
  own: string;
  ind: string[];
  rev: number;
  int: number;
  rep?: number;
  partner: boolean;
  id: string;
  team: string;
  active: boolean;
  target: number;
  email: string;
};
export type MemberRow = {
  b: Brief;
  i: number;
  d: DocMember;
  role: string;
  acc: Acc[];
  today: Today;
  week: number[];
  last: string;
  needs: Need[];
  contacted: number;
  src: string;
  sends: number;
};
export type AtClient = { p: Person; i: number; c: string };
import { AppStore } from "./store.ts";
import { dayIn } from "./sequence-figures.ts";
import { APPBRAND, APPSENDING, APPSERVICE, APPWORDS } from "./words.ts";
import { TEAM } from "../_kit/team.ts";
import { O01CLOCK, O01MODE } from "./data.ts";
import { O01NEEDPPL } from "./screen-need.ts";
import { interviewedThisWeek } from "./step-days.ts";
import { O01SEQ } from "./screen-sequences.ts";
import { O01FIG } from "./screen-dash.ts";
import { APP } from "../_kit/app.ts";
import { shared } from "./shared.ts";
import { O01TLIST } from "./team-list.ts";
import type { Ask, TeamMember } from "./team-list.ts";
import { answerOf } from "./read-ahead.ts";

/** The needs document the screens share; it is built before any screen draws. */
const needsOf = (K: App) => {
  if (!shared.O01) throw new Error("the needs document is not built yet");
  return shared.O01(K);
};

export let O01TEAM: {
  /** the members as this screen lists them; asks the server for them once, and the page draws again when it answers */
  rows(K: App): MemberRow[];
  /** the names of the members of the person's own team; empty until the server has answered, and the page then draws again */
  names(K: App): Set<string>;
  accounts(id: string | number): Acc[] | null;
  me(): { idx: number; n: string } | null;
  rules(): Rules;
  /** the member with this account; undefined until the server has answered, and for one who left */
  ofUser(userId: string): { n: string } | undefined;
};
export let CREW: ReturnType<typeof model>;

/** Whether a need counts for a member: a team lead has every open need of the team, a recruiter the ones they own. */
export function ownsNeed(n: Need, name: string, lead: boolean) {
  return lead || (n.own || []).some(o => o.n === name);
}

function model() {
  /* The role and stage words come from the settings (ui/words.ts); a member keeps a role KEY, "recruiter" or "lead". */
  const W = APPWORDS;
  let XX: Needs | undefined;
  const data = (K: App) => XX || (XX = needsOf(K));
  /* A signed-in person: the mode answer of the server says real (data.ts O01MODE). Read here without building the
   screens' shared document (O01), so the Team screen's list does not depend on it. */
  const signedIn = () => !!(O01MODE && O01MODE.mode === "real");
  /* the days of "Sends this week": the sample's Monday to Friday, its Friday today; a signed-in person's Monday to Sunday */
  const DAYS = signedIn() ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Mon", "Tue", "Wed", "Thu", "Fri"],
    today = () => (signedIn() ? (new Date(dayIn(APPSENDING.zone)(new Date())).getUTCDay() + 6) % 7 : 4);
  /* The three accounts a member connects, in the messaging connector's channel words (ui/words.ts APPSERVICE; the paid message is its
   own seat) and neutral icons: the core names no outside product. */
  const PAID = "Paid messages";
  const ACC: [string, string][] = [
    [APPSERVICE.networkHead, "share-2"],
    [PAID, "mail-plus"],
    [APPSERVICE.emailHead, "mail"]
  ];
  /* SAMPLE: per member, in the order partner then the members of the kit. */
  const SAMPLE: { role: string; acc: Acc[] | null; today: Today; week: number[]; last: string }[] = [
    {
      role: "lead",
      acc: [
        ["ok", "Last sync 6 min ago"],
        ["none", "No seat"],
        ["ok", "Last sync 2 min ago"]
      ],
      today: { inv: 0, msg: 2, inm: 0, mail: 3 },
      week: [4, 7, 3, 6, 5],
      last: "Today " + O01CLOCK.todayAt(115, 1)
    },
    {
      role: "recruiter",
      acc: null,
      today: { inv: 6, msg: 9, inm: 2, mail: 5 },
      week: [31, 26, 18, 29, 22],
      last: "Now"
    },
    {
      role: "recruiter",
      acc: [
        ["ok", "Last sync 3 min ago"],
        ["ok", "Last sync 3 min ago"],
        ["ok", "Last sync 1 min ago"]
      ],
      today: { inv: 18, msg: 16, inm: 8, mail: 9 },
      week: [44, 52, 47, 49, 51],
      last: "Today " + O01CLOCK.todayAt(48, 3)
    },
    {
      role: "recruiter",
      acc: [
        ["ok", "Last sync 12 min ago"],
        ["bad", "Signed out at " + O01CLOCK.todayAt(140)],
        ["ok", "Last sync 4 min ago"]
      ],
      today: { inv: 0, msg: 3, inm: 0, mail: 6 },
      week: [21, 0, 14, 17, 9],
      last: "Today " + O01CLOCK.todayAt(140)
    },
    {
      role: "recruiter",
      acc: [
        ["ok", "Last sync 20 min ago"],
        ["ok", "Last sync 20 min ago"],
        ["warn", "Not connected yet"]
      ],
      today: { inv: 2, msg: 4, inm: 5, mail: 0 },
      week: [12, 15, 9, 13, 11],
      last: "Yesterday 17:30"
    },
    {
      role: "recruiter",
      acc: [
        ["ok", "Last sync 2 min ago"],
        ["ok", "Last sync 8 min ago"],
        ["ok", "Last sync 2 min ago"]
      ],
      today: { inv: 20, msg: 12, inm: 4, mail: 7 },
      week: [38, 41, 36, 44, 43],
      last: "Today " + O01CLOCK.todayAt(72, 2)
    }
  ];
  /* The limits a day, per account. SAMPLE values; a team default each member keeps. */
  const LIMS: [string, string, string, string][] = [
    ["inv", APPSERVICE.networkHead, "user-plus", "Invitations"],
    ["msg", APPSERVICE.networkHead, "message-square", "Messages"],
    ["inm", PAID, "mail-plus", "Paid messages"],
    ["mail", APPSERVICE.emailHead, "mail", "Emails"]
  ];
  /* No wait here: a wait is the team's only once a person saves one (the reader takes a stored wait as the team's value). */
  const R0 = (): Rules => ({
    lim: { inv: 20, msg: 40, inm: 25, mail: 60 },
    who: 1,
    free: 2,
    clients: null,
    back: [],
    why: {}
  });
  /* The first values of the rules of contact ("File starts, Team screen wins"): the reader's answer (server/app/rules/contact-rules.ts,
   GET /api/v3/rules/contact), read once, the way ui/words.ts reads the settings' words. With no answer: the product's own first values. */
  let FIRST: { daysBetweenContacts: number; contactOwnClientsPeople: boolean } | null = null;
  const first = () =>
    FIRST ||
    (FIRST = (() => {
      const out = { daysBetweenContacts: 30, contactOwnClientsPeople: false };
      try {
        const x = answerOf("/api/v3/rules/contact");
        if (x.status === 200) {
          const a = JSON.parse(x.responseText) || {};
          if (Number.isInteger(a.daysBetweenContacts) && a.daysBetweenContacts >= 0)
            out.daysBetweenContacts = a.daysBetweenContacts;
          if (typeof a.contactOwnClientsPeople === "boolean") out.contactOwnClientsPeople = a.contactOwnClientsPeople;
        }
      } catch (e) {
        /* no server: the product's own first values */
      }
      return out;
    })());
  const waitOf = () =>
    typeof R.wait === "number" && Number.isInteger(R.wait) && R.wait >= 0 ? R.wait : first().daysBetweenContacts;
  /* The team document "x.team": members, teams, roles, targets, invitations and the rules of contact. Seeded from the kit's TEAM (placeholder names). */
  const ROLES = ["recruiter", "lead"]; /* the two role keys; drawn as W.role(key) */
  const SEED = (): Doc => {
    const T = TEAM || { name: "Team", partner: { n: W.role("lead"), i: "P" }, members: [] };
    return {
      teams: [T.name],
      members: [{ ...T.partner, partner: true }, ...T.members]
        .map((b: { n: string; i: string; partner?: boolean; ind?: string[]; none?: boolean }, i) => ({
          id: "m" + i,
          n: b.n,
          i: b.i,
          role: b.partner ? "lead" : "recruiter",
          team: T.name,
          active: true,
          target: b.partner ? 0 : 5,
          ind: (b.ind || []).slice(),
          kit: i,
          none: !!b.none
        }))
        .filter(m => !m.none)
        .map(({ none, ...m }) => m) /* real mode: no partner is known (data.ts) */,
      invites: [],
      rules: R0(),
      seq: 0
    };
  };
  /* The kit's own names, read before anything renames them: a stored member under one of them is the kit's placeholder, drawn under
   the signed-in name where the kit marks it me; any other stored member keeps its own name (only the signed-in person's name is you). */
  const KITN = new Set(TEAM ? [TEAM.partner, ...TEAM.members].filter(Boolean).map((b: Member) => b.n) : []);
  const DOC: Doc = AppStore ? AppStore.get("x.team", SEED, 1) : SEED();
  if (!DOC.rules) DOC.rules = R0();
  if (!Array.isArray(DOC.rules.back)) DOC.rules.back = [];
  if (!DOC.rules.why) DOC.rules.why = {};
  const R = DOC.rules;
  const keep = () => {
    if (AppStore) AppStore.save("x.team");
  };
  const pk = (K: App, i: number) => String((K.P[i] || {}).id || i);
  const isBack = (K: App, i: number) => R.back.includes(pk(K, i));

  /* ---------- the people of the team ---------- */
  /* Needs, people contacted and replies of a member: from the needs they own and, when it exists, O01SEQ. A need's six counts are the
     Dashboard's (O01FIG), so both screens show the same figures. */
  const sumCounts = (K: App, ns: Need[]) =>
    ns.map(n => O01FIG.needCounts(K, n)).reduce((a, c) => a.map((v, i) => v + c[i]), [0, 0, 0, 0, 0, 0]);
  /* "You" is the person the sidebar shows (the kit prints K.H.member in .side .me). The kit marks one member me: that member is shown under that name. */
  const meName = (K: App) => String((K.H && K.H.member) || "").trim();
  const ini = (n: string) =>
    String(n || "")
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  /* A signed-in person: the people of the team are the server's (GET /api/screens/team, read by O01TLIST below), in the shape of the
   team document's members; the screen's other parts (the needs, the sequences, the rules) still come from the page's documents.
   Not read yet: no member, and the read is asked once; when it answers, the screen draws again. */
  let askedServer = false;
  const dayOf = (iso: string | null | undefined) => {
    const t = Date.parse(iso || "");
    return isNaN(t) ? "" : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  function serverMembers(): DocMember[] {
    const d = O01TLIST?.state.data;
    if (!d) {
      if (O01TLIST && !askedServer) {
        askedServer = true;
        O01TLIST.reread();
      }
      return [];
    }
    return d.members.map(m => ({
      id: m.memberId,
      n: m.name,
      i: ini(m.name),
      role: m.role === "partner" ? "lead" : "recruiter",
      team: d.team.name,
      active: m.access === "active" || m.access == null,
      target:
        m.role === "partner"
          ? 0
          : m.week && typeof m.week.interviewTarget === "number" && Number.isInteger(m.week.interviewTarget)
            ? m.week.interviewTarget
            : 5,
      ind: (m.industries || []).map(x => x.industry),
      me: m.memberId === d.viewer.memberId,
      email: m.email || "",
      access: m.access || "active",
      ends: m.inviteEndsAt || null,
      server: true,
      userId: m.userId
    }));
  }
  const serverTeam = () => (signedIn() ? O01TLIST?.state.data : null) || null;
  /* each member's own accounts, from their connection rows (GET /api/v3/connections/team-accounts members: network and e-mail of each
   member, the same record the member's own card reads, and the real sends that went from those accounts): asked once; when it
   answers, an open Team screen draws again */
  const ACCS: { asked: boolean; members: { [id: string]: Accounts } } = { asked: false, members: {} };
  const accsOf = (id: string | number) => {
    if (!ACCS.asked && AppStore && !AppStore.off && typeof fetch === "function") {
      ACCS.asked = true;
      fetch("/api/v3/connections/team-accounts")
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          if (!j || !j.members || typeof j.members !== "object") return;
          ACCS.members = j.members;
          if (document.body.dataset.cur === "o01-team") APP.redraw();
        })
        .catch(e => console.info("[app team] accounts: " + ((e && e.message) || e)));
    }
    return Object.hasOwn(ACCS.members, String(id)) ? ACCS.members[String(id)] : null;
  };
  /* the Accounts column of a member of the server: network, paid seat (none read yet), e-mail; null until the read answers */
  const serverAcc = (id: string | number): Acc[] | null => {
    const a = accsOf(id);
    return a
      ? [
          a.network ? ["ok", "Connected"] : ["warn", "Not connected yet"],
          ["none", "No seat"],
          a.email ? ["ok", "Connected"] : ["warn", "Not connected yet"]
        ]
      : null;
  };
  const docMembers = () => (signedIn() ? serverMembers() : DOC.members);
  function members(K: App): MemberRow[] {
    const X = data(K),
      T = K.T,
      kit = [{ ...T.partner, ind: [], rev: 0, rep: 0, int: 0, partner: true }, ...T.members];
    const sequences: SeqApi & {
      byMember?(name: string): { contacted?: number | null; replied?: number | null } | null;
    } = O01SEQ;
    const seq = sequences && typeof sequences.byMember === "function" ? sequences : null;
    const ON = X.openNeeds().map(
      o => o.n
    ); /* open-rule: the open needs, worked out once per draw (NOW: load figures) */
    return docMembers().map((d, i) => {
      const kb: Partial<Member> = d.kit != null ? kit[d.kit] || {} : {},
        partner = W.roleKey(d.role) === "lead";
      const me = d.server ? d.me : !!meName(K) && (d.n === meName(K) || (!!kb.me && KITN.has(d.n)));
      const b: Brief = {
        n: me && !d.server ? meName(K) : d.n,
        i: me && !d.server ? ini(meName(K)) : d.i,
        me,
        own: d.n,
        ind: d.ind || [],
        rev: kb.rev || 0,
        int: 0,
        partner,
        id: d.id,
        team: d.team,
        active: d.active !== false,
        target: d.target == null ? 5 : d.target,
        email: d.email || ""
      };
      const s: { acc: Acc[] | null; today: Today; week: number[]; last: string } =
        !X.real && d.kit != null && SAMPLE[d.kit]
          ? SAMPLE[d.kit]
          : {
              acc: [
                ["warn", "Not connected yet"],
                ["none", "No seat"],
                ["warn", "Not connected yet"]
              ],
              today: { inv: 0, msg: 0, inm: 0, mail: 0 },
              week: DAYS.map(() => 0),
              last: "Not signed in yet"
            };
      const fromHome = (): Acc[] => K.H.accounts.map(a => [a.state === "connected" ? "ok" : "bad", a.detail]);
      const acc = (d.server && serverAcc(d.id)) || s.acc || fromHome();
      const sent = d.server ? accsOf(d.id) : null,
        week = sent?.week ?? s.week;
      const needs = ON.filter(n => ownsNeed(n, d.n, partner));
      const sq = seq?.byMember ? seq.byMember(d.n) : null;
      const c = sumCounts(K, needs),
        contacted = sq && sq.contacted != null ? sq.contacted : c[2];
      b.rep = sq && sq.replied != null ? sq.replied : c[3];
      b.int = interviews(K, needs, c[4]);
      if (d.server) b.rev = needs.reduce((a, n) => a + O01NEEDPPL.of(n).review, 0);
      /* a member of the server: the day the code of an invitation ends; no activity is read yet (never a sample time) */
      const last = !d.server
        ? b.active
          ? s.last
          : "Deactivated"
        : d.access === "invited"
          ? `code ends ${dayOf(d.ends)}`
          : "";
      return {
        b,
        i,
        d,
        role: W.roleOf(d.role),
        acc,
        today: sent?.today ?? s.today,
        week,
        last,
        needs,
        contacted,
        src: sq ? "sequences" : "needs",
        sends: week.reduce((a, v) => a + v, 0)
      };
    });
  }
  const accBad = (m: MemberRow) => m.acc.filter(a => a[0] === "bad" || a[0] === "warn").length;
  const seats = (m: MemberRow) => m.acc.filter(a => a[0] !== "none").length;
  /* The clients of the rule: the list a person saved, else computed at each draw from the needs (never stored, so new needs and new data show). */
  const clientList = (K: App): string[] =>
    R.cliEdited && Array.isArray(R.clients)
      ? R.clients
      : first().contactOwnClientsPeople
        ? []
        : [
            ...new Set(
              data(K)
                .needs.filter(Boolean)
                .map(n => n.client)
            )
          ];
  const rx = (n: string) => new RegExp("\\b" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
  const hasClient = (x: { p: Person; i: number; c: string | undefined }): x is AtClient => !!x.c;
  const atClient = (K: App, list: string[]) =>
    K.P.map((p, i) => ({
      p,
      i,
      c: list.find(n => rx(n).test(((p.positions || [])[0] || {}).company || p.current || ""))
    })).filter(hasClient);

  /* ---------- what the screen shows now ---------- */
  const draftNow = (K: App) => ({
    lim: { ...R.lim },
    wait: waitOf(),
    who: R.who,
    free: R.free,
    clients: [...clientList(K)]
  });
  type Rule = "lim" | "wait" | "cli" | "who";
  type Ui = {
    /** the state of the address the rest belongs to; another one starts it again */
    of: string;
    tab: string;
    /** the member beside the list, or on the whole page when `full` */
    sel: number | null;
    full: boolean;
    manage: boolean;
    newTeam: string;
    /** the question asked before a member of the server changes */
    ask: { m: TeamMember; ask: Ask; busy: boolean } | null;
    /** the invitation being written */
    invite: { mail: string; role: string; share: number[] } | null;
    /** the server is asked for the invitation */
    inviting: boolean;
    /** the rule being changed, with the values not saved yet */
    edit: Rule | null;
    draft: ReturnType<typeof draftNow>;
    /** the person at a client whose panel is open */
    ro: number | null;
    everyNeed: boolean;
    reason: string;
  };
  const UI: Ui = {
    of: "",
    tab: "members",
    sel: null,
    full: false,
    manage: false,
    newTeam: "",
    ask: null,
    invite: null,
    inviting: false,
    edit: null,
    draft: { lim: {}, wait: 0, who: 0, free: 0, clients: [] },
    ro: null,
    everyNeed: false,
    reason: ""
  };
  /** Shows what changed. */
  const set = (to: Partial<Ui>) => {
    Object.assign(UI, to);
    APP.redraw();
  };
  const saved = (words: string, to: Partial<Ui> = {}) => {
    keep();
    set(to);
    APP.toast(words);
  };
  /** The values the address asks for, once each time it names another state. */
  function follow(K: App, state: string) {
    if (state === UI.of) return;
    const out = atClient(K, clientList(K));
    Object.assign(UI, {
      of: state,
      tab: /^(rules|rule-edit|ruled-out)$/.test(state) ? "rules" : "members",
      sel: state === "member" ? 2 : null,
      full: false,
      manage: false,
      invite: state === "invite" ? newInvite() : null,
      edit: state === "rule-edit" ? "wait" : null,
      draft: { ...draftNow(K), ...(state === "rule-edit" ? { wait: 14 } : {}) },
      ro: state === "ruled-out" ? (out.at(-1)?.i ?? null) : null
    });
  }
  const newInvite = () => ({ mail: "", role: "recruiter", share: [] });
  const tab = (to: string) => set({ tab: to, sel: null, full: false, ro: null, edit: null });
  const open = (i: number | null) => set({ sel: i, full: UI.full && i != null, manage: false });
  const step = (K: App, by: number) => open(Math.max(0, Math.min(members(K).length - 1, (UI.sel ?? 0) + by)));

  /* ---------- the head and the figures ---------- */
  /** The team's name and its lead: the server's for a signed-in person, else the kit's. */
  function head(K: App, ms: MemberRow[]) {
    const d = serverTeam();
    if (!signedIn()) return { name: K.T.name, lead: K.T.partner.n };
    const lead = ms.find(m => m.b.partner && m.d.access !== "invited") || ms.find(m => m.b.partner);
    return { name: d?.team.name ?? "", lead: lead?.b.n ?? "" };
  }
  /** the interviews of this week on these needs: what the weekly target is held against. The sample keeps no days: its own figure */
  function interviews(K: App, needs: Need[], sample: number) {
    const X = data(K);
    if (!X.real) return sample;
    return needs.reduce((a, n) => {
      const key = String(n.id ?? X.needs.indexOf(n));
      return a + interviewedThisWeek(O01NEEDPPL.of(n).people, key, APPSENDING.zone);
    }, 0);
  }
  function figures(K: App, ms: MemberRow[]) {
    /* each need once: two members can share one */
    const needs = data(K)
        .openNeeds()
        .map(o => o.n),
      all = sumCounts(K, needs),
      seat = ms.reduce((a, m) => a + seats(m), 0),
      bad = ms.reduce((a, m) => a + accBad(m), 0);
    return {
      sends: ms.reduce((a, m) => a + m.sends, 0),
      week: DAYS.map((_, i) => ms.reduce((a, m) => a + m.week[i], 0)),
      replies: all[3],
      interviews: interviews(K, needs, all[4]),
      target: ms.reduce((a, m) => a + (m.b.active && !m.b.partner ? m.b.target : 0), 0),
      seats: seat,
      bad,
      out: atClient(K, clientList(K)).filter(x => !isBack(K, x.i)).length
    };
  }

  /** Whether the signed-in person runs the team on the server. */
  const leads = () => {
    const d = serverTeam();
    return !!d && d.viewer.role === "partner" && d.viewer.canEdit === true;
  };
  /* ---------- an invitation ---------- */
  const mailOk = () => /\S+@\S+\.\S+/.test(UI.invite?.mail ?? "");
  /** the needs ticked in an invitation are the member's too, by the name the team list has for them */
  function share(K: App, name: string, needs: number[]) {
    if (!needs.length) return;
    const X = data(K),
      theirs = X.needs.filter(n => needs.includes(n.i) && !ownsNeed(n, name, false));
    for (const n of theirs) n.own = [...(n.own ?? []), { n: name, i: ini(name), ind: [] }];
    if (theirs.length) X.save("needs");
  }
  async function send() {
    const v = UI.invite;
    if (!v || !mailOk() || UI.inviting) return;
    const mail = v.mail.trim();
    if (!signedIn()) {
      DOC.invites.push({
        mail,
        role: v.role,
        needs: v.share,
        at: new Date().toISOString().slice(0, 16),
        state: "dry run"
      });
      return saved(`Not sent: dry run. The invitation would go to ${mail}`, { invite: null });
    }
    set({ inviting: true });
    /* the server asks for a name: "noor.halvik@" reads as Noor Halvik until the person writes their own */
    const name =
      mail
        .split("@")[0]
        .split(/[._-]+/)
        .filter(Boolean)
        .map(w => w[0].toUpperCase() + w.slice(1))
        .join(" ") || mail;
    const refused = await O01TLIST.invite({
      name,
      email: mail,
      role: v.role === "lead" ? "partner" : "member"
    });
    if (!refused) share(APP, name, v.share);
    /* a refusal leaves the form open with what was typed: nothing is invited */
    set(refused ? { inviting: false } : { inviting: false, invite: null });
    APP.toast(refused || O01TLIST.mailToast() || `${APPBRAND.name} sends no e-mail: give ${mail} the code shown once`);
  }
  /* ---------- the rules of contact ---------- */
  const WHO: [name: string, says: string][] = [
    ["Only the member who wrote first", "Nobody else writes to the person."],
    ["Another member, after asking the first", `${APPBRAND.name} asks the first member; a yes opens the contact.`],
    ["Anyone, after a quiet time", "Free for all once the first contact is old enough."]
  ];
  const now = (K: App, rule: Rule) => (UI.edit === rule ? UI.draft : draftNow(K));
  /** The days a wait can have; the one in force, which the settings can set, can be picked again. */
  const waits = () => [...new Set([3, 5, 7, 10, 14, waitOf()])].sort((a, b) => a - b);
  /** The four limits, each with the sends of today of the members who have such an account. */
  const limits = (K: App, ms: MemberRow[]) =>
    LIMS.map(([key, acc, icon, name]) => {
      const max = now(K, "lim").lim[key],
        j = ACC.findIndex(a => a[0] === acc),
        who = ms
          .filter(m => m.acc[j][0] !== "none")
          .map(m => ({ id: m.d.id, i: m.b.i, name: m.b.n, n: m.today[key], over: m.today[key] >= max }));
      return {
        key,
        icon,
        name,
        /* the network has two limits: its name stands beside both */
        on: acc === APPSERVICE.networkHead ? acc : "",
        max,
        who,
        most: Math.max(0, ...who.map(m => m.n)),
        cut: ms.reduce((a, m) => a + Math.max(0, m.today[key] - max), 0)
      };
    });
  /** What the values not saved yet will stop: nothing chosen yet, nothing that changes, or the lines that say it. */
  function stops(K: App, ms: MemberRow[]): { stops: boolean; lines: string[] } {
    const d = UI.draft,
      rule = UI.edit;
    if (rule === "wait") {
      const was = waitOf();
      return d.wait === was
        ? { stops: false, lines: ["No change yet: pick a new wait"] }
        : { stops: d.wait > was, lines: [`A second contact waits ${d.wait} days, not ${was}`] };
    }
    if (rule === "who")
      return d.who === R.who && d.free === R.free
        ? { stops: false, lines: ["No change yet: pick another choice"] }
        : { stops: d.who === 0, lines: [`From the next message: ${whoSays(d)}`] };
    if (rule === "cli") {
      const n = atClient(K, d.clients).length,
        was = atClient(K, clientList(K)).length;
      return {
        stops: n > was,
        lines: [
          `${n} of the ${K.P.length} people of the open needs would be ruled out${n === was ? "" : `, today ${was}`}`
        ]
      };
    }
    if (!LIMS.some(([k]) => d.lim[k] !== R.lim[k])) return { stops: false, lines: ["No change yet: set a new limit"] };
    const lines = limits(K, ms)
      .filter(l => l.cut)
      .map(l => `${l.cut} ${l.name.toLowerCase()} of today would have been stopped`);
    return lines.length
      ? { stops: true, lines }
      : { stops: false, lines: ["Nothing of today changes at these limits"] };
  }
  const whoSays = ({ who, free }: { who: number; free: number }) =>
    who === 2 ? `anyone, after ${free} month${free === 1 ? "" : "s"}` : WHO[who][0].toLowerCase();
  const startEdit = (K: App, rule: Rule, to: Partial<Ui["draft"]> = {}) =>
    set({ edit: rule, ro: null, draft: { ...(UI.edit === rule ? UI.draft : draftNow(K)), ...to } });
  function saveRule() {
    const d = UI.draft;
    if (UI.edit === "lim") R.lim = d.lim;
    else if (UI.edit === "wait") R.wait = d.wait;
    else if (UI.edit === "who") Object.assign(R, { who: d.who, free: d.free });
    else if (UI.edit === "cli") Object.assign(R, { clients: d.clients, cliEdited: true });
    saved("Saved for the team. Applies from the next send.", { edit: null });
  }

  /* ---------- a person at a client ---------- */
  function ruledOut(K: App) {
    const hit = atClient(K, clientList(K)).find(x => x.i === UI.ro);
    return hit ? { ...hit, back: isBack(K, hit.i), why: R.why[pk(K, hit.i)] } : null;
  }
  const openPerson = (i: number | null) => set({ ro: i, everyNeed: false, reason: "" });
  function bringBack(K: App) {
    if (UI.ro == null || isBack(K, UI.ro)) return;
    const id = pk(K, UI.ro),
      scope = UI.everyNeed ? "every need" : data(K).open.need;
    R.back.push(id);
    R.why[id] = { scope, reason: UI.reason.trim() };
    saved(`Brought back for ${scope}`);
  }
  function ruleOutAgain(K: App) {
    if (UI.ro == null) return;
    const id = pk(K, UI.ro);
    R.back = R.back.filter(x => x !== id);
    delete R.why[id];
    saved("Ruled out again. Saved for the team.");
  }

  return {
    ui: UI,
    set,
    saved,
    keep,
    follow,
    tab,
    open,
    step,
    data,
    signedIn,
    DAYS,
    today,
    ROLES,
    ACC,
    LIMS,
    WHO,
    R,
    DOC,
    ini,
    members,
    serverAcc,
    serverMembers,
    serverTeam,
    leads,
    meName,
    head,
    figures,
    seats,
    accBad,
    newInvite,
    mailOk,
    send,
    share,
    clientList,
    atClient,
    isBack,
    waitOf,
    now,
    waits,
    limits,
    stops,
    startEdit,
    saveRule,
    ruledOut,
    openPerson,
    bringBack,
    ruleOutAgain
  };
}

const onScreen = () => document.body.dataset.cur === "o01-team";

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  CREW = model();
  const { ui, set } = CREW;
  O01TEAM = {
    rows: K => CREW.members(K),
    names: K => new Set((CREW.signedIn() ? CREW.serverMembers() : K.T.members).map(m => m.n)),
    ofUser: userId => CREW.serverMembers().find(m => m.userId === userId),
    accounts: id => CREW.serverAcc(id),
    me() {
      const K = APP;
      if (!K || !K.T) return null;
      const idx = K.T.members.findIndex((b: Member) => b.me);
      return idx < 0 ? null : { idx, n: CREW.meName(K) || K.T.members[idx].n };
    },
    rules: () => JSON.parse(JSON.stringify(CREW.R))
  };
  document.addEventListener("click", e => {
    if (e.target instanceof Element && e.target.closest("[data-tm-invite]")) set({ invite: CREW.newInvite() });
  });
  /* Enter saves the rule being changed, wherever the focus is but in a text or on Cancel: the kit gives a screen no Enter key */
  document.addEventListener(
    "keydown",
    e => {
      if (e.key !== "Enter" || !ui.edit || !onScreen() || !(e.target instanceof Element)) return;
      if (e.target.closest("input:not([type=radio]), textarea, [data-s-cancel]")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      CREW.saveRule();
    },
    true
  );
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-team"] = {
    title: "Team",
    icon: "users-round",
    nav: "o01-team",
    states: [
      ["loaded", "Members"],
      ["member", "A member beside the list"],
      ["invite", "Invite a member"],
      ["rules", "Rules of contact"],
      ["rule-edit", "A rule being changed"],
      ["ruled-out", "A person ruled out, and the way back"]
    ],
    crumbs: () => "<b>Team</b>",
    /* a team of one invites from its own line in the list */
    acts: K =>
      CREW.signedIn() && (CREW.members(K).length < 2 || !CREW.leads())
        ? ""
        : `<button class="btn ${ui.edit || ui.ro != null ? "" : "pri"}" data-tm-invite>${K.ic("user-plus")}<span class="lbl">Invite a member</span>${K.kbd("I")}</button>`,
    view: () => import("./team/team.tsx"),
    esc() {
      /* the page hears Escape before a dialog does */
      if (ui.ask) set({ ask: null });
      else if (ui.invite) set({ invite: null });
      else if (ui.edit) set({ edit: null });
      else if (ui.full) set({ full: false });
      else if (ui.sel != null || ui.ro != null) set({ sel: null, ro: null });
      else return;
      return true;
    },
    key(k, _e, K) {
      if (k === "i") set({ invite: CREW.newInvite() });
      else if (k === "b" && ui.ro != null) CREW.bringBack(K);
      else if ((k === "j" || k === "k") && ui.sel != null) CREW.step(K, k === "j" ? 1 : -1);
      else return;
      return true;
    }
  };
}
