// The invented copy record of the client "Tindrabel Freight", in the shape of GET /api/v3/copy/client: two contacts, two open CRM needs,
// proposals of people to them and CRM actions with an author, so that the first three rows of the panel's "Latest activity" hold an action
// with an author and a proposal. Dates are counted from the day the script runs. Every person is one of sample/invented-names.json.
// record(): the whole answer. line(rec): its line of the clients list (POST /api/v3/copy/clients).
// inSample(rec): a page init script that makes the page's sample copy (window.moonshine.O01COPYSAMPLE) list this client first and answer its record,
// its proposals and its actions; every other client as before.
// route(page, rec): the page in real mode: the clients list of the server with this client's line first, and GET /api/v3/copy/client,
// /client/proposals and /client/activity answered from this record for this client (any other client goes to the server).
const DAY = 864e5,
  D = n => new Date(Date.now() + n * DAY).toISOString().slice(0, 10),
  T = (n, h) => new Date(Date.now() + n * DAY).toISOString().slice(0, 11) + String(h).padStart(2, "0") + ":00:00.000Z";
const BY = () => ({ idea: 0, sent: 0, meeting: 0, go: 0, "declined-client": 0, "declined-person": 0, unknown: 0 });

export function record() {
  const need = (id, title, team) => ({ id: "opportunity:" + id, reference: "REQ-" + id, title, team });
  const N1 = need("6610", "Fleet planner", "Team East"),
    N2 = need("6620", "Depot lead", "Team East");
  /* the proposals: [id, person id, name, need, days ago] */
  const rows = [
    ["9601", "resource:roster-1", "Ysolde Vantreck", N1, 1],
    ["9602", "candidate:roster-7", "Liora Penhallow", N1, 1],
    ["9603", "resource:roster-4", "Tobiah Quellmar", N2, 9]
  ].map(([id, pid, name, nd, ago]) => ({
    id: "positioning:" + id,
    at: T(-ago, 9),
    updatedAt: T(-ago, 11),
    person: { id: pid, name, title: "Planner", kind: pid.split(":")[0], doNotContact: false, removedAt: null },
    need: nd,
    outcome: { code: 2, label: "CF Sent", class: "sent" },
    reason: null,
    start: null,
    end: null,
    comment: null
  }));
  const needs = [N1, N2].map(nd => {
    const mine = rows.filter(r => r.need.id === nd.id),
      by = BY();
    by.sent = mine.length;
    return {
      ...nd,
      state: { code: 5, label: "Open" },
      open: true,
      contact: null,
      manager: null,
      place: "Ghent",
      start: null,
      end: null,
      received: D(-20),
      answerDue: null,
      closed: null,
      proposals: mine.length,
      byOutcome: by
    };
  });
  const contacts = [
    ["7101", "Oskarn Telbrisse", "Fleet director", 2],
    ["7102", "Ferelith Ambrecourt", "Depot manager", 12]
  ].map(([id, name, role, ago]) => ({
    id: "contact:" + id,
    name,
    role,
    department: "Team East",
    email: name.toLowerCase().replace(" ", ".") + "@tindrabel.example.test",
    phone: null,
    town: "Ghent",
    state: { code: 1, label: "Active" },
    lastContact: D(-ago),
    removedAt: null
  }));
  const by = BY();
  by.sent = rows.length;
  const teams = [
    {
      name: "Team East",
      contacts: contacts.length,
      needs: needs.length,
      openNeeds: needs.length,
      proposals: rows.length,
      byOutcome: by
    }
  ];
  /* the CRM actions: [id, days ago, type, text, author or null] */
  const acts = [
    [
      "8601",
      0,
      [2, "Call"],
      "Call with the fleet director on the planner role: two profiles wanted this week.",
      "Maelis Drovanek"
    ],
    ["8602", 2, [1, "Note"], "The depot lead starts after the summer.", null],
    ["8603", 20, [3, "E-mail"], "Sent the rate card.", "Maelis Drovanek"]
  ].map(([id, ago, type, text, who]) => ({
    id: "action:" + id,
    at: T(-ago, 8),
    type: { code: type[0], label: type[1] },
    text,
    by: who ? { id: "user:2", name: who } : null,
    about: { kind: "contact", id: contacts[0].id, name: contacts[0].name }
  }));
  return {
    mode: "sample",
    available: true,
    syncedAt: T(0, 6),
    client: {
      id: "company:2290",
      crmNumber: "2290",
      name: "Tindrabel Freight",
      state: { code: 1, label: "Client" },
      town: "Ghent",
      country: "Belgium",
      website: null,
      domain: null,
      domainSource: null,
      sector: "Logistics",
      phone: null,
      staff: null,
      parent: null,
      owner: null,
      since: "2022-03-01",
      updatedAt: T(-1, 8),
      removedAt: null,
      lastContact: D(0),
      sent: rows.length,
      accepted: 0,
      placedNow: 0,
      relationship: { level: "good", requests12: 2, filled12: 0, points: 1.4, place: 3, of: 6 }
    },
    contacts,
    teams,
    needs,
    proposals: { total: rows.length, offset: 0, limit: 200, rows },
    placed: [],
    activity: { total: acts.length, offset: 0, limit: 100, rows: acts }
  };
}

