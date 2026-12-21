/* Moonshine version: the team and its rules of contact. A team lead runs the team.
   Brief: members with role, the needs each owns, the state of their accounts, activity of the week; a member beside the list
   with expand; invite a member; the rules of contact, each editable in place: daily limits per account, the wait before a second contact,
   a person at a client is ruled out and can be brought back, who may contact a person another member already contacted.
   REAL: the members and their industries, replies, interviews and people to review (the kit's team), the needs each owns (data.js),
   the ten people, their current employer, and which of them work at a client of the agency (computed from the profiles).
   SAMPLE: roles beyond partner and member, account states other than your own, every send count, every limit and its value,
   dates of messages, last activity, the clients of the agency after the three of data.js (from the earlier signed rules drawing). */
(function () {
  const reg = (id, def) => {
    (window.SCREENS = window.SCREENS || {})[id] = { states: [["loaded", "Loaded"]], ...def };
  };
  /* The role and stage words come from the settings (ui/words.js); a member keeps a role KEY, "recruiter" or "lead". */
  const W = window.APPWORDS;
  let XX;
  const data = K => XX || (XX = window.O01(K));
  /* A signed-in person: the mode answer of the server says real (data.js window.O01MODE). Read here without building the
     screens' shared document (window.O01), so the Team screen's list does not depend on it. */
  const signedIn = () => !!(window.O01MODE && window.O01MODE.mode === "real");
  /* a phone: a window of 760 px or less */
  const PH = () => !!window.matchMedia && matchMedia("(max-width:760px)").matches;
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"],
    TODAY = 4;
  /* The three accounts a member connects, in the messaging connector's channel words (ui/words.js APPSERVICE; the paid message is its
     own seat) and neutral icons: the core names no outside product. */
  const PAID = "Paid messages";
  const ACC = [
    [window.APPSERVICE.networkHead, "share-2"],
    [PAID, "mail-plus"],
    [window.APPSERVICE.emailHead, "mail"]
  ];
  /* SAMPLE: per member, in the order partner then the members of the kit. */
  const SAMPLE = [
    {
      role: "lead",
      acc: [
        ["ok", "Last sync 6 min ago"],
        ["none", "No seat"],
        ["ok", "Last sync 2 min ago"]
      ],
      today: { inv: 0, msg: 2, inm: 0, mail: 3 },
      week: [4, 7, 3, 6, 5],
      last: "Today " + window.O01CLOCK.todayAt(115, 1)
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
      last: "Today " + window.O01CLOCK.todayAt(48, 3)
    },
    {
      role: "recruiter",
      acc: [
        ["ok", "Last sync 12 min ago"],
        ["bad", "Signed out at " + window.O01CLOCK.todayAt(140)],
        ["ok", "Last sync 4 min ago"]
      ],
      today: { inv: 0, msg: 3, inm: 0, mail: 6 },
      week: [21, 0, 14, 17, 9],
      last: "Today " + window.O01CLOCK.todayAt(140)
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
      last: "Today " + window.O01CLOCK.todayAt(72, 2)
    }
  ];
  /* The clients of the agency. The first three are the clients of data.js; the rest come from the earlier signed rules drawing (team Projects unit). */
  const MORE = [
    "Northmere Rail",
    "Ostbrook Energy",
    "Valdane Aero",
    "Wrenfield Utilities",
    "Saltmarsh Steel",
    "Greyhollow Transit",
    "Pembridge Power",
    "Thornwick Gas",
    "Lowmoor Water",
    "Ravensgate Logistics",
    "Quillon Nuclear"
  ]; /* invented names, in the style of the invented clients of _data/data.js */
  /* The limits a day, per account. SAMPLE values; a team default each member keeps. */
  const LIMS = [
    ["inv", window.APPSERVICE.networkHead, "user-plus", "Invitations"],
    ["msg", window.APPSERVICE.networkHead, "message-square", "Messages"],
    ["inm", PAID, "mail-plus", "Paid messages"],
    ["mail", window.APPSERVICE.emailHead, "mail", "Emails"]
  ];
  /* No wait here: a wait is the team's only once a person saves one (the reader takes a stored wait as the team's value). */
  const R0 = () => ({
    lim: { inv: 20, msg: 40, inm: 25, mail: 60 },
    who: 1,
    free: 2,
    clients: null,
    back: [],
    why: {}
  });
  /* The first values of the rules of contact ("File starts, Team screen wins"): the reader's answer (server/app/rules/contact-rules.mjs,
     GET /api/v3/rules/contact), read once, the way ui/words.js reads the settings' words. With no answer: the product's own first values. */
  let FIRST = null;
  const first = () =>
    FIRST ||
    (FIRST = (() => {
      const out = { daysBetweenContacts: 30, contactOwnClientsPeople: false };
      try {
        const x = new window.XMLHttpRequest();
        x.open("GET", "/api/v3/rules/contact", false);
        x.send();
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
  const waitOf = () => (Number.isInteger(R.wait) && R.wait >= 0 ? R.wait : first().daysBetweenContacts);
  /* The team document "x.team": members, teams, roles, targets, invitations and the rules of contact. Seeded from the kit's TEAM (placeholder names). */
  const ROLES = ["recruiter", "lead"]; /* the two role keys; drawn as W.role(key) */
  const SEED = () => {
    const T = window.TEAM || { name: "Team", partner: { n: W.role("lead"), i: "P" }, members: [] };
    return {
      teams: [T.name],
      members: [{ ...T.partner, partner: true }, ...T.members]
        .map((b, i) => ({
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
        .map(({ none, ...m }) => m) /* real mode: no partner is known (data.js) */,
      invites: [],
      rules: R0(),
      seq: 0
    };
  };
  /* The kit's own names, read before anything renames them: a stored member under one of them is the kit's placeholder, drawn under
     the signed-in name where the kit marks it me; any other stored member keeps its own name (only the signed-in person's name is you). */
  const KITN = new Set(window.TEAM ? [window.TEAM.partner, ...window.TEAM.members].filter(Boolean).map(b => b.n) : []);
  const DOC = window.AppStore ? window.AppStore.get("x.team", SEED, 1) : SEED();
  if (!DOC.rules) DOC.rules = R0();
  if (!Array.isArray(DOC.rules.back)) DOC.rules.back = [];
  if (!DOC.rules.why) DOC.rules.why = {};
  const R = DOC.rules;
  const keep = () => {
    if (window.AppStore) window.AppStore.save("x.team");
  };
  const pk = (K, i) => String((K.P[i] || {}).id || i);
  const isBack = (K, i) => R.back.includes(pk(K, i));
  const M = {
    last: "",
    tab: "members",
    sel: null,
    full: false,
    invite: false,
    edit: null,
    draft: null,
    ro: null,
    scope: 0,
    mail: "",
    role: 0,
    share: new Set([0]),
    top: 0,
    keep: false,
    manage: false,
    newTeam: ""
  };
  let KK = null;

  /* ---------- the people of the team ---------- */
  /* Figures per member. Needs, people contacted and replies: computed from the needs each member owns (X.needs) and, when it exists, window.O01SEQ.
     Interviews and people to review: from the kit's team. Sends a day and account states: SAMPLE. */
  /*
     The need with i===0 counts its people K.P by the step saved on the person (p.o01st[key of the need], written by the need page), else by K.stage;
     every other need reads its saved fields. The same rule as cnt(n, "d30") of screen-dash.js. */
  const STEPKEYS = ["found", "kept", "contacted", "replied", "interview", "submitted"];
  function counts(K, n) {
    /* One computation: the Dashboard's count when it is loaded (screen-dash.js sets window.O01FIG), this copy otherwise. */
    if (window.O01FIG && typeof window.O01FIG.needCounts === "function") {
      try {
        const c = window.O01FIG.needCounts(K, n);
        if (Array.isArray(c) && c.length === 6) return c;
      } catch (e) {
        /* fall back to the copy below */
      }
    }
    const X = window.O01X || data(K);
    if (!(n && n.i === 0 && K.P && K.P.length)) return STEPKEYS.map(k => (n && n[k]) || 0);
    const n0 = X.needs.find(x => x.i === 0),
      at = n0 ? X.needs.indexOf(n0) : 0,
      key = String(n0 && n0.id != null ? n0.id : at < 0 ? 0 : at);
    const sub = K.P.find(p => K.stage(p) === "Interview");
    const st = p => {
      const o = p && p.o01st,
        v = o && typeof o === "object" ? o[key] : null;
      if (v != null && !isNaN(+v)) return Math.max(0, Math.min(5, +v));
      const s = K.stage(p);
      return p === sub
        ? 5
        : s === "Interview"
          ? 4
          : s === W.KEY.replied
            ? 3
            : s === W.KEY.contacted
              ? 2
              : s === "Kept"
                ? 1
                : 0;
    };
    return [0, 1, 2, 3, 4, 5].map(i => K.P.filter(p => st(p) >= i).length);
  }
  const sumCounts = (K, ns) =>
    ns.reduce(
      (a, n) => {
        const c = counts(K, n);
        return a.map((v, i) => v + c[i]);
      },
      [0, 0, 0, 0, 0, 0]
    );
  /* "You" is the person the sidebar shows (the kit prints K.H.member in .side .me). The kit marks one member me: that member is shown under that name. */
  const meName = K => String((K.H && K.H.member) || "").trim();
  const ini = n =>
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
  const TL = () => window.O01TLIST;
  let askedServer = false;
  const dayOf = iso => {
    const t = Date.parse(iso || "");
    return isNaN(t) ? "" : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  function serverMembers() {
    const d = TL() && TL().state().data;
    if (!d) {
      if (TL() && !askedServer) {
        askedServer = true;
        TL().reread();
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
        m.role === "partner" ? 0 : m.week && Number.isInteger(m.week.interviewTarget) ? m.week.interviewTarget : 5,
      ind: (m.industries || []).map(x => x.industry),
      me: m.memberId === d.viewer.memberId,
      email: m.email || "",
      access: m.access || "active",
      ends: m.inviteEndsAt || null,
      server: true
    }));
  }
  const serverTeam = () => {
    const d = TL() && TL().state().data;
    return d || null;
  };
  /* each member's own accounts, from their connection rows (GET /api/v3/connections/team-accounts members: network and e-mail of each
     member, the same record the member's own card reads): asked once; when it answers, an open Team screen draws again */
  const ACCS = { asked: false, members: {} };
  const accsOf = id => {
    if (!ACCS.asked && window.AppStore && !window.AppStore.off && typeof fetch === "function") {
      ACCS.asked = true;
      fetch("/api/v3/connections/team-accounts")
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          if (!j || !j.members || typeof j.members !== "object") return;
          ACCS.members = j.members;
          if (KK && document.querySelector("#view .scr.v-o01-team")) KK.redraw();
        })
        .catch(e => console.info("[app team] accounts: " + ((e && e.message) || e)));
    }
    return Object.hasOwn(ACCS.members, String(id)) ? ACCS.members[String(id)] : null;
  };
  /* the Accounts column of a member of the server: network, paid seat (none read yet), e-mail; null until the read answers */
  const serverAcc = id => {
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
  function members(K) {
    const X = data(K),
      T = K.T,
      kit = [{ ...T.partner, ind: [], rev: 0, rep: 0, int: 0, partner: true }, ...T.members];
    const seq = window.O01SEQ && typeof window.O01SEQ.byMember === "function" ? window.O01SEQ : null;
    const ON = X.openNeeds().map(
      o => o.n
    ); /* open-rule: the open needs, worked out once per draw (NOW: load figures) */
    return docMembers().map((d, i) => {
      const kb = d.kit != null ? kit[d.kit] || {} : {},
        partner = W.roleKey(d.role) === "lead";
      const me = d.server ? d.me : !!meName(K) && (d.n === meName(K) || (!!kb.me && KITN.has(d.n)));
      const b = {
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
      const s =
        !X.real && d.kit != null && SAMPLE[d.kit]
          ? SAMPLE[d.kit]
          : {
              acc: [
                ["warn", "Not connected yet"],
                ["none", "No seat"],
                ["warn", "Not connected yet"]
              ],
              today: { inv: 0, msg: 0, inm: 0, mail: 0 },
              week: [0, 0, 0, 0, 0],
              last: "Not signed in yet"
            };
      const acc =
        (d.server && serverAcc(d.id)) ||
        s.acc ||
        K.H.accounts.map(a => [a.state === "connected" ? "ok" : "bad", a.detail]);
      const needs = partner ? ON : ON.filter(n => n.own.some(o => o.n === d.n));
      const sq = seq ? seq.byMember(d.n) : null;
      const c = sumCounts(K, needs),
        contacted = sq && sq.contacted != null ? sq.contacted : c[2];
      b.rep = sq && sq.replied != null ? sq.replied : c[3];
      b.int = c[4];
      /* a member of the server: the state of the invitation, else no activity the page can read yet (never a sample time) */
      const last = d.server
        ? d.access === "invited"
          ? "Invited, the code ends on " + dayOf(d.ends)
          : d.access === "ended"
            ? "Invitation ended"
            : "No activity read yet"
        : b.active
          ? s.last
          : "Deactivated";
      return {
        b,
        i,
        d,
        role: W.roleOf(d.role),
        acc,
        today: s.today,
        week: s.week,
        last,
        needs,
        contacted,
        src: sq ? "sequences" : "needs",
        sends: s.week.reduce((a, v) => a + v, 0)
      };
    });
  }
  const SMP = {
    toString: () =>
      window.O01X && window.O01X.real
        ? ""
        : `<span class="o01cn-smp" data-tip="Sample figure: no real source yet">sample</span>`
  }; /* real mode: no sample figure, so no mark */
  /* Read by other screens: the members, the rules, and whether a person is ruled out (works at a client of the agency and was not brought back). */
  window.O01TEAM = {
    members: () => DOC.members.map(m => ({ ...m })),
    accounts: id => serverAcc(id) /* the Accounts column of a member of the server, from their connection rows */,
    teams: () => DOC.teams.slice(),
    me() {
      const K = KK || window.APP;
      if (!K || !K.T) return null;
      const idx = K.T.members.findIndex(b => b.me);
      return idx < 0 ? null : { idx, n: meName(K) || K.T.members[idx].n };
    },
    counts(n) {
      const K = KK || window.APP;
      return K ? counts(K, n) : STEPKEYS.map(k => (n && n[k]) || 0);
    },
    memberCounts(name) {
      const K = KK || window.APP,
        X = window.O01X;
      if (!K || !X) return [0, 0, 0, 0, 0, 0];
      const me = this.me(),
        nm = me && name === me.n ? K.T.members[me.idx].n : name;
      return sumCounts(
        K,
        X.openNeeds()
          .map(o => o.n)
          .filter(n => n.own.some(o => o.n === nm))
      );
    },
    rules: () => JSON.parse(JSON.stringify(R)),
    ruledOut(person) {
      const K = KK || window.APP;
      if (!K || !K.P) return false;
      const i =
        typeof person === "number"
          ? person
          : K.P.indexOf(person) >= 0
            ? K.P.indexOf(person)
            : K.P.findIndex(p => person && p.id != null && p.id === person.id);
      const p = i >= 0 ? K.P[i] : person;
      if (!p) return false;
      const emp = ((p.positions || [])[0] || {}).company || p.current || "";
      const c = clientList(K).find(n => rx(n).test(emp));
      return !!c && !(i >= 0 && isBack(K, i));
    }
  };
  const accBad = m => m.acc.filter(a => a[0] === "bad" || a[0] === "warn").length;
  const seats = m => m.acc.filter(a => a[0] !== "none").length;
  /* The clients of the rule: the list a person saved, else computed at each draw from the needs (never stored, so new needs and new data show). */
  const clientList = K =>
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
          ].concat(MORE.filter(c => !data(K).needs.some(n => n.client === c)));
  const rx = n => new RegExp("\\b" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
  const atClient = (K, list) =>
    K.P.map((p, i) => ({
      p,
      i,
      c: list.find(n => rx(n).test(((p.positions || [])[0] || {}).company || p.current || ""))
    })).filter(x => x.c);
  const logoOf = (K, name, size) => {
    const n = data(K).needs.find(x => x.client === name);
    return window.O01LOGO(K, n || { client: name, domain: "", tone: "soft" }, size);
  };

  /* ---------- small drawings ---------- */
  const bars = (K, w, cls = "") => {
    const mx = Math.max(...w, 1);
    return `<span class="o01tm-bars ${cls}">${w.map((v, i) => `<i class="${i === TODAY ? "o01tm-td" : ""} ${v ? "" : "o01tm-z"}" style="--h:${Math.max(6, Math.round((v / mx) * 100))}%" data-tip="${DAYS[i]}: ${v} sends"></i>`).join("")}</span>`;
  };
  const dot = st => "o01tm-" + (st === "none" ? "no" : st);
  const accIcons = (K, m) =>
    `<span class="o01tm-acc">${m.acc.map((a, j) => `<span class="o01tm-ai ${dot(a[0])}" data-tip="${ACC[j][0]}: ${K.esc(a[1])}">${K.ic(ACC[j][1])}<i></i></span>`).join("")}</span>`;
  const logos = (K, ns0, k = 3) => {
    const ns = ns0.filter((n, j) => ns0.findIndex(x => x.client === n.client) === j);
    return `<span class="o01tm-lgs">${ns
      .slice(0, k)
      .map(n => window.O01LOGO(K, n, "sm"))
      .join("")}${ns.length > k ? `<span class="o01tm-more num">+${ns.length - k}</span>` : ""}</span>`;
  };
  const rolePill = m =>
    m.d && m.d.access === "invited"
      ? `<span class="pill t-mute">Invited</span>`
      : m.d && m.d.access === "ended"
        ? `<span class="pill t-mute">Invitation ended</span>`
        : !m.b.active
          ? `<span class="pill t-mute">Inactive</span>`
          : m.b.partner
            ? `<span class="pill t-ink">${window.APP.esc(W.role("lead"))}</span>`
            : `<span class="pill t-mute">${window.APP.esc(m.role)}</span>`;

  /* ---------- the head of the screen ---------- */
  /* The team's name and its team lead: the server's for a signed-in person, else the kit's. */
  function teamHead(K, ms) {
    const d = signedIn() ? serverTeam() : null;
    if (!d) return K.T;
    const lead = ms.find(m => m.b.partner && m.d.access !== "invited") ||
      ms.find(m => m.b.partner) || { b: { n: "", i: "" } };
    return { ...K.T, name: d.team.name, partner: { n: lead.b.n, i: lead.b.i } };
  }
  function head(K, ms, slim) {
    const T = teamHead(K, ms),
      X = data(K),
      sends = ms.reduce((a, m) => a + m.sends, 0),
      wk = DAYS.map((_, i) => ms.reduce((a, m) => a + m.week[i], 0));
    const ON = X.openNeeds().map(o => o.n),
      all = sumCounts(K, ON),
      rep = all[3],
      itv = all[4],
      /* each need once, the shared count */ member = ms.filter(m => !m.b.partner && m.b.active).length,
      tgt = ms.reduce((a, m) => a + (m.b.active && !m.b.partner ? m.b.target : 0), 0);
    const seat = ms.reduce((a, m) => a + seats(m), 0),
      bad = ms.reduce((a, m) => a + accBad(m), 0),
      ro = atClient(K, clientList(K)).filter(x => !isBack(K, x.i)).length;
    const tile = (cls, ic, v, l, x, extra = "") =>
      `<div class="o01tm-k ${cls}"><div class="o01tm-kh"><span class="tile sm t-soft">${K.ic(ic)}</span><small>${l}</small></div><div class="o01tm-kv"><b class="num">${v}</b>${x}</div>${extra}</div>`;
    return `<header class="o01tm-hd"><span class="tile t-ink o01tm-mark">${K.esc(T.name[0])}</span><div class="tt"><h1>${K.esc(T.name)}${/\bteam$/i.test(T.name) ? "" : " team"}</h1><small>${K.bfaces([T.partner], 18)}${K.esc(W.role("lead"))} ${K.esc(T.partner.n)}<i></i>${ms.length} member${ms.length === 1 ? "" : "s"}<i></i>${ON.length} open need${ON.length === 1 ? "" : "s"}</small></div><span class="sp"></span>
        <div class="o01seg o01tm-tabs">${[
          ["members", "users-round", "Members", ms.length],
          ["rules", "shield-check", "Rules of contact", 4]
        ]
          .map(
            ([id, ic, l, n]) =>
              `<button class="${M.tab === id ? "on" : ""}" data-s-tab="${id}">${K.ic(ic)}${l}<em class="num">${n}</em></button>`
          )
          .join("")}</div></header>
      ${
        slim
          ? ""
          : `<section class="card o01tm-ks">
        ${tile("o01tm-w", "send", sends, "Sends this week", `<span class="o01tm-ku">all accounts ${SMP}</span>`, bars(K, wk, "o01tm-kpi"))}
        ${tile("", "reply", rep, "Replies", `<span class="o01tm-ku">open needs of the team</span>`)}
        ${tile("", "video", itv, "Interviews", `<span class="o01tm-ku">of ${tgt}, the team's weekly target</span>`, `<span class="o01tm-gauge"><u style="width:${Math.round((itv / Math.max(1, tgt)) * 100)}%"></u></span>`)}
        ${tile(bad ? "o01tm-warn" : "", "plug", `${seat - bad}<small>/${seat}</small>`, "Accounts connected", bad ? `<span class="o01tm-ku o01tm-bad">${bad} to fix</span>` : `<span class="o01tm-ku">all fine</span>`)}
        ${tile("", "shield-x", ro, "Ruled out this week", `<span class="o01tm-ku">at a client of the agency</span>`, "")}
      </section>`
      }`;
  }

  /* ---------- the members ---------- */
  function needCell(K, m) {
    const ns = m.needs,
      rest = ns.slice(2),
      nm = n =>
        `<span class="o01tm-nn" data-tm-need data-tip="${K.esc(n.need + " · " + n.client)}">${window.O01LOGO(K, n, "xs")}<b data-tm-title data-tm-full="${K.esc(n.need)}">${K.esc(n.need)}</b></span>`;
    if (!ns.length) return `<span class="o01tm-nd o01tm-nd2"><span class="muted">No need yet</span></span>`;
    return `<span class="o01tm-nd o01tm-nd2"><span class="t"><span class="o01tm-nl2">${nm(ns[0])}</span>${ns[1] ? `<span class="o01tm-nl2">${nm(ns[1])}${rest.length ? `<em class="o01tm-nmore num" data-tm-more data-tip="${K.esc(ns.map(n => n.need + ", " + n.client).join("; "))}">+${rest.length}</em>` : ""}</span>` : ""}</span></span>`;
  }
  /* A team of one: the person's own line, then the line that asks for the first colleague (a team lead) */
  function firstColleague(K, ms) {
    const d = signedIn() ? serverTeam() : null;
    if (!d || ms.length > 1) return "";
    const lead = d.viewer.role === "partner" && d.viewer.canEdit;
    return `<div class="o01tm-first" data-ta-first-row><span class="t"><b data-ta-first>Invite your first colleague.</b><small>${lead ? "They get a one-time code to sign up with their e-mail." : "A team lead invites the people of this team."}</small></span>${lead ? `<button class="btn pri sm" data-setstate="invite">${K.ic("user-plus")}Invite a member${K.kbd("I")}</button>` : ""}</div>`;
  }
  function table(K, ms) {
    const sel = M.sel;
    const row =
      m => `<div class="o01tm-tr ${sel === m.i ? "on" : ""} ${m.b.active ? "" : "o01tm-off"}" data-s-mem="${m.i}"${m.d && m.d.server ? ` data-ta-row="${K.esc(m.d.id)}"` : ""} style="--i:${m.i}">
        <span class="o01tm-who">${K.bav(m.b, 34)}<span class="t"><b>${K.esc(m.b.n)}${m.b.me ? `<em>you</em>` : ""}</b><small>${m.d && m.d.server ? K.esc(m.b.email) : `${m.b.team !== K.T.name ? "Team " + K.esc(m.b.team) + (m.b.ind.length ? " · " : "") : ""}${m.b.partner ? "Runs the team" : m.b.ind.map(K.esc).join(" · ")}`}</small></span></span>
        <span data-ta-rolew>${rolePill(m)}</span>
        ${needCell(K, m)}
        <span class="o01tm-ac">${accIcons(K, m)}${accBad(m) ? `<small class="o01tm-bad">${K.esc(m.acc.find(a => a[0] === "bad" || a[0] === "warn")[1])}</small>` : `<small>${seats(m)} connected</small>`}</span>
        <span class="o01tm-wk">${bars(K, m.week)}<b class="num">${m.sends}</b></span>
        <span class="o01tm-n r num ${m.b.rep ? "" : "o01tm-z"}" data-tip="${m.contacted} people contacted, ${m.b.rep} replied, from the ${m.src} of the member">${m.b.rep || 0}</span>
        <span class="o01tm-iv">${m.b.partner || !m.b.target ? `<span class="muted">No target</span>` : `${K.stepsN(m.b.int || 0)}<b class="num">${m.b.int || 0}<small>/${m.b.target}</small></b>`}</span>
        <span class="o01tm-la ${m.last === "Now" ? "o01tm-now" : ""}">${m.last === "Now" ? `<i class="live"></i>` : ""}${K.esc(m.last)}</span></div>`;
    return `${signedIn() && TL() ? TL().codeBox(K) : ""}<section class="card o01tm-tw"><div class="o01tm-tb">
        <div class="o01tm-tr o01tm-th"><span>Member</span><span>Role</span><span>Needs</span><span>Accounts</span><span>Sends this week ${SMP}</span><span class="r">Replies</span><span>Interviews</span><span>Last active</span></div>
        ${ms.map(row).join("")}${firstColleague(K, ms)}${signedIn() ? "" : DOC.invites.map((v, j) => `<div class="o01tm-tr o01tm-pr"><span class="tile sm t-soft">${K.ic("mail")}</span><span class="t"><b>${K.esc(v.mail)}</b><small>Invited as ${K.esc(W.roleOf(v.role))} · Not sent: dry run</small></span><span class="sp"></span><button class="btn xs" data-s-drop="${j}">Remove</button><button class="btn xs pri" data-s-add="${j}">${K.ic("user-plus")}Add to the team</button></div>`).join("")}</div>
        <footer class="o01tm-tf"><span class="muted">${K.ic("info")}A member's accounts send only inside the rules of contact of the team.</span><span class="sp"></span><a class="lnk" data-s-tab="rules">See the rules${K.ic("arrow-right")}</a></footer></section>`;
  }
  function accBlock(K, m) {
    return (
      `<small class="o01tm-smpl">${SMP}Account states and sends a day</small>` +
      m.acc
        .map((a, j) => {
          const lims = LIMS.filter(l => l[1] === ACC[j][0]);
          return `<div class="o01tm-ar ${dot(a[0])}"><span class="tile sm ${a[0] === "bad" ? "t-bad" : "t-soft"}">${K.ic(ACC[j][1])}</span><div class="t"><b>${ACC[j][0]}</b><small>${K.esc(a[1])}</small>
        ${
          a[0] === "none"
            ? ""
            : lims
                .map(l => {
                  const v = m.today[l[0]],
                    mx = R.lim[l[0]],
                    full = v >= mx;
                  return `<div class="o01tm-use ${full ? "o01tm-full2" : ""}"><span>${l[3]} today</span><i><u style="width:${Math.min(100, Math.round((v / mx) * 100))}%"></u></i><em class="num">${v} of ${mx}</em></div>`;
                })
                .join("")
        }</div>
        ${a[0] === "ok" ? `<span class="pill t-good"><i class="live"></i>On</span>` : a[0] === "none" ? `<span class="pill t-mute">No seat</span>` : `<button class="btn xs ${a[0] === "bad" ? "pri" : ""}" data-s-remind="${K.esc(m.b.n)}">${a[0] === "bad" ? "Ask to sign in" : "Send a reminder"}</button>`}</div>`;
        })
        .join("")
    );
  }
  function needRows(K, m) {
    return m.needs
      .map(n => {
        const lead = n.own[0] && n.own[0].n === m.b.n;
        return `<div class="li o01tm-nr" data-go="o01-need">${window.O01LOGO(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)} · ${K.esc(n.clientTeam)}</small></span>${m.b.partner ? K.bfaces(n.own, 20) : `<span class="pill t-${lead ? "ink" : "mute"}">${lead ? "Lead" : "With"}</span>`}<span class="o01tm-fn num" data-tip="${K.esc(W.stage(0))}, ${K.esc(W.stage(2).toLowerCase())}, ${K.esc(W.stage(3).toLowerCase())}">${n.found}<i></i>${n.contacted}<i></i>${n.replied}</span></div>`;
      })
      .join("");
  }
  /* A team lead's actions on a member of the server, done by O01TLIST (a popup that names the person, then the team action) */
  function serverActs(K, m) {
    const d = serverTeam();
    if (!d || d.viewer.role !== "partner" || !d.viewer.canEdit) return "";
    const leads = d.members.filter(x => x.role === "partner" && x.access !== "ended").length;
    const last = m.d.role === "lead" && leads <= 1;
    const out =
      m.d.access === "active"
        ? m.d.me
          ? ""
          : `<button class="btn" data-ta-remove="${K.esc(m.d.id)}">${K.ic("user-x")}Remove</button>`
        : `<button class="btn" data-ta-withdraw="${K.esc(m.d.id)}">${K.ic("mail-x")}Withdraw</button>`;
    const role =
      m.d.access === "ended"
        ? ""
        : `<button class="btn" data-ta-role="${K.esc(m.d.id)}" ${last ? "disabled" : ""} data-tip="${last ? "The only team lead of this team: make someone else team lead first." : "Change the role"}">${K.ic("user-cog")}Change role</button>`;
    return (
      role +
      out +
      (last
        ? `<small class="o01tm-last muted">The only ${K.esc(W.role("lead").toLowerCase())} of this team</small>`
        : "")
    );
  }
  function memberPanel(K, m, ms) {
    const wkTot = m.sends,
      fri = m.week[TODAY];
    return `<aside class="o01pn o01tm-pn"><header>${K.bav(m.b, 42)}<div class="tt"><b>${K.esc(m.b.n)}${m.b.me ? " (you)" : ""}</b><small>${K.esc(m.role)} · ${m.d && m.d.server ? K.esc(m.last) : "active" + K.esc(m.last.toLowerCase())}</small></div>
        <button class="btn icon sm" data-s-nav="-1" data-tip="Previous  K">${K.ic("chevron-up")}</button><button class="btn icon sm" data-s-nav="1" data-tip="Next  J">${K.ic("chevron-down")}</button><button class="btn icon sm" data-s-full data-tip="Expand to the full page">${K.ic("maximize-2")}</button><button class="btn icon sm" data-s-close data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01pb">${M.manage ? manageBlock(K, m) : ""}
        <div class="o01lab">${m.b.partner ? "Needs of the team" : "Needs"}<span class="cntb">${m.needs.length}</span></div><div class="o01pl">${needRows(K, m)}</div>
        ${m.b.ind && m.b.ind.length ? `<div class="o01tm-chips">${m.b.ind.map(x => `<span class="chip sm">${K.ic("factory")}${K.esc(x)}</span>`).join("")}</div>` : ""}
        <div class="o01lab">This week</div>
        <div class="o01tm-wb"><div class="o01tm-wn">${[
          ["Sends", wkTot],
          ["Replies", m.b.rep || 0],
          ["Interviews", m.b.partner || !m.b.target ? "-" : `${m.b.int || 0}/${m.b.target}`],
          ["To review", m.b.rev || 0]
        ]
          .map(([l, v]) => `<span><b class="num">${v}</b><small>${l}</small></span>`)
          .join("")}</div>
          <div class="o01tm-wc">${bars(K, m.week, "o01tm-big")}<div class="o01tm-wl">${DAYS.map((d, i) => `<span class="${i === TODAY ? "o01tm-td" : ""}">${i === TODAY ? "Today" : d}<b class="num">${m.week[i]}</b></span>`).join("")}</div></div>
          ${fri >= 40 ? `<p class="o01tm-hint">${K.ic("gauge")}Busiest day of the team today: ${fri} sends</p>` : ""}</div>
        <div class="o01lab">Accounts<span class="cntb">${seats(m)}</span></div><div class="o01pl o01tm-al">${accBlock(K, m)}</div></div>
      <footer>${m.d && m.d.server ? serverActs(K, m) : `<button class="btn ${M.manage ? "on" : ""}" data-s-manage>${K.ic("user-cog")}Change the role</button>`}<span class="sp"></span><button class="btn pri" data-s-full>${K.ic("maximize-2")}Open the full page</button></footer></aside>`;
  }
  /* Edit a member: name, role, team (move or create), interview target, active. Each change is saved in "x.team" at once. */
  function manageBlock(K, m) {
    const d = m.d;
    return `<div class="o01tm-mg"><div class="o01lab">Name</div>${m.b.me ? `<label class="o01in" data-tip="Your name comes from your sign-in">${K.ic("lock")}<input value="${K.esc(m.b.n)}" readonly></label>` : `<label class="o01in">${K.ic("pencil")}<input data-s-mname value="${K.esc(d.n)}" placeholder="Name of the member"></label>`}
      <div class="o01lab">Role</div><div class="o01seg o01tm-sc">${ROLES.map((r, j) => `<button class="${W.roleKey(d.role) === r ? "on" : ""}" data-s-mrole="${j}">${K.esc(W.role(r))}</button>`).join("")}</div>
      <div class="o01lab">Team</div><div class="o01seg o01tm-sc">${DOC.teams.map((t, j) => `<button class="${d.team === t ? "on" : ""}" data-s-mteam="${j}">${K.esc(t)}</button>`).join("")}</div>
      <div class="o01tm-tn2"><label class="o01in">${K.ic("plus")}<input data-s-tname placeholder="A new team" value="${K.esc(M.newTeam)}"></label><button class="btn sm" data-s-tnew>Create and move</button></div>
      ${W.roleKey(d.role) === "lead" ? "" : `<div class="o01lab">Interviews a week, target</div><span class="o01tm-step"><button data-s-mtgt="-1" data-tip="1 less">${K.ic("minus")}</button><b class="num" data-s-mtgtv>${d.target}</b><button data-s-mtgt="1" data-tip="1 more">${K.ic("plus")}</button></span>`}
      <div class="o01tm-mgf"><button class="btn sm ${d.active === false ? "pri" : ""}" data-s-mact>${K.ic(d.active === false ? "user-check" : "user-x")}${d.active === false ? "Activate again" : "Deactivate"}</button><span class="muted">Saved for the team at each change</span></div></div>`;
  }
  function memberFull(K, m, ms) {
    const rules = [
      [
        "gauge",
        "Daily limits",
        `${R.lim.inv} invitations, ${R.lim.msg} messages, ${R.lim.inm} paid messages, ${R.lim.mail} emails`
      ],
      ["hourglass", "Second contact", `after ${waitOf()} days without a reply`],
      ["building-2", "People at a client", `ruled out, ${clientList(K).length} clients`],
      ["users-round", "Already contacted by a colleague", WHO[R.who][0]]
    ];
    return `<div class="o01tm-full"><header class="o01tm-fh"><button class="btn sm" data-s-unfull>${K.ic("arrow-left")}Back to the members</button>${K.bav(m.b, 48)}<div class="tt"><h1>${K.esc(m.b.n)}${m.b.me ? " (you)" : ""}</h1><small>${K.esc(m.role)} · ${K.esc(teamHead(K, ms).name)} team${m.b.ind && m.b.ind.length ? " · " + m.b.ind.map(K.esc).join(", ") : ""}</small></div><span class="sp"></span>${rolePill(m)}<button class="btn icon sm" data-s-close data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01tm-fg">
        <section class="card o01tm-fc"><div class="mh"><h3>Sends this week</h3><span class="cntb">${m.sends}</span><span class="sp"></span><span class="muted">Monday to today</span></div>
          <div class="o01tm-wc o01tm-xl">${bars(K, m.week, "o01tm-xl")}<div class="o01tm-wl">${DAYS.map((d, i) => `<span class="${i === TODAY ? "o01tm-td" : ""}">${i === TODAY ? "Today" : d}<b class="num">${m.week[i]}</b></span>`).join("")}</div></div>
          <div class="o01tm-wn o01tm-row">${[
            ["Replies", m.b.rep || 0, "reply"],
            ["Interviews", m.b.partner ? "No target" : `${m.b.int || 0} of 5`, "video"],
            ["To review", m.b.rev || 0, "sparkles"],
            ["Needs", m.needs.length, "briefcase"]
          ]
            .map(
              ([l, v, i]) =>
                `<span><span class="tile sm t-soft">${K.ic(i)}</span><b class="num">${v}</b><small>${l}</small></span>`
            )
            .join("")}</div></section>
        <section class="card o01tm-fc"><div class="mh"><h3>Accounts</h3><span class="cntb">${seats(m)}</span></div><div class="o01tm-al o01tm-flat">${accBlock(K, m)}</div></section>
        <section class="card o01tm-fc"><div class="mh"><h3>${m.b.partner ? "Needs of the team" : "Needs"}</h3><span class="cntb">${m.needs.length}</span></div><div class="o01tm-nl">${needRows(K, m)}</div></section>
        <section class="card o01tm-fc"><div class="mh"><h3>Rules of contact</h3><span class="pill t-mute">Team default</span><span class="sp"></span><a class="lnk" data-s-tab="rules">Change${K.ic("arrow-right")}</a></div>
          <div class="o01tm-rs">${rules.map(([i, t, v]) => `<div><span class="tile sm t-soft">${K.ic(i)}</span><span class="t"><b>${t}</b><small>${K.esc(v)}</small></span></div>`).join("")}</div></section>
      </div></div>`;
  }

  /* ---------- the rules of contact ---------- */
  const WHO = [
    ["Only the member who wrote first", "Nobody else writes to the person.", "lock"],
    [
      "Another member, after asking the first",
      `${window.APPBRAND.name} asks the first member; a yes opens the contact.`,
      "message-circle-question"
    ],
    ["Anyone, after a quiet time", "Free for all once the first contact is old enough.", "hourglass"]
  ];
  const WAITS = [3, 5, 7, 10, 14];
  const SENT = [
    [1, 2],
    [5, -2]
  ]; /* SAMPLE: person index, day of December the first message left (-2 = 28 November) */
  const MONTHS = [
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
  const dayName = d => {
    const t = new Date(Date.UTC(new Date().getUTCFullYear(), 11, d));
    return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`;
  }; /* d: a day of December, 0 or less in November, over 31 in January */
  const plus = (d, n) => dayName(d + n);
  const cardHead = (K, id, ic, t, val) =>
    `<header class="o01tm-rh"><span class="tile t-soft">${K.ic(ic)}</span><div class="tt"><b>${t}</b>${val}</div>${M.edit === id ? "" : `<button class="btn sm" data-s-edit="${id}">${K.ic("pencil")}Change</button>`}</header>`;
  const editFoot = (K, id, note) =>
    `<footer class="o01tm-ef"><span class="muted">${K.ic("users-round")}${note}</span><span class="sp"></span><button class="btn sm" data-s-cancel>Cancel</button><button class="btn sm pri" data-s-save="${id}">Save for the team${K.kbd("Enter")}</button></footer>`;
  const stops = (K, lines, tone = "warn") =>
    `<div class="o01tm-stop o01tm-${tone}"><div class="o01tm-sh">${K.ic("shield-alert")}<b>What it will stop</b></div>${lines}</div>`;

  /* SAMPLE: sends that reached a limit today and wait for the next working day: member index, how many. */
  const QUEUE = { inv: [5, 3] };
  function limitsCard(K, ms) {
    const ed = M.edit === "lim",
      L = ed ? M.draft : R.lim;
    const seat = acc => ms.filter(m => m.acc[ACC.findIndex(a => a[0] === acc)][0] !== "none");
    const cut = k => ms.reduce((a, m) => a + Math.max(0, m.today[k] - L[k]), 0);
    const freed = k => (QUEUE[k] && L[k] > R.lim[k] ? Math.min(QUEUE[k][1], L[k] - R.lim[k]) : 0);
    const rows = LIMS.map(([k, acc, ic, l]) => {
      const mx = L[k],
        who = seat(acc),
        top = Math.max(...who.map(m => m.today[k]), 1),
        at = who.filter(m => m.today[k] >= mx);
      return `<div class="o01tm-lr"><span class="o01tm-li">${K.ic(ic)}</span><span class="t"><b>${l}</b><small>${acc}</small></span>
        <span class="o01tm-cols" data-tip="Sends of each member today against the limit">${who.map(m => `<span class="o01tm-col ${m.today[k] >= mx ? "o01tm-over" : ""}" data-tip="${K.esc(m.b.n)}: ${m.today[k]} of ${mx} today"><i style="--h:${Math.max(4, Math.min(100, Math.round((m.today[k] / mx) * 100)))}%"></i><small>${K.esc(m.b.i)}</small></span>`).join("")}</span>
        <span class="o01tm-busy"><b class="num">${top}</b><small>most today</small></span>
        ${ed ? `<span class="o01tm-step"><button data-s-lim="${k}" data-d="-5" data-tip="5 less">${K.ic("minus")}</button><b class="num" data-s-limv="${k}">${mx}</b><button data-s-lim="${k}" data-d="5" data-tip="5 more">${K.ic("plus")}</button></span>` : `<span class="o01tm-lv"><b class="num">${mx}</b><small>a day</small></span>`}</div>`;
    }).join("");
    const lines = LIMS.map(([k, , , l]) => {
      const c = cut(k),
        f = freed(k);
      return [
        c
          ? `<p>${K.ic("pause")}<span><b class="num">${c}</b> ${l.toLowerCase()} of today would have been stopped</span></p>`
          : "",
        f
          ? `<p>${K.ic("play")}<span><b class="num">${f}</b> ${l.toLowerCase()} waiting for Monday leave today</span></p>`
          : ""
      ].join("");
    }).join("");
    const changed = LIMS.some(([k]) => L[k] !== R.lim[k]),
      q = QUEUE.inv,
      qm = ms[q[0]]; /* a team of fewer members: no queued line */
    return `<section class="card o01tm-rc ${ed ? "o01tm-ed" : ""}" data-rule="lim">${cardHead(K, "lim", "gauge", "Daily limits per account", `<small>An account stops at its limit; the rest leaves the next working day.</small>`)}
      <div class="o01tm-lrs">${rows}</div>
      ${
        ed
          ? stops(
              K,
              !changed
                ? `<p>${K.ic("circle-check")}<span>No change yet: use minus or plus on a limit</span></p>`
                : lines || `<p>${K.ic("circle-check")}<span>Nothing of today changes at these limits</span></p>`,
              lines.includes("pause") ? "warn" : "good"
            ) + editFoot(K, "lim", "Every member, from the next send")
          : `<footer class="o01tm-rf">${qm ? `<span>${K.bav(qm.b, 20)}<b class="num">${q[1]}</b> invitations of ${K.esc(qm.b.n)} wait for Monday</span>` : ""}<span class="sp"></span><span class="muted">Team default · a member can go lower</span></footer>`
      }</section>`;
  }
  function waitCard(K) {
    const ed = M.edit === "wait",
      d = ed ? M.draft : waitOf(),
      people = SENT.filter(([i]) => K.P[i]).map(([i, s]) => ({ p: K.P[i], s }));
    const waits = [...new Set([...WAITS, waitOf()])].sort(
      (x, y) => x - y
    ); /* the first value of the settings can be picked again */
    const tl = `<div class="o01tm-tl"><span class="o01tm-tn">${K.ic("send")}<small>First message</small></span> <span class="o01tm-tt">${Array.from({ length: 14 }, (_, i) => `<i class="${i < d ? "on" : ""}"></i>`).join("")}<b class="num">${d} days</b></span><span class="o01tm-tn">${K.ic("repeat-2")}<small>Second message</small></span><span class="o01tm-tx">${K.ic("reply")}<small>A reply stops it</small></span></div>`;
    const lines = people
      .map(
        ({ p, s }) =>
          `<div class="o01tm-mv">${K.av(p, 26)}<span class="t"><b>${K.esc(p.short)}</b><small>First message ${dayName(s)}</small></span><span class="o01tm-dt"><s>${plus(s, waitOf())}</s>${K.ic("arrow-right")}<b>${plus(s, d)}</b></span></div>`
      )
      .join("");
    return `<section class="card o01tm-rc ${ed ? "o01tm-ed" : ""}" data-rule="wait">${cardHead(K, "wait", "hourglass", "Wait before a second contact", `<small>Same person, any channel, any member.</small>`)}
      ${tl}
      ${
        ed
          ? `<div class="o01tm-opt"><span>Wait</span><div class="o01seg">${waits.map(v => `<button class="${v === d ? "on" : ""}" data-s-wait="${v}">${v} days</button>`).join("")}</div></div>
        ${d === waitOf() ? stops(K, `<p>${K.ic("circle-check")}<span>No change yet: pick a new wait</span></p>`, "good") : stops(K, `<p>${K.ic(d > waitOf() ? "pause" : "fast-forward")}<span><b class="num">${people.length}</b> second messages planned ${d > waitOf() ? "move later" : "move earlier"} by ${Math.abs(d - waitOf())} days</span></p>${lines}`, d > waitOf() ? "warn" : "good")}
        ${editFoot(K, "wait", "Every member, every sequence")}`
          : `<div class="o01lab">Second messages planned<span class="cntb">${people.length}</span></div><div class="o01tm-mvs">${people.map(({ p, s }) => `<div class="o01tm-mv">${K.av(p, 26)}<span class="t"><b>${K.esc(p.short)}</b><small>First message ${dayName(s)}, no reply yet</small></span><span class="o01tm-dt"><b class="o01tm-nx">${plus(s, waitOf())}</b></span></div>`).join("")}</div><footer class="o01tm-rf">${people.length ? `<span>${K.ic("calendar-clock")}Next leaves<b>${plus(people[people.length - 1].s, waitOf())}</b></span>` : ""}<span class="sp"></span><span class="muted">Team default · a member can wait longer</span></footer>`
      }</section>`;
  }
  function clientCard(K) {
    const ed = M.edit === "cli",
      list = ed ? M.draft : clientList(K),
      hit = atClient(K, list),
      out = hit.filter(x => !isBack(K, x.i)),
      back = hit.filter(x => isBack(K, x.i)),
      base = atClient(K, clientList(K)).length;
    const lg = (n, j) => {
      const h = hit.find(x => x.c === n);
      return `<span class="o01tm-cl ${h ? "o01tm-hit" : ""}" style="--i:${j}" data-tip="${K.esc(n)}${h ? ": a person of the open needs works here" : ""}">${logoOf(K, n, "sm")}<span>${K.esc(n)}</span>${ed ? `<button data-s-cdel="${K.esc(n)}" data-tip="Remove">${K.ic("x")}</button>` : ""}</span>`;
    };
    const show = ed ? list : list.filter((n, j) => j < 3 || hit.some(x => x.c === n));
    const pr = ({ p, i, c }) =>
      `<div class="o01tm-or ${M.ro === i ? "on" : ""} ${isBack(K, i) ? "o01tm-bk2" : ""}" data-s-ro="${i}">${K.av(p, 30)}<span class="t"><b>${K.esc(p.short)}</b><small>${K.esc(((p.positions || [])[0] || {}).title || p.current)} at ${K.esc(c)}</small></span>${isBack(K, i) ? `<span class="pill t-good">${K.ic("undo-2")}Brought back</span>` : `<span class="pill t-bad">${K.ic("shield-x")}Ruled out</span><button class="btn xs" data-s-ro="${i}">Bring back</button>`}</div>`;
    return `<section class="card o01tm-rc ${ed ? "o01tm-ed" : ""} ${M.ro != null ? "o01tm-focus" : ""}" data-rule="cli">${cardHead(K, "cli", "building-2", "A person at a client is ruled out", `<small>${K.esc(window.APPBRAND.name)} reads the current employer before any search result shows.</small>`)}
      <div class="o01tm-cls">${show.map(lg).join("")}${!ed && list.length > show.length ? `<span class="o01tm-cl o01tm-more2" data-s-edit="cli"><span class="num">+${list.length - show.length}</span><span>more clients</span></span>` : ""}${ed ? `<label class="o01in o01tm-add">${K.ic("plus")}<input data-s-cadd placeholder="Add a client from the CRM"></label>` : ""}</div>
      ${
        ed
          ? stops(
              K,
              `<p>${K.ic(hit.length > base ? "shield-x" : hit.length < base ? "shield-check" : "circle-check")}<span><b class="num">${hit.length}</b> of the ${K.P.length} people of the open needs would be ruled out${hit.length !== base ? `, today ${base}` : ""}</span></p>`,
              hit.length > base ? "warn" : "good"
            ) + editFoot(K, "cli", "From CRM, for every member")
          : `<div class="o01lab">Ruled out now<span class="cntb">${out.length}</span>${back.length ? `<span class="o01tm-bk">${back.length} brought back</span>` : ""}</div><div class="o01tm-ors">${hit.map(pr).join("")}</div>`
      }</section>`;
  }
  function whoCard(K, ms) {
    const ed = M.edit === "who",
      w = ed ? M.draft : R.who,
      a = ms[2] || ms[1] || ms[0],
      b = ms[5] || ms[1] || ms[0],
      p = K.P[5] || K.P[K.P.length - 1];
    return `<section class="card o01tm-rc ${ed ? "o01tm-ed" : ""}" data-rule="who">${cardHead(K, "who", "users-round", "A person a colleague already contacted", `<small>Who may write to the person next.</small>`)}
      <div class="o01tm-pair">${K.bav(a.b, 30)}<span class="o01tm-ln">${K.ic("send")}</span>${K.av(p, 34)}<span class="o01tm-ln o01tm-q">${K.ic(WHO[w][2])}</span>${K.bav(b.b, 30)}<span class="t"><b>${K.esc(a.b.n)} wrote first</b><small>${K.esc(b.b.n)} would like to write next</small></span></div>
      <div class="o01tm-wh">${WHO.map(([t, s, ic], j) => `<button class="o01tm-wo ${j === w ? "on" : ""}" ${ed ? `data-s-who="${j}"` : `data-s-edit="who"`}><i class="o01tm-rd"></i><span class="t"><b>${t}</b><small>${K.esc(s)}</small></span>${j === 2 ? `<span class="o01seg sm">${[1, 2, 3].map(v => `<span class="${(ed && M.free != null ? M.free : R.free) === v ? "on" : ""}" ${ed ? `data-s-free="${v}"` : ""}>${v} mo</span>`).join("")}</span>` : ""}</button>`).join("")}</div>
      ${
        ed
          ? (
              w === R.who
                ? stops(K, `<p>${K.ic("circle-check")}<span>No change yet: pick another choice</span></p>`, "good")
                : stops(
                    K,
                    w === 0
                      ? `<p>${K.ic("lock")}<span>The open request of ${K.esc(b.b.n)} is refused, and future ones are not asked</span></p>`
                      : `<p>${K.ic("unlock")}<span>${K.esc(b.b.n)} may write from ${R.free === 1 ? "1 January" : R.free === 2 ? "1 February" : "1 March"}, without asking</span></p>`,
                    w === 0 ? "warn" : "good"
                  )
            ) + editFoot(K, "who", "Applies to every member")
          : `<footer class="o01tm-rf"><span>${K.ic("message-circle-question")}<b class="num">1</b> request waits for ${K.esc(a.b.n)}</span><span class="sp"></span><span class="muted">This week: 1 contact held</span></footer>`
      }</section>`;
  }
  function roPanel(K) {
    const hit = atClient(K, clientList(K)).find(x => x.i === M.ro);
    if (!hit) return "";
    const { p, i, c } = hit,
      pos = (p.positions || [])[0] || {},
      n = data(K).open,
      bk = isBack(K, i),
      why = R.why[pk(K, i)];
    return `<aside class="o01pn o01tm-pn o01tm-ro"><header>${K.av(p, 42)}<div class="tt"><b>${K.esc(p.short)}</b><small>${K.esc(p.current)}</small></div>${K.ring(p, 34)}<button class="btn icon sm" data-peek="${i}" data-tip="Expand to the full profile">${K.ic("maximize-2")}</button><button class="btn icon sm" data-s-close data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01pb">
        <div class="o01tm-why ${bk ? "o01tm-bk2" : ""}"><span class="tile ${bk ? "t-soft" : "t-bad"}">${K.ic(bk ? "undo-2" : "shield-x")}</span><div><b>${bk ? `Brought back for ${K.esc(M.scope ? "every need" : n.need)}` : "Ruled out: works at a client of the agency"}</b><small>${K.esc(pos.title || "")} at ${K.esc(c)}${pos.from ? `, since ${K.esc(String(pos.from))}` : ""}. Read from the profile today at ${window.O01CLOCK.todayAt(240)}.</small></div></div>
        <div class="o01lab">Where ${K.esc(window.APPBRAND.name)} found the person</div>
        <div class="o01pl"><div class="li">${window.O01LOGO(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)}${(data(K).searches || [])[0] ? " · " + K.esc(data(K).searches[0].name) : ""}</small></span><span class="pill t-mute">${bk ? "In the table" : "Hidden"}</span></div></div>
        <div class="o01lab">Client of the agency</div>
        <div class="o01pl"><div class="li">${logoOf(K, c, "sm")}<span class="t"><b>${K.esc(c)}</b><small>Client of team ${K.esc(teamHead(K, members(K)).name)}, in the CRM</small></span><span class="o01tm-rtag">${K.ic("lock")}Staff ruled out</span></div></div>
        ${
          bk
            ? `<div class="o01tm-done">${K.ic("circle-check")}<span>Shown again in the people of <b>${K.esc(M.scope ? "every need" : n.need)}</b>, marked "brought back by ${K.esc(teamHead(K, members(K)).partner.n)}". The rule stays for everyone else.</span></div>`
            : `<div class="o01lab">Bring the person back</div>
        <div class="o01seg o01tm-sc">${["This need only", "Every need"].map((l, j) => `<button class="${M.scope === j ? "on" : ""}" data-s-scope="${j}">${l}</button>`).join("")}</div>
        <label class="o01tm-rsn"><span>Reason, kept with the person</span><textarea data-s-reason rows="2" placeholder="Example: the client agreed to a move"></textarea></label>
        <p class="o01tm-note">${K.ic("info")}The rule stays for every other person at ${K.esc(c)}. Any message still checks the other rules.</p>`
        }</div>
      <footer>${bk ? `<button class="btn" data-s-undo="${i}">${K.ic("undo-2")}Rule out again</button><span class="sp"></span><button class="btn pri" data-go="o01-need">Open the need${K.ic("arrow-right")}</button>` : `<button class="btn" data-s-close>Keep ruled out</button><span class="sp"></span><button class="btn pri" data-s-back="${i}">${K.ic("undo-2")}Bring back${K.kbd("B")}</button>`}</footer></aside>`;
  }
  function rulesView(K, ms) {
    return `<div class="o01tm-rg ${M.ro != null ? "o01tm-one" : ""}">${limitsCard(K, ms)}${waitCard(K)}${clientCard(K)}${whoCard(K, ms)}</div>`;
  }

  /* ---------- invite ---------- */
  function inviteSheet(K, ms) {
    const X = data(K),
      ok = /\S+@\S+\.\S+/.test(M.mail);
    return `<div class="o01ov" data-s-shut><div class="o01sheet o01tm-inv"><header><span class="tile sm t-soft">${K.ic("user-plus")}</span><h2>Invite a member to ${K.esc(teamHead(K, ms).name)}</h2><span class="sp"></span><button class="btn icon sm" data-s-shut data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01tm-ib"><div class="o01tm-il">
        <div class="o01lab">Work email</div><label class="o01in">${K.ic("mail")}<input data-s-mail type="email" placeholder="person2@example.com" value="${K.esc(M.mail)}"></label>
        <div class="o01lab">Role</div><div class="o01tm-roles">${[
          [W.role("recruiter"), "Runs needs, searches and sequences", "briefcase"],
          [W.role("lead"), "Also changes the team and its rules", "crown"]
        ]
          .map(
            ([t, s, ic], j) =>
              `<button class="o01tm-rl ${M.role === j ? "on" : ""}" data-s-role="${j}"><span class="tile sm ${M.role === j ? "t-ink" : "t-soft"}">${K.ic(ic)}</span><span class="t"><b>${K.esc(t)}</b><small>${s}</small></span><i class="o01tm-rd"></i></button>`
          )
          .join("")}</div>
        <div class="o01lab">Needs to share<span class="cntb">${M.share.size}</span></div>
        <div class="o01pl o01tm-sh2">${X.openNeeds()
          .map(o => o.n)
          .map(
            n =>
              `<label class="li ${M.share.has(n.i) ? "on" : ""}"><input type="checkbox" data-s-share="${n.i}" ${M.share.has(n.i) ? "checked" : ""}>${window.O01LOGO(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)} · ${K.esc(n.clientTeam)}</small></span>${K.bfaces(n.own, 20)}</label>`
          )
          .join("")}</div></div>
        <div class="o01tm-ir"><div class="o01tm-card">
          <div class="o01tm-ch">${K.ic("sparkles")}<b>On the first sign-in</b></div>
          ${ACC.map(([l, ic], j) => `<div class="o01tm-st"><span class="o01tm-sn num">${j + 1}</span><span class="tile sm t-soft">${K.ic(ic)}</span><span class="t"><b>Connect ${l}</b><small>${j === 1 ? "Only with a seat for paid messages" : "Sends go from the member's own account"}</small></span></div>`).join("")}
          <div class="o01tm-ch">${K.ic("shield-check")}<b>Rules the member follows</b></div>
          <div class="o01tm-rs o01tm-sm">${[
            ["gauge", `${R.lim.inv} invitations, ${R.lim.msg} messages a day`],
            ["hourglass", `Second contact after ${waitOf()} days`],
            ["building-2", `${clientList(K).length} clients ruled out`],
            ["users-round", WHO[R.who][0]]
          ]
            .map(
              ([i, t]) =>
                `<div><span class="tile sm t-soft">${K.ic(i)}</span><span class="t"><b>${K.esc(t)}</b></span></div>`
            )
            .join("")}</div></div></div></div>
      <footer><span class="muted">${K.ic("info")}Dry run: ${K.esc(window.APPBRAND.name)} sends nothing for real.</span><span class="sp"></span><span class="o01tm-need" data-s-mailhint ${ok ? "hidden" : ""}>Type the work email to send</span><button class="btn" data-s-shut>Cancel</button><button class="btn pri" data-s-send ${ok ? "" : "disabled"}>${K.ic("send")}Send the invitation</button></footer></div></div>`;
  }

  /* a need title wider than its cell loses whole words from its end and ends in "…"; the full title stays in data-tm-full and in the tip.
     Measured on the drawn cell (scrollWidth against clientWidth), never by a letter count; nothing is stored. */
  function fitNeeds(root) {
    root.querySelectorAll(".o01tm-nn [data-tm-full]").forEach(b => {
      const full = b.getAttribute("data-tm-full");
      b.textContent = full;
      if (b.scrollWidth <= b.clientWidth) return;
      const w = full.split(" ");
      for (let k = w.length - 1; k > 0; k--) {
        b.textContent =
          w
            .slice(0, k)
            .join(" ")
            .replace(/[\s,·&-]+$/, "") + "…";
        if (b.scrollWidth <= b.clientWidth) return;
      }
    });
  }
  /* ---------- the screen ---------- */
  const mem = () => DOC.members[M.sel] || {};
  const again = K => {
    const r = document.querySelector("#view .scr");
    M.top = r ? r.scrollTop : 0;
    M.keep = true;
    K.redraw();
  };
  function init(K, st) {
    M.last = st;
    Object.assign(M, {
      tab: /^(rules|rule-edit|ruled-out)$/.test(st) ? "rules" : "members",
      sel: st === "member" ? 2 : null,
      full: false,
      invite: st === "invite",
      edit: null,
      draft: null,
      ro: null,
      scope: 0,
      mail: "",
      role: 0,
      share: new Set([0]),
      top: 0,
      keep: false,
      manage: false,
      newTeam: ""
    });
    if (st === "rule-edit") {
      M.edit = "wait";
      M.draft = 14;
    }
    if (st === "ruled-out") {
      const h = atClient(K, clientList(K));
      M.ro = h.length ? h[h.length - 1].i : null;
    }
  }
  /* Enter saves the rule being changed. The kit gives a screen no Enter key, so one document listener does it, only on this screen. */
  if (!window.O01TMENTER) {
    window.O01TMENTER = true;
    document.addEventListener(
      "keydown",
      e => {
        if (
          e.key !== "Enter" ||
          !M.edit ||
          /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
          !document.querySelector("#view .scr.v-o01-team")
        )
          return;
        const b = document.querySelector("#view [data-s-save]");
        if (b) {
          e.preventDefault();
          e.stopImmediatePropagation();
          b.click();
        }
      },
      true
    );
  }
  reg("o01-team", {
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
    crumbs: K => `<b>Team</b>${signedIn() ? "" : `<span class="cnote">${K.esc(K.T.name)}</span>`}`,
    acts: K =>
      signedIn() && !(serverTeam() && serverTeam().viewer.role === "partner" && serverTeam().viewer.canEdit)
        ? ""
        : `<button class="btn" data-setstate="rules">${K.ic("shield-check")}<span class="lbl">Rules of contact</span></button><button class="btn pri" data-setstate="invite">${K.ic("user-plus")}<span class="lbl">Invite a member</span>${K.kbd("I")}</button>`,
    html(K, st) {
      KK = K;
      if (st !== M.last) init(K, st);
      const ms = members(K),
        sel = M.sel != null ? ms[M.sel] : null;
      let body;
      /* on a phone the panel beside the list is a sheet over the list (the app's popup layer) */
      const ph = PH(),
        side = h => (ph && h ? `<div class="o01ov o01tm-pov" data-s-close>${h}</div>` : h);
      if (M.tab === "members")
        body =
          sel && M.full
            ? memberFull(K, sel, ms)
            : `<div class="o01split ${sel ? "open" : ""}"><div class="o01lw">${table(K, ms)}</div>${sel ? side(memberPanel(K, sel, ms)) : ""}</div>`;
      else
        body = `<div class="o01split ${M.ro != null ? "open" : ""}"><div class="o01lw">${rulesView(K, ms)}</div>${M.ro != null ? side(roPanel(K)) : ""}</div>`;
      return `<div class="o01 o01tm-root ${sel ? "o01tm-sel" : ""} ${M.full ? "o01tm-fullp" : ""} t-${M.tab}">${M.full && sel ? "" : head(K, ms, !ph && (!!sel || M.ro != null))}${body}</div>${M.invite ? inviteSheet(K, ms) : ""}`;
    },
    mount(root, K) {
      if (M.keep) root.scrollTop = M.top;
      M.keep = false;
      fitNeeds(root);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitNeeds(root));
      if (!window.O01TMFIT) {
        window.O01TMFIT = true;
        window.addEventListener("resize", () => {
          const r = document.querySelector("#view .scr.v-o01-team");
          if (r) fitNeeds(r);
        });
        if (window.matchMedia)
          matchMedia("(max-width:760px)").addEventListener("change", () => {
            if (document.querySelector("#view .scr.v-o01-team")) KK.redraw();
          });
      }
      if (M.edit || M.ro != null) {
        const c = root.querySelector(M.ro != null ? '[data-rule="cli"]' : `[data-rule="${M.edit}"]`);
        if (c && c.getBoundingClientRect().bottom > root.getBoundingClientRect().bottom && !M.top)
          root.scrollTop += c.getBoundingClientRect().top - root.getBoundingClientRect().top - 12;
      }
      root.addEventListener("click", e => {
        if (e.target.closest("[data-go],[data-peek],[data-act]")) return;
        const ov = e.target.closest(".o01sheet");
        const t = e.target.closest(
          "[data-s-tab],[data-s-mem],[data-s-close],[data-s-full],[data-s-unfull],[data-s-nav],[data-s-edit],[data-s-cancel],[data-s-save],[data-s-lim],[data-s-wait],[data-s-who],[data-s-cdel],[data-s-ro],[data-s-back],[data-s-undo],[data-s-scope],[data-s-shut],[data-s-role],[data-s-send],[data-s-add],[data-s-drop],[data-s-manage],[data-s-mrole],[data-s-mteam],[data-s-mtgt],[data-s-mact],[data-s-tnew],[data-s-remind],[data-s-free]"
        );
        if (!t) return;
        if (t.hasAttribute("data-s-shut") && ov && t.classList.contains("o01ov")) return;
        if (t.hasAttribute("data-s-close") && t.classList.contains("o01ov") && e.target !== t) return;
        const d = t.dataset;
        if (d.sTab) {
          M.tab = d.sTab;
          M.sel = null;
          M.full = false;
          M.ro = null;
          M.edit = null;
        } else if (d.sMem != null) {
          M.sel = M.sel === +d.sMem ? null : +d.sMem;
          M.manage = false;
        } else if (t.hasAttribute("data-s-close")) {
          if (M.full) M.full = false;
          else {
            M.sel = null;
            M.ro = null;
          }
        } else if (t.hasAttribute("data-s-full")) M.full = true;
        else if (t.hasAttribute("data-s-unfull")) M.full = false;
        else if (d.sNav) {
          const n = members(K).length;
          M.sel = Math.max(0, Math.min(n - 1, M.sel + +d.sNav));
          M.manage = false;
        } else if (d.sEdit) {
          M.edit = d.sEdit;
          M.ro = null;
          M.draft =
            d.sEdit === "lim"
              ? { ...R.lim }
              : d.sEdit === "wait"
                ? waitOf()
                : d.sEdit === "who"
                  ? R.who
                  : [...clientList(K)];
        } else if (t.hasAttribute("data-s-cancel")) {
          M.edit = null;
          M.draft = null;
          M.free = null;
        } else if (d.sSave) {
          const k = d.sSave;
          if (k === "lim") R.lim = M.draft;
          else if (k === "wait") R.wait = M.draft;
          else if (k === "who") {
            R.who = M.draft;
            if (M.free != null) R.free = M.free;
            M.free = null;
          } else {
            R.clients = M.draft;
            R.cliEdited = true;
          }
          keep();
          M.edit = null;
          M.draft = null;
          K.toast("Saved for the team. Applies from the next send.");
        } else if (d.sLim) {
          M.draft[d.sLim] = Math.max(5, Math.min(100, M.draft[d.sLim] + +d.d));
        } else if (d.sWait) M.draft = +d.sWait;
        else if (d.sFree != null) {
          M.free = +d.sFree;
          M.draft = 2;
        } else if (d.sWho != null) M.draft = +d.sWho;
        else if (d.sCdel) {
          M.draft = M.draft.filter(n => n !== d.sCdel);
        } else if (d.sRo != null) {
          e.stopPropagation();
          M.ro = M.ro === +d.sRo && !t.matches("button") ? null : +d.sRo;
          M.scope = 0;
        } else if (d.sBack != null) {
          const id = pk(K, +d.sBack),
            rs = root.querySelector("[data-s-reason]"),
            n = data(K).open;
          if (!R.back.includes(id)) R.back.push(id);
          R.why[id] = { scope: M.scope ? "every need" : n.need, reason: rs ? rs.value.trim() : "" };
          keep();
          K.toast(`Brought back for ${M.scope ? "every need" : n.need}`);
        } else if (d.sUndo != null) {
          const id = pk(K, +d.sUndo);
          R.back = R.back.filter(x => x !== id);
          delete R.why[id];
          keep();
          K.toast("Ruled out again. Saved for the team.");
        } else if (d.sScope != null) M.scope = +d.sScope;
        else if (t.hasAttribute("data-s-shut")) M.invite = false;
        else if (d.sRole != null) M.role = +d.sRole;
        else if (t.hasAttribute("data-s-send") && signedIn() && TL()) {
          M.invite = false;
          const mail = M.mail.trim(),
            role = M.role ? "lead" : "recruiter";
          DOC.invites.push({
            mail,
            role,
            needs: [...M.share],
            at: new Date().toISOString().slice(0, 16),
            state: "dry run"
          });
          keep();
          const name =
            mail
              .split("@")[0]
              .split(/[._-]+/)
              .filter(Boolean)
              .map(w => w[0].toUpperCase() + w.slice(1))
              .join(" ") || mail;
          TL()
            .invite({ name, email: mail, role: role === "lead" ? "partner" : "member" })
            .then(err => {
              const sent = err ? null : TL().mailToast();
              if (err || sent) K.toast(err || sent);
            });
          K.toast(
            "Not sent: dry run. " + window.APPBRAND.name + " sends no e-mail: give " + mail + " the code shown once"
          );
          M.mail = "";
        } else if (t.hasAttribute("data-s-send")) {
          M.invite = false;
          DOC.invites.push({
            mail: M.mail,
            role: M.role ? "lead" : "recruiter",
            needs: [...M.share],
            at: new Date().toISOString().slice(0, 16),
            state: "dry run"
          });
          keep();
          K.toast("Not sent: dry run. The invitation would go to " + M.mail);
          M.mail = "";
        } else if (d.sAdd != null) {
          const v = DOC.invites[+d.sAdd];
          if (v) {
            DOC.seq = (DOC.seq || 0) + 1;
            const k = DOC.members.length;
            DOC.members.push({
              id: "n" + Date.now().toString(36),
              n: "New member " + DOC.seq,
              i: "N" + DOC.seq,
              role: v.role,
              team: K.T.name,
              active: true,
              target: W.roleKey(v.role) === "lead" ? 0 : 5,
              ind: [],
              kit: null
            });
            DOC.invites.splice(+d.sAdd, 1);
            keep();
            M.sel = k;
            K.toast("Added to the team. Saved.");
          }
        } else if (d.sDrop != null) {
          DOC.invites.splice(+d.sDrop, 1);
          keep();
        } else if (t.hasAttribute("data-s-manage")) M.manage = !M.manage;
        else if (d.sMrole != null) {
          mem().role = ROLES[+d.sMrole];
          if (W.roleKey(mem().role) === "lead") mem().target = 0;
          else if (!mem().target) mem().target = 5;
          keep();
          K.toast("Role saved: " + W.roleOf(mem().role));
        } else if (d.sMteam != null) {
          mem().team = DOC.teams[+d.sMteam];
          keep();
          K.toast("Moved to team " + mem().team + ". Saved.");
        } else if (d.sMtgt) {
          mem().target = Math.max(0, Math.min(20, (mem().target || 0) + +d.sMtgt));
          keep();
        } else if (t.hasAttribute("data-s-mact")) {
          mem().active = mem().active === false;
          keep();
          K.toast(mem().active ? "Active again. Saved." : "Deactivated. Saved: the member sends nothing.");
        } else if (t.hasAttribute("data-s-tnew")) {
          const v = (M.newTeam || "").trim();
          if (v && !DOC.teams.includes(v)) {
            DOC.teams.push(v);
            mem().team = v;
            keep();
            K.toast("Team " + v + " created; member moved. Saved.");
          }
          M.newTeam = "";
        } else if (d.sRemind != null) {
          K.toast("Not sent: dry run. The reminder would go to " + d.sRemind);
          return;
        }
        again(K);
      });
      root.addEventListener("mousedown", e => {
        if (e.target.classList && e.target.classList.contains("o01ov") && M.invite) {
          M.invite = false;
          again(K);
        }
      });
      root.addEventListener("change", e => {
        const t = e.target;
        if (t.matches("[data-s-mname]") && t.value.trim()) {
          mem().n = t.value.trim();
          mem().i = mem()
            .n.split(/\s+/)
            .map(w => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase();
          keep();
          K.toast("Name saved");
          again(K);
          return;
        }
        if (t.matches("[data-s-share]")) {
          const i = +t.dataset.sShare;
          if (!M.share.delete(i)) M.share.add(i);
          again(K);
        }
      });
      root.addEventListener("input", e => {
        const t = e.target;
        if (t.matches("[data-s-tname]")) M.newTeam = t.value;
        if (t.matches("[data-s-mail]")) {
          M.mail = t.value;
          const b = root.querySelector("[data-s-send]");
          if (b) b.disabled = !/\S+@\S+\.\S+/.test(M.mail);
          const h = root.querySelector("[data-s-mailhint]");
          if (h) h.hidden = !b || !b.disabled;
        }
      });
      const mi = root.querySelector("[data-s-mail]");
      if (mi && M.invite && !M.mail && new URLSearchParams(location.search).get("still") !== "1") mi.focus();
      root.addEventListener("keydown", e => {
        const t = e.target;
        if (t.matches("[data-s-cadd]") && e.key === "Enter" && t.value.trim()) {
          e.preventDefault();
          M.draft = [...M.draft.filter(n => n.toLowerCase() !== t.value.trim().toLowerCase()), t.value.trim()];
          again(K);
          const f = document.querySelector("[data-s-cadd]");
          if (f) f.focus();
        }
      });
    },
    esc(K) {
      if (M.invite) {
        M.invite = false;
        again(K);
        return true;
      }
      if (M.edit) {
        M.edit = null;
        M.draft = null;
        again(K);
        return true;
      }
      if (M.full) {
        M.full = false;
        again(K);
        return true;
      }
      if (M.sel != null || M.ro != null) {
        M.sel = null;
        M.ro = null;
        again(K);
        return true;
      }
    },
    key(k, e, K) {
      if (k === "i") {
        M.invite = true;
        again(K);
        return true;
      }
      if (k === "b" && M.ro != null && !isBack(K, M.ro)) {
        const b = document.querySelector("[data-s-back]");
        if (b) {
          b.click();
          return true;
        }
      }
      if ((k === "j" || k === "k") && M.sel != null) {
        const b = document.querySelector(`[data-s-nav="${k === "j" ? 1 : -1}"]`);
        if (b) {
          b.click();
          return true;
        }
      }
    }
  });
})();

/* window.O01RTEAM.html(K, { page }) draws the people of the team read of CRM
   (data.js X.team) with the states of their network, e-mail and CRM accounts, for the Team screen and the Team tab of Connections.
   CRM not available: only the signed-in person, and the line that says why. Each person keeps their own accounts: the signed-in
   person's states come from the account routes (window.O01CONN); another member's from GET /api/v3/connections/team-accounts
   (two states per member, read once: no key and no log of another person); a member that route does not name reads "Not connected".
   CRM is the firm's link: one state for everyone. No figure without a real source is drawn. ---- */
(() => {
  const F = { nc: false };
  const conn = () => window.O01CONN || null;
  const liveOf = kind => {
    const c = conn();
    try {
      return !!(c && c.live(kind));
    } catch (e) {
      return false;
    }
  };
  /* the other members' own accounts: { <person id>: { network, email } }, asked once with the first drawing */
  const TA = { asked: false, people: {} };
  const theirs = id => TA.people[String(id)] || { network: false, email: false };
  function askTeamAccounts() {
    if (TA.asked || (window.AppStore && window.AppStore.off) || !window.AppStore) return;
    TA.asked = true;
    fetch("/api/v3/connections/team-accounts")
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (j && j.people && typeof j.people === "object") {
          TA.people = j.people;
          again();
        }
      })
      .catch(e => console.info("[app team] team accounts: " + ((e && e.message) || e)));
  }
  const rows = X => {
    const T = X.team || { st: "off", people: [] },
      M = window.O01ME || { name: "You", role: null, team: null };
    const list = T.st === "ok" ? T.people.slice() : [];
    if (!list.some(p => p.me))
      list.unshift({
        id: "me",
        name: M.name || "Not stated",
        roleL: M.role || "Not stated",
        teamName: M.team || null,
        me: true
      }); /* the signed-in person is the line the server flagged (me); no email is shown (lane team-no-email) */
    const bd = !!(X.crm && X.crm.available);
    return list
      .map(p => ({
        ...p,
        acc: {
          li: p.me ? liveOf("linkedin") : theirs(p.id).network,
          ol: p.me ? liveOf("outlook") : theirs(p.id).email,
          bd
        }
      }))
      .map(p => ({ ...p, nc: !p.acc.li || !p.acc.ol || !p.acc.bd }));
  };
  const st = (K, on, firm) =>
    on
      ? `<span class="pill t-good o01rt-st">${K.ic("circle-check")}${firm ? "Connected, firm link" : "Connected"}</span>`
      : `<span class="pill t-warn o01rt-st" data-rt-nc>${K.ic("circle-alert")}Not connected</span>`;
  const ini = n =>
    String(n || "")
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?";
  const row = (
    K,
    p,
    i
  ) => `<div class="o01rt-tr" data-rt-row="${K.esc(String(p.id))}" style="--i:${Math.min(i || 0, 12)}"><span class="o01rt-who"><span class="av" style="--s:30px">${K.esc(ini(p.name))}</span><span class="t"><b>${K.esc(p.name || "Not stated")}${p.me ? "<em>you</em>" : ""}</b></span></span>
    <span>${K.esc(p.roleL || "Not stated")}</span><span>${st(K, p.acc.li)}</span><span>${st(K, p.acc.ol)}</span><span>${st(K, p.acc.bd, true)}</span></div>`;
  function html(K, o = {}) {
    askTeamAccounts();
    if (!F.asked && conn() && conn().refresh && !(window.AppStore && window.AppStore.off)) {
      F.asked = true;
      setTimeout(() => conn().refresh(), 0);
    } /* the signed-in person's own accounts, read once */
    const X = window.O01X || window.O01(K),
      T = X.team || { st: "off" },
      all = rows(X),
      ncN = all.filter(p => p.nc).length;
    const shown = F.nc ? [...all.filter(p => p.nc), ...all.filter(p => !p.nc)] : all;
    const groups = [];
    if (F.nc) {
      const a = shown.filter(p => p.nc),
        c = shown.filter(p => !p.nc);
      if (a.length) groups.push(["Not connected", a]);
      if (c.length) groups.push(["Connected", c]);
    } /* the filter: those people first, out of their teams */ else if (T.st === "ok") {
      (T.teams || []).forEach(t => {
        const ps = shown.filter(p => p.teamId === t.id);
        if (ps.length) groups.push([`Team ${t.name}`, ps]);
      });
      const none = shown.filter(p => !groups.some(g => g[1].includes(p)));
      if (none.length) groups.push(["No team yet", none]);
    } else groups.push(["", shown]);
    /* team-copy r1: the banner says the true cause. "fail": CRM's link is in place but the team read did not answer (never "not connected");
       Try again reads again from the copy. A banner that goes (the list came) fades out once with the app's fade; rows that arrive rise in, staggered. */
    const fail = `<div class="o01rt-why" data-rt-fail>${K.ic("plug")}<span><b>The CRM did not answer, so the team list is not read.</b><small>Only you are shown. The link to the CRM is in place.</small></span><button class="btn sm" data-rt-retry>${K.ic("rotate-cw")}Try again</button></div>`;
    const why0 =
      T.st === "fail"
        ? fail
        : T.st === "off"
          ? `<div class="o01rt-why" data-rt-off>${K.ic("plug")}<span><b>The CRM is not connected, so the team list is not read.</b><small>Only you are shown. The members and the teams come from the CRM.</small></span><a class="lnk" data-go="o01-connections">Open the CRM card${K.ic("arrow-right")}</a></div>`
          : T.st === "wait"
            ? `<div class="o01rt-why" data-rt-wait>${K.ic("loader")}<span><b>Reading the team in the CRM</b></span></div>`
            : "";
    const why =
      why0 ||
      (F.gone ? F.gone.replace(/^<div class="o01rt-why"/, '<div class="o01rt-why o01rt-out" aria-hidden="true"') : "");
    if (why0) F.banner = why0;
    else if (F.banner && T.st === "ok") {
      F.gone = F.banner;
      F.banner = null;
      clearTimeout(F.goneT);
      F.goneT = setTimeout(() => {
        F.gone = null;
        again();
      }, 200);
    }
    const rise = T.st === "ok" && T.fresh;
    if (rise)
      setTimeout(() => {
        T.fresh = false;
      }, 0);
    const day =
      T.st === "ok" && T.copyAt && !isNaN(Date.parse(T.copyAt))
        ? ", as of " + new Date(T.copyAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
        : "";
    const head = `<div class="mh"><h3>${o.page ? "People of the firm" : "Accounts of the team"}</h3><span class="cntb">${all.length}</span>${T.st === "ok" ? `<span class="muted">${(T.teams || []).length} team${(T.teams || []).length === 1 ? "" : "s"}, from the CRM${day}</span>` : ""}<span class="sp"></span>
      <button class="btn sm ${F.nc ? "on" : ""}" data-rt-filter aria-pressed="${F.nc}">${K.ic("filter")}Not connected<span class="cnt">${ncN}</span></button></div>`;
    const th = `<div class="o01rt-tr o01rt-th"><span>Person</span><span>Role</span><span>${window.APPSERVICE.networkHead}</span><span>${window.APPSERVICE.emailHead}</span><span>CRM</span></div>`;
    const body = groups
      .map(
        ([g, ps]) =>
          `${g ? `<div class="o01rt-g">${K.esc(g)}<span class="cntb">${ps.length}</span></div>` : ""}${ps.map((p, i) => row(K, p, i)).join("")}`
      )
      .join("");
    return `${o.page ? `<header class="o01rt-hd"><h1>Team</h1><span class="muted">${K.esc(window.O01ME && window.O01ME.team ? "Your team: " + window.O01ME.team : "No team yet")}</span></header>` : ""}${why}<section class="card o01rt${rise ? " o01rt-in" : ""}" data-rt>${head}${th}<div class="o01rt-tb">${body}</div>
      <footer class="o01rt-ft muted">${K.ic("info")}Each person connects their own ${window.APPSERVICE.networkName} and ${window.APPSERVICE.emailName}. ${K.esc(window.APPBRAND.name)} holds no account of another person yet, so theirs read "Not connected". The CRM is linked once for the firm.</footer></section>`;
  }
  document.addEventListener("click", e => {
    const r = e.target.closest("[data-rt-retry]");
    if (!r) return;
    const X = window.O01X;
    if (X && X.teamRetry) {
      r.disabled = true;
      X.teamRetry();
    }
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-rt-filter]");
    if (!b) return;
    F.nc = !F.nc;
    const K = window.APP;
    if (K && K.redraw) K.redraw();
  });
  const again = () => {
    const K = window.APP;
    if (K && K.redraw && document.querySelector("[data-rt], [data-cn-state]")) K.redraw();
  }; /* the Connections page counts the team in its state line too: it redraws when the team arrives, whatever tab is open (found by drive-no-sample B, 6 Dec) */
  window.addEventListener("app:team", again);
  window.addEventListener("o01conn", again);
  window.O01RTEAM = { html, rows: () => rows(window.O01X), filter: () => F.nc };
})();

/* window.O01TLIST.html(K): the Team screen of a signed-in person: ONE list, "People of this team", read from the server's
   own record of members and memberships, GET /api/screens/team (usecases/team/read-team.mjs). Nothing else draws people
   on this screen when a person is signed in (no sample document, no second list).
   A line: the initial, the name ("you" on the signed-in person's own line), the e-mail, the role in the settings' role
   words (window.APPWORDS, ui/words.js) and the state in words: "Active", "Invited" with the day the code ends,
   "Invitation ended".
   A team lead also gets, on each line: "Withdraw" on an invitation, "Remove" on a member, "Change role" (a recruiter
   becomes a team lead and back; the last team lead of the team keeps the role, and the line says why), and above the
   list the invite control: a name, an e-mail and the role. The invitation's code is drawn once, with what to do with
   it, a quiet "Copy" control and how to get a new one; "Done" drops it from the page's memory.
   Withdraw, Remove and Change role ask first in a popup that names the person (an .o01ov layer: shell.js lifts it into
   the top layer, whose ::backdrop darkens and blurs the whole window, screen.css). A recruiter sees the same list, with
   no action. A team of one: the person's own line, then "Invite your first colleague." beside the invite control. */
(() => {
  const S = {
    asked: false,
    data: null,
    failed: false,
    busy: false,
    err: "",
    name: "",
    mail: "",
    role: "member",
    code: null,
    popup: null,
    copied: false,
    copyT: 0
  };
  const redraw = () => {
    const K = window.APP;
    if (K && K.redraw) K.redraw();
  };
  const words = () => window.APPWORDS;
  const roleWord = role => {
    const W = words();
    return W ? W.roleOf(role === "partner" ? "lead" : "recruiter") || "" : "";
  };
  /* a role word inside a sentence: its first letter in lower case */
  const inText = w => (w ? w.charAt(0).toLowerCase() + w.slice(1) : w);
  const dayOf = iso => {
    const t = Date.parse(iso || "");
    return isNaN(t) ? "" : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  async function read() {
    try {
      const r = await fetch("/api/screens/team", {
        credentials: "same-origin",
        headers: { accept: "application/json" }
      });
      const j = await r.json().catch(() => null);
      S.data = r.ok && j && j.data ? j.data : null;
      S.failed = !S.data;
    } catch (e) {
      S.data = null;
      S.failed = true;
    }
    redraw();
  }
  async function act(name, body) {
    const r = await fetch("/api/actions/" + name, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.ok !== true)
      throw new Error((j && j.error && j.error.message) || "The server answered " + r.status + ". Nothing changed.");
    return j;
  }
  /* The words of an invitation's code, by its e-mail (once.mail of add-member): none (e-mail is off: the team lead hands
     the code over), "sent", or "failed" (the invitation exists; the e-mail did not go). The code is shown once in each case. */
  function codeWords(K) {
    const c = S.code,
      app = K.esc(window.APPBRAND.name),
      who = K.esc(c.name),
      mail = K.esc(c.mail);
    if (c.sent === "sent")
      return `<b data-ta-mailed="sent">The code was sent by e-mail to ${who}</b>
      <small>It went to ${mail}; they type it when they sign up with that e-mail. It works once, for ${c.days} days. ${app} shows it here only now.</small>`;
    if (c.sent === "failed")
      return `<b data-ta-mailed="failed">The e-mail could not be sent: give this code to ${who} yourself</b>
      <small>${app} tried to send it to ${mail} and could not. The invitation is made: they type the code when they sign up with that e-mail. It works once, for ${c.days} days. ${app} shows it only now.</small>`;
    return `<b>Give this code to ${who}</b>
      <small>They type it when they sign up with ${mail}. It works once, for ${c.days} days. ${app} shows it only now and sends no e-mail.</small>`;
  }
  /* The toast after an invitation of the full screen when e-mail is on; null when it is off (the screen's own toast stands). */
  const mailToast = () =>
    !S.code || !S.code.sent
      ? null
      : S.code.sent === "sent"
        ? `The code was sent by e-mail to ${S.code.mail}.`
        : `The e-mail could not be sent: give ${S.code.mail} the code shown once.`;
  const okMail = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(S.mail.trim());
  const leads = () => (S.data ? S.data.members.filter(m => m.role === "partner" && m.access !== "ended").length : 0);
  async function invite() {
    if (S.busy || !S.name.trim() || !okMail() || !S.data) return;
    S.busy = true;
    S.err = "";
    redraw();
    try {
      const j = await act("add-member", {
        name: S.name.trim(),
        email: S.mail.trim(),
        teamId: S.data.viewer.teamId,
        industries: [],
        role: S.role
      });
      S.code = {
        code: j.once && j.once.code,
        days: (j.once && j.once.days) || 7,
        name: S.name.trim(),
        mail: S.mail.trim().toLowerCase(),
        sent: (j.once && j.once.mail) || null
      };
      S.name = "";
      S.mail = "";
      S.role = "member";
      S.copied = false;
    } catch (e) {
      S.err = e.message;
    }
    S.busy = false;
    await read();
  }
  function closePopup() {
    const o = S.popup;
    if (!o) return;
    S.popup = null;
    document.removeEventListener("keydown", o.onKey, true);
    try {
      if (o.el.matches(":popover-open")) o.el.hidePopover();
    } catch (e) {
      /* not in the top layer */
    }
    o.el.remove();
    if (o.from && o.from.isConnected) o.from.focus({ preventScroll: true });
  }
  /* kind: "withdraw" | "remove" | "role" */
  function confirmPopup(K, from, m, kind) {
    closePopup();
    const esc = K.esc,
      to = m.role === "partner" ? "member" : "partner";
    const el = document.createElement("div");
    el.className = "o01ov e29-ov";
    el.dataset.ta = kind;
    const T = {
      withdraw: [
        `Withdraw the invitation of ${m.name}?`,
        `The code you gave ${m.name} stops working now. You can invite the same e-mail again later.`,
        "Withdraw the invitation",
        "mail-x"
      ],
      remove: [
        `Remove ${m.name} from ${window.APPBRAND.name}?`,
        `${m.name} is signed out at once and cannot sign in again. Their records stay, with their name on them. You can invite them again later.`,
        `Remove ${m.name}`,
        "user-x"
      ],
      role: [
        `Make ${m.name} ${inText(roleWord(to))}?`,
        `Role today: ${inText(roleWord(m.role))}. As ${inText(roleWord(to))}, ${to === "partner" ? "they can invite, remove and change the role of the people of this team" : "they keep their own work and no longer change the team"}.`,
        `Make ${inText(roleWord(to))}`,
        "user-cog"
      ]
    }[kind];
    el.innerHTML = `<div class="e29-pop" role="dialog" aria-modal="true" aria-labelledby="ta-pt" style="width:min(460px,100%)"><div class="e29-ph"><span class="tile">${K.ic(T[3])}</span><div class="t"><h3 id="ta-pt">${esc(T[0])}</h3><p>${esc(T[1])}</p></div></div>
      <div class="e29-pf"><small></small><button class="btn" data-ta-x>Cancel</button><button class="btn pri" data-ta-go>${esc(T[2])}</button></div></div>`;
    document.body.appendChild(el);
    if (K.icons) K.icons();
    /* into the top layer at once, as shell.js does for every .o01ov (its ::backdrop darkens and blurs the whole window) */
    try {
      if ("showPopover" in HTMLElement.prototype && !el.matches(":popover-open")) {
        el.setAttribute("popover", "manual");
        el.showPopover();
      }
    } catch (e) {
      el.removeAttribute("popover");
    }
    const onKey = e => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        closePopup();
      }
    };
    document.addEventListener("keydown", onKey, true);
    let down = false;
    el.addEventListener("mousedown", e => {
      down = e.target === el;
    });
    el.addEventListener("click", async e => {
      if (e.target.closest("[data-ta-x]") || (e.target === el && down)) {
        e.preventDefault();
        return closePopup();
      }
      const go = e.target.closest("[data-ta-go]");
      if (!go) return;
      go.disabled = true;
      try {
        if (kind === "withdraw") await act("withdraw-invitation", { memberId: m.memberId });
        else if (kind === "remove") await act("remove-member", { memberId: m.memberId });
        else await act("change-role", { memberId: m.memberId, role: to });
        S.err = "";
      } catch (err) {
        S.err = err.message;
      }
      closePopup();
      await read();
    });
    S.popup = { el, from, onKey };
    const go = el.querySelector("[data-ta-go]");
    if (go) go.focus({ preventScroll: true });
  }
  const stateOf = m =>
    m.access === "invited"
      ? `Invited, the code ends on ${dayOf(m.inviteEndsAt)}`
      : m.access === "ended"
        ? "Invitation ended"
        : "Active";
  function line(K, m, d, canEdit) {
    const me = m.memberId === d.viewer.memberId;
    const lastLead = m.role === "partner" && leads() <= 1;
    const acts = !canEdit
      ? ""
      : `<span class="o01ta-acts">
        ${m.access === "active" ? (me ? "" : `<button class="btn sm" data-ta-remove="${K.esc(m.memberId)}">Remove</button>`) : `<button class="btn sm" data-ta-withdraw="${K.esc(m.memberId)}">Withdraw</button>`}
        ${m.access === "ended" ? "" : `<button class="btn sm" data-ta-role="${K.esc(m.memberId)}" ${lastLead ? `disabled aria-describedby="ta-last-${K.esc(m.memberId)}"` : ""}>Change role</button>`}</span>`;
    return `<div class="o01ta-tr" data-ta-row="${K.esc(m.memberId)}"><span class="av" style="--s:30px">${K.esc(String(m.name || "?")[0].toUpperCase())}</span>
      <span class="t"><b>${K.esc(m.name)}${me ? "<em>you</em>" : ""}</b><small>${K.esc(m.email || "")}</small></span>
      <span class="o01ta-role" data-ta-rolew>${K.esc(roleWord(m.role))}</span>
      <span class="o01ta-st ${m.access === "active" ? "" : "muted"}" data-ta-state="${K.esc(m.access || "active")}">${K.esc(stateOf(m))}${lastLead && canEdit ? `<small id="ta-last-${K.esc(m.memberId)}">The only ${K.esc(inText(roleWord("partner")))} of this team: make someone else ${K.esc(inText(roleWord("partner")))} first.</small>` : ""}</span>
      ${acts}</div>`;
  }
  function html(K) {
    if (!S.asked) {
      S.asked = true;
      setTimeout(read, 0);
    }
    const d = S.data;
    const head = `<header class="o01rt-hd"><h1>Team</h1><span class="muted" data-ta-team>${d && d.team ? K.esc(d.team.name) : ""}</span></header>`;
    if (!d)
      return `${head}<section class="card o01ta" data-ta><p class="muted o01ta-none">${S.failed ? "The team could not be read. Try again in a moment." : "Reading the team"}</p></section>`;
    const canEdit = d.viewer.role === "partner" && d.viewer.canEdit === true;
    const ms = d.members;
    const alone = ms.length <= 1;
    const roleSeg = `<span class="o01seg o01ta-rolepick" role="group" aria-label="Role">${["member", "partner"].map(r => `<button type="button" class="${S.role === r ? "on" : ""}" data-ta-pick="${r}" aria-pressed="${S.role === r}">${K.esc(roleWord(r))}</button>`).join("")}</span>`;
    const inviteRow = !canEdit
      ? ""
      : `<div class="o01ta-inv">${alone ? `<span class="o01ta-first" data-ta-first>Invite your first colleague.</span>` : ""}
      <label class="e29-in">${K.ic("user")}<input data-ta-name placeholder="First and last name" value="${K.esc(S.name)}" autocomplete="off"></label>
      <label class="e29-in">${K.ic("mail")}<input data-ta-mail type="email" placeholder="Their e-mail" value="${K.esc(S.mail)}" autocomplete="off"></label>
      ${roleSeg}
      <button class="btn pri" data-ta-invite ${S.name.trim() && okMail() && !S.busy ? "" : "disabled"}>${K.ic("user-plus")}${S.busy ? "Inviting..." : "Invite"}</button></div>`;
    const code = S.code
      ? `<div class="o01ta-code" data-ta-code><div class="t">${codeWords(K)}
      <small data-ta-lost>Lost it? Invite the same e-mail again: a new code replaces this one.</small></div>
      <code data-ta-codev>${K.esc(S.code.code || "")}</code><button class="btn sm o01ta-copy" data-ta-copy aria-live="polite">${S.copied ? "Copied" : "Copy"}</button><button class="btn sm" data-ta-done>Done</button></div>`
      : "";
    return `${head}<section class="card o01ta ${canEdit ? "" : "o01ta-ro"}" data-ta><div class="mh"><h3>People of this team</h3><span class="cntb">${ms.length}</span></div>
      ${inviteRow}${S.err ? `<p class="o01ta-err" data-ta-err>${K.ic("circle-alert")}<span>${K.esc(S.err)}</span></p>` : ""}${code}
      <div class="o01ta-tb">${ms.map(m => line(K, m, d, canEdit)).join("")}</div></section>`;
  }
  document.addEventListener("click", e => {
    const K = window.APP;
    if (!K || !S.data) return;
    if (e.target.closest("[data-ta-invite]")) return invite();
    const pick = e.target.closest("[data-ta-pick]");
    if (pick) {
      S.role = pick.dataset.taPick;
      return redraw();
    }
    if (e.target.closest("[data-ta-done]")) {
      S.code = null;
      S.copied = false;
      return redraw();
    }
    if (e.target.closest("[data-ta-copy]") && S.code && S.code.code) {
      const done = () => {
        S.copied = true;
        redraw();
        clearTimeout(S.copyT);
        S.copyT = setTimeout(() => {
          S.copied = false;
          redraw();
        }, 2000);
      };
      try {
        navigator.clipboard.writeText(S.code.code).then(done, () => {
          S.err = "The code could not be copied: select it and copy it by hand.";
          redraw();
        });
      } catch (err) {
        S.err = "The code could not be copied: select it and copy it by hand.";
        redraw();
      }
      return;
    }
    const b = e.target.closest("[data-ta-withdraw],[data-ta-remove],[data-ta-role]");
    if (!b || b.disabled) return;
    const id = b.dataset.taWithdraw || b.dataset.taRemove || b.dataset.taRole,
      m = S.data.members.find(x => x.memberId === id);
    if (m) confirmPopup(K, b, m, b.dataset.taWithdraw ? "withdraw" : b.dataset.taRemove ? "remove" : "role");
  });
  document.addEventListener("input", e => {
    const t = e.target;
    if (t.matches("[data-ta-name]")) S.name = t.value;
    else if (t.matches("[data-ta-mail]")) S.mail = t.value;
    else return;
    const b = document.querySelector("[data-ta-invite]");
    if (b) b.disabled = !(S.name.trim() && okMail()) || S.busy;
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.matches && e.target.matches("[data-ta-name],[data-ta-mail]")) {
      e.preventDefault();
      invite();
    }
  });
  /** The full screen's invitation: the server's add-member; the code is kept for codeBox. Answers null, or the refusal in words. */
  async function inviteWith({ name, email, role }) {
    if (!S.data) await read();
    if (!S.data) return "The team could not be read. Try again in a moment.";
    try {
      const j = await act("add-member", { name, email, teamId: S.data.viewer.teamId, industries: [], role });
      S.code = {
        code: j.once && j.once.code,
        days: (j.once && j.once.days) || 7,
        name,
        mail: String(email).toLowerCase(),
        sent: (j.once && j.once.mail) || null
      };
      S.copied = false;
      await read();
      return null;
    } catch (e) {
      await read();
      return e.message;
    }
  }
  const codeBox = K =>
    S.code
      ? `<div class="card o01ta-code o01tm-code" data-ta-code><div class="t">${codeWords(K)}
      <small data-ta-lost>Lost it? Invite the same e-mail again: a new code replaces this one.</small></div>
      <code data-ta-codev>${K.esc(S.code.code || "")}</code><button class="btn sm o01ta-copy" data-ta-copy aria-live="polite">${S.copied ? "Copied" : "Copy"}</button><button class="btn sm" data-ta-done>Done</button></div>`
      : "";
  window.O01TLIST = {
    html,
    state: () => ({ data: S.data, code: S.code }),
    reread: read,
    invite: inviteWith,
    codeBox,
    mailToast
  };
})();
