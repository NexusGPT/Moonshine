// The invented copy record of the client "Northvale Grid" (the client of the page's sample needs), in the shape of GET /api/v3/copy/client:
// teams, contacts (one removed), CRM needs (three open, one won, one lost), proposals of every outcome with the clients' reasons, and CRM actions
// (notes, calls, mails, meetings; two dated after today). Dates are counted from the day the script runs. Every person is one of
// sample/invented-names.json; the proposed people carry the ids of the page's sample people so their panel opens.
// record(mode): the whole answer. inSample(rec): a page init script that makes the page's sample copy (window.moonshine.O01COPYSAMPLE) answer this
// record, its proposals and its actions for this one client, and every other client as before.
// route(page, rec): answers GET /api/v3/copy/client, /client/proposals and /client/activity with this record (the page in real mode).
const DAY = 864e5,
  D = n => new Date(Date.now() + n * DAY).toISOString().slice(0, 10),
  T = (n, h) => new Date(Date.now() + n * DAY).toISOString().slice(0, 11) + String(h).padStart(2, "0") + ":00:00.000Z";
const BY = () => ({ idea: 0, sent: 0, meeting: 0, go: 0, "declined-client": 0, "declined-person": 0, unknown: 0 });
const OUTCOME = {
  idea: [1, "Idea"],
  sent: [2, "CF Sent"],
  meeting: [3, "QM"],
  go: [4, "GO"],
  "declined-client": [5, "Declined by client"],
  "declined-person": [6, "Declined by candidate / resource"]
};
const PERSON = {
  "resource:roster-1": ["Ysolde Vantreck", "Planner", "consultant"],
  "resource:roster-2": ["Corwin Halbeck", "Site engineer", "consultant"],
  "resource:roster-3": ["Neliah Brustor", "Cost engineer", "consultant"],
  "resource:roster-4": ["Tobiah Quellmar", "Project manager", "consultant"],
  "resource:roster-5": ["Saskia Ondervel", "Contract manager", "consultant"],
  "resource:roster-6": ["Elric Mavendor", "Planning engineer", "consultant"],
  "candidate:roster-7": ["Liora Penhallow", "Quantity surveyor", "candidate"],
  "candidate:roster-8": ["Dariusz Feltrane", "Design engineer", "candidate"],
  "candidate:roster-9": ["Amaya Corvellin", "Tender manager", "candidate"],
  "candidate:roster-10": ["Bram Tolvaneer", "Safety engineer", "candidate"]
};