/* the client's line of the clients list */
export function line(rec) {
  const c = rec.client;
  return {
    id: c.id,
    crmNumber: c.crmNumber,
    name: c.name,
    state: c.state,
    town: c.town,
    sector: c.sector,
    domain: null,
    owner: null,
    contacts: rec.contacts.length,
    needs: rec.needs.length,
    openNeeds: rec.needs.filter(n => n.open).length,
    proposals: rec.proposals.total,
    lastContact: c.lastContact,
    removedAt: null,
    lastContactType: null,
    sent: c.sent,
    accepted: 0,
    placedNow: 0,
    relationship: c.relationship,
    logo: null
  };
}

/* the list's answer with this client's line first (on the first page) when the words of the query are in its name; the total counts it */
function withLine(a, q, ln) {
  if (!a || a.available === false || !Array.isArray(a.clients)) return a;
  const words = String((q && q.q) || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.every(w => ln.name.toLowerCase().includes(w))) return a;
  return { ...a, total: (a.total || 0) + 1, clients: q && q.offset ? a.clients : [ln, ...a.clients] };
}

/* page.addInitScript(inSample, { rec, ln }): the page's sample copy lists and answers this client */
export function inSample({ rec, ln }) {
  let api = null;
  const mine = kk =>
    !!kk &&
    (String(kk.id || "") === rec.client.id ||
      String(kk.name || "")
        .trim()
        .toLowerCase() === rec.client.name.toLowerCase());
  const copy = v => JSON.parse(JSON.stringify(v));
  const add = (a, q) => {
    if (!a || a.available === false || !Array.isArray(a.clients)) return a;
    const w = String((q && q.q) || "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (!w.every(x => ln.name.toLowerCase().includes(x))) return a;
    return { ...a, total: (a.total || 0) + 1, clients: q && q.offset ? a.clients : [copy(ln), ...a.clients] };
  };
  Object.defineProperty(window, "O01COPYSAMPLE", {
    configurable: true,
    get() {
      return api;
    },
    set(a) {
      const clients = a.clients,
        client = a.client,
        proposals = a.proposals,
        activity = a.activity;
      a.clients = q => (a.state === "synced" ? add(clients(q), q) : clients(q));
      a.client = kk => (a.state === "synced" && mine(kk) ? copy(rec) : client(kk));
      a.proposals = (id, o) =>
        a.state === "synced" && mine({ id })
          ? { ...copy(rec.proposals), offset: o || 0, rows: copy(rec.proposals.rows.slice(o || 0)) }
          : proposals(id, o);
      a.activity = (id, o) =>
        a.state === "synced" && mine({ id })
          ? { ...copy(rec.activity), offset: o || 0, rows: copy(rec.activity.rows.slice(o || 0)) }
          : activity(id, o);
      api = a;
    }
  });
}

/* the page in real mode: registered after the page's other /api routes, so these answer first */
export async function route(page, rec) {
  const ln = line(rec);
  await page.route(
    u => new URL(u).pathname === "/api/v3/copy/clients",
    async r => {
      let q = {};
      try {
        q = JSON.parse(r.request().postData() || "{}");
      } catch (e) {
        q = {};
      }
      const res = await r.fetch();
      let a = null;
      try {
        a = await res.json();
      } catch (e) {
        a = null;
      }
      return r.fulfill({ response: res, contentType: "application/json", body: JSON.stringify(withLine(a, q, ln)) });
    }
  );
  await page.route(
    u => /^\/api\/v3\/copy\/client(\/proposals|\/activity)?$/.test(new URL(u).pathname),
    r => {
      const U = new URL(r.request().url()),
        k = U.pathname.replace("/api/v3/copy/client", "").replace("/", "") || "client",
        key = { id: U.searchParams.get("id"), name: U.searchParams.get("name") };
      if (!(key.id === rec.client.id || (key.name || "").toLowerCase() === rec.client.name.toLowerCase()))
        return r.fallback();
      const J = v => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(v) });
      return J(k === "client" ? { ...rec, mode: "real" } : { ...rec[k], mode: "real", available: true });
    }
  );
}