export function record(mode = "sample") {
  /* the CRM needs: [id, reference, title, team, open, state, received, answerDue, closed] */
  const NEEDS = [
    ["5510", "REQ-5510", "Contract & Claims Manager", "Team North", true, [5, "Open"], D(-20), D(5), null],
    ["5521", "REQ-5521", "Site HSE Lead", "Team West", true, [5, "Open"], D(-6), D(12), null],
    ["5530", "REQ-5530", "Bid Manager", "Team West", true, [5, "Open"], D(-14), null, null],
    ["5480", "REQ-5480", "Grid Planning Engineer", "Team North", false, [1, "Won"], D(-90), null, D(-40)],
    ["5470", "REQ-5470", "Protection Engineer", "Team West", false, [2, "Lost"], D(-110), null, D(-70)]
  ];
  const needRef = id => {
    const n = NEEDS.find(x => x[0] === id);
    return { id: "opportunity:" + n[0], reference: n[1], title: n[2], team: n[3] };
  };
  /* the proposals: [id, person, need, outcome, reason, days ago, start, end] */
  const PROPS = [
    ["9101", "resource:roster-5", "5510", "sent", null, 12],
    ["9102", "candidate:roster-7", "5510", "declined-client", "Too little claims experience", 12],
    ["9103", "candidate:roster-9", "5510", "declined-client", "Day rate above budget", 10],
    ["9104", "resource:roster-4", "5510", "meeting", null, 9],
    ["9105", "resource:roster-3", "5510", "declined-person", "Prefers a site near home", 9],
    ["9106", "candidate:roster-10", "5510", "idea", null, 4],
    ["9107", "resource:roster-1", "5480", "go", null, 75, D(-35), D(150)],
    ["9108", "resource:roster-6", "5480", "go", null, 75, D(-35), null],
    ["9109", "candidate:roster-8", "5480", "go", null, 74, null, null],
    ["9110", "resource:roster-2", "5480", "declined-client", "Too little claims experience", 74],
    ["9111", "candidate:roster-8", "5470", "declined-client", "Needs a relay specialist", 95],
    ["9112", "candidate:roster-9", "5470", "sent", null, 95]
  ];
  const rows = PROPS.map(([id, pid, nid, cls, reason, ago, start, end]) => {
    const [name, title, kind] = PERSON[pid];
    return {
      id: "positioning:" + id,
      at: T(-ago, 9),
      updatedAt: T(-ago + 2, 11),
      person: { id: pid, name, title, kind, doNotContact: false, removedAt: null },
      need: needRef(nid),
      outcome: { code: OUTCOME[cls][0], label: OUTCOME[cls][1], class: cls },
      reason,
      start: start || null,
      end: end || null,
      comment: null
    };
  });
  const needs = NEEDS.map(([id, reference, title, team, open, st, received, answerDue, closed]) => {
    const mine = rows.filter(r => r.need.id === "opportunity:" + id),
      by = BY();
    mine.forEach(r => by[r.outcome.class]++);
    return {
      id: "opportunity:" + id,
      reference,
      title,
      state: { code: st[0], label: st[1] },
      open,
      team,
      contact: null,
      manager: null,
      place: "Ghent",
      start: null,
      end: null,
      received,
      answerDue,
      closed,
      proposals: mine.length,
      byOutcome: by
    };
  });
  /* the contacts: [id, name, role, team, last contact (days ago, or null), removed] */
  const CONTACTS = [
    ["7001", "Mirabeth Ounsley", "Head of grid projects", "Team North", 8],
    ["7002", "Taddeo Vrenhalt", "Project director", "Team North", 21],
    ["7003", "Ilsabet Corrowyn", "Procurement lead", "Team North", 40],
    ["7004", "Pell Hasterwick", "Substation manager", "Team West", 15],
    ["7005", "Ines Vandaal", "HSE coordinator", "Team West", null],
    ["7006", "Quillon Varga", "Office manager", null, 60],
    ["7007", "Joryn Kastelvar", "Former buyer", "Team West", 400, true]
  ];
  const contacts = CONTACTS.map(([id, name, role, team, ago, gone]) => ({
    id: "contact:" + id,
    name,
    role,
    department: team,
    email: name.toLowerCase().replace(" ", ".") + "@northvale.example.test",
    phone: null,
    town: "Ghent",
    state: { code: 1, label: "Active" },
    lastContact: ago == null ? null : D(-ago),
    removedAt: gone ? D(-300) : null
  }));
  const teams = ["Team North", "Team West", "No team stated"].map(name => {
    const ns = needs.filter(n => (n.team || "No team stated") === name),
      by = BY();
    ns.forEach(n => Object.keys(by).forEach(k => (by[k] += n.byOutcome[k])));
    return {
      name,
      contacts: contacts.filter(c => !c.removedAt && (c.department || "No team stated") === name).length,
      needs: ns.length,
      openNeeds: ns.filter(n => n.open).length,
      proposals: ns.reduce((a, n) => a + n.proposals, 0),
      byOutcome: by
    };
  });
  /* the CRM actions: [id, days from today, type, text, contact id] */
  const ACTS = [
    [
      "8001",
      -3,
      [1, "Note"],
      "Mirabeth wants two more profiles for the claims role before the end of the month.",
      "7001"
    ],
    [
      "8002",
      -16,
      [1, "Note"],
      "The frame agreement covers grid projects only; substations buy through their own desk.",
      "7002"
    ],
    ["8003", -52, [1, "Note"], "Taddeo prefers a short call before each proposal is sent to the team.", "7002"],
    ["8004", -8, [2, "Call"], "Call about the claims role: the day rate range is fixed for this year.", "7001"],
    ["8005", -15, [3, "E-mail"], "Sent the site safety brief for the HSE request.", "7004"],
    ["8006", -33, [4, "Meeting"], "Meeting at the Ghent office on the planning team's next projects.", "7003"],
    ["8007", 3, [4, "Meeting"], "Meeting planned with the substation manager on the HSE request.", "7004"],
    ["8008", 8, [2, "Call"], "Call planned with procurement on the rate card.", "7003"]
  ];
  const actRows = ACTS.map(([id, d, type, text, cid]) => {
    const c = contacts.find(x => x.id === "contact:" + cid);
    return {
      id: "action:" + id,
      at: T(d, 10),
      type: { code: type[0], label: type[1] },
      text,
      by: { id: "user:2", name: "Maelis Drovanek" },
      about: { kind: "contact", id: c.id, name: c.name }
    };
  });
  const go = rows.filter(r => r.outcome.class === "go"),
    sent = rows.filter(r => r.outcome.class !== "idea").length;
  return {
    mode,
    available: true,
    syncedAt: T(0, 6),
    client: {
      id: "company:1184",
      crmNumber: "1184",
      name: "Northvale Grid",
      state: { code: 1, label: "Client" },
      town: "Ghent",
      country: "Belgium",
      website: null,
      domain: null,
      domainSource: null,
      sector: "Energy",
      phone: null,
      staff: null,
      parent: null,
      owner: null,
      since: "2021-04-12",
      updatedAt: T(-1, 8),
      removedAt: null,
      lastContact: D(-3),
      sent,
      accepted: go.length,
      placedNow: go.length,
      relationship: { level: "strong", requests12: 4, filled12: 1, points: 2.3, place: 2, of: 6 }
    },
    contacts,
    teams,
    needs,
    proposals: { total: rows.length, offset: 0, limit: 200, rows },
    placed: go.map(r => ({ person: r.person, need: r.need, until: r.end })),
    activity: { total: actRows.length, offset: 0, limit: 100, rows: actRows }
  };
}

/* page.addInitScript(inSample, rec): the page's sample copy answers this record for its client (by id or name) */
export function inSample(rec) {
  let api = null;
  const mine = kk =>
    !!kk &&
    (String(kk.id || "") === rec.client.id ||
      String(kk.name || "")
        .trim()
        .toLowerCase() === rec.client.name.toLowerCase());
  const copy = v => JSON.parse(JSON.stringify(v));
  Object.defineProperty(window, "O01COPYSAMPLE", {
    configurable: true,
    get() {
      return api;
    },
    set(a) {
      const client = a.client,
        proposals = a.proposals,
        activity = a.activity;
      a.client = kk => (a.state === "synced" && mine(kk) ? copy(rec) : client(kk));
      a.proposals = (id, o) =>
        a.state === "synced" && mine({ id })
          ? {
              ...copy(rec.proposals),
              mode: "sample",
              available: true,
              offset: o || 0,
              rows: copy(rec.proposals.rows.slice(o || 0))
            }
          : proposals(id, o);
      a.activity = (id, o) =>
        a.state === "synced" && mine({ id })
          ? {
              ...copy(rec.activity),
              mode: "sample",
              available: true,
              offset: o || 0,
              rows: copy(rec.activity.rows.slice(o || 0))
            }
          : activity(id, o);
      api = a;
    }
  });
}

/* the page in real mode: the copy routes of this client answered from the record; any other client is not held */
export async function route(page, rec) {
  await page.route(
    u => /^\/api\/v3\/copy\/client(\/proposals|\/activity)?$/.test(new URL(u).pathname),
    r => {
      const U = new URL(r.request().url()),
        k = U.pathname.replace("/api/v3/copy/client", "").replace("/", "") || "client",
        key = { id: U.searchParams.get("id"), name: U.searchParams.get("name") };
      const held = key.id === rec.client.id || (key.name || "").toLowerCase() === rec.client.name.toLowerCase(),
        J = v => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(v) });
      if (!held) return J({ mode: "real", available: false, reason: "The copy does not hold this record" });
      if (k === "client") return J({ ...rec, mode: "real" });
      return J({ ...rec[k], mode: "real", available: true });
    }
  );
}
