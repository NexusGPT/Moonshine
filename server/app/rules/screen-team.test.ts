/* The Team screen (public/app/ui/screen-team.ts) in jsdom, with a stand-in kit: the role names of the settings in the
   invite form, the stored members under their own names, and the rules of contact: the team's saved values win, else
   the reader's answer (GET /api/v3/rules/contact, answered here by a stand-in request object; nothing leaves the process).
   Every name and value is invented (sample/invented-names.json, sample/roster.json). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

const ROOT = new URL("../../../", import.meta.url);
const read = f => readFileSync(new URL(f, ROOT), "utf8");
const ROSTER = JSON.parse(read("sample/roster.json")).people;
const PEOPLE = ROSTER.slice(0, 10).map((r, i) => ({
  id: r.id,
  short: r.name,
  name: r.name,
  current: `${r.headline} at ${i >= 8 ? "Brivane Group" : r.company}`,
  positions: [{ title: r.headline, company: i >= 8 ? "Brivane Group" : r.company }],
  stage: "Contacted"
}));

/**
 * Loads words.ts and screen-team.ts in a fresh window.
 * @param o team: the stored x.team document (or undefined), roles: the settings' role names, first: the reader's answer (or null: the route is absent)
 */
function load({
  team,
  roles = { recruiter: "Sourcer", lead: "Desk head" },
  first = { daysBetweenContacts: 30, maxOpenNeedsPerPerson: 2, contactOwnClientsPeople: false, from: "settings" }
}: {
  team?: object;
  roles?: Record<string, string>;
  first?: object | null;
} = {}) {
  const dom = new JSDOM(`<!doctype html><html><body><div id="view"></div></body></html>`, {
    url: "http://127.0.0.1/app/ui/index.html",
    runScripts: "outside-only"
  });
  const w = dom.window;
  const asked: string[] = [];
  w.APPBOOT = {
    app: { words: { roles, stages: ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"] } }
  };
  /* a fake request: only what the screen reads of one */
  const FakeRequest = class {
    method = "";
    url = "";
    status = 0;
    responseText = "";
    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }
    send() {
      asked.push(`${this.method} ${this.url}`);
      if (this.url === "/api/v3/rules/contact" && first) {
        this.status = 200;
        this.responseText = JSON.stringify(first);
      } else {
        this.status = 404;
        this.responseText = "{}";
      }
    }
  };
  Object.defineProperty(w, "XMLHttpRequest", {
    value: FakeRequest,
    writable: true,
    configurable: true,
    enumerable: true
  });
  const saved: Record<string, { invites: unknown[]; rules: object }> = {};
  const store = { "x.team": team === undefined ? undefined : JSON.parse(JSON.stringify(team)) };
  w.AppStore = {
    get: (k, seed) => store[k] || (store[k] = seed()),
    save: k => {
      saved[k] = JSON.parse(JSON.stringify(store[k]));
    }
  };
  w.O01CLOCK = { todayAt: () => "09:00" };
  w.TEAM = {
    name: "Data platform",
    partner: { n: "Noor Example", i: "NE" },
    members: [
      { n: "Aline Dorsaert", i: "AD", me: true, ind: [] },
      { n: "Jodie Varn", i: "JV", ind: [] }
    ]
  };
  const need = {
    i: 0,
    need: "Data engineer",
    client: "Brivane Group",
    clientTeam: "Data platform",
    own: [{ n: "Noor Example" }],
    found: 10,
    kept: 6,
    contacted: 4,
    replied: 1,
    interview: 0,
    submitted: 0
  };
  const X = {
    real: false,
    needs: [need],
    openNeeds: () => [{ n: need }],
    open: need,
    searches: [{ name: "First search" }]
  };
  w.O01 = () => X;
  w.O01FIG = { needCounts: (_K, n) => [n.found, n.kept, n.contacted, n.replied, n.interview, n.submitted] };
  w.eval(scriptOf(new URL("public/app/ui/words.ts", ROOT)));
  w.eval(scriptOf(new URL("public/app/ui/screen-team.ts", ROOT)));
  w.eval(scriptOf(new URL("public/app/ui/team-list.ts", ROOT)));
  const K = {
    T: w.TEAM,
    P: PEOPLE,
    H: { member: "Lena", accounts: [0, 1, 2].map(() => ({ state: "connected", detail: "Last sync 1 min ago" })) },
    stage: p => p.stage,
    redraw() {},
    toast() {}
  };
  w.APP = K;
  return { w, K, saved, asked };
}

const MEMBERS = [
  ["m0", "Noor Example", "NE", "Team lead"],
  ["m1", "Ilse Marvent", "IM", "Member"],
  ["m2", "Jodie Varn", "JV", "Member"]
].map(([id, n, i, role], k) => ({
  id,
  n,
  i,
  role,
  team: "Data platform",
  active: true,
  target: role === "Team lead" ? 0 : 5,
  ind: [],
  kit: k
}));
const RULES = {
  lim: { inv: 40, msg: 40, inm: 40, mail: 40 },
  wait: 7,
  who: 1,
  free: 2,
  clients: null,
  back: [],
  why: {}
};

test("the roles an invitation can have carry the names of the settings", () => {
  const { w } = load({ team: { teams: ["Data platform"], members: MEMBERS, invites: [], rules: RULES, seq: 0 } });
  assert.deepEqual(
    Array.from(w.CREW.ROLES, r => w.APPWORDS.role(r)),
    ["Sourcer", "Desk head"]
  );
});

test("an invitation is kept beside the members, with its role", () => {
  const invite = { mail: "new.member@example.com", role: "recruiter", needs: [0], state: "dry run" };
  const { w } = load({
    team: { teams: ["Data platform"], members: MEMBERS, invites: [invite], rules: RULES, seq: 0 }
  });
  assert.deepEqual(
    [...w.CREW.DOC.invites].map(v => [v.mail, w.APPWORDS.roleOf(v.role)]),
    [["new.member@example.com", "Sourcer"]]
  );
});

test("a stored member at the kit's own place keeps the stored name; the signed-in name renames no one else", () => {
  const { w, K } = load({ team: { teams: ["Data platform"], members: MEMBERS, invites: [], rules: RULES, seq: 0 } });
  const names = [...w.CREW.members(K)].map(m => m.b.n);
  assert.deepEqual(names, ["Noor Example", "Ilse Marvent", "Jodie Varn"]);
});

test("the sample team (nothing stored): the kit's own member is drawn as you, under the signed-in name", () => {
  const { w, K } = load({});
  const me = [...w.CREW.members(K)].filter(m => m.b.me);
  assert.deepEqual(
    me.map(m => m.b.n),
    ["Lena"]
  );
});

test("a new installation: the wait is the settings' first value, read from the reader's route", () => {
  const { w, asked } = load({});
  assert.equal(w.CREW.waitOf(), 30);
  assert.ok(asked.includes("GET /api/v3/rules/contact"), asked.join(", "));
});

test("the team saved a wait: the screen shows it, not the file's value", () => {
  const { w } = load({
    team: { teams: ["Data platform"], members: MEMBERS, invites: [], rules: { ...RULES, wait: 14 }, seq: 0 }
  });
  assert.equal(w.CREW.waitOf(), 14);
});

test("a save of something else writes no wait of the screen's own into x.team", () => {
  const { w, K, saved } = load({});
  w.SCREENS["o01-team"].key("i", {}, K); /* open the invite form */
  w.CREW.send();
  assert.equal("x.team" in saved, false, "nothing is sent without an address");
  w.CREW.ui.invite.mail = "new.member@example.com";
  w.CREW.send();
  assert.ok(saved["x.team"], "the invitation is saved in x.team");
  assert.equal(saved["x.team"].invites.length, 1);
  assert.equal("wait" in saved["x.team"].rules, false, "no wait was chosen by anyone");
});

test("the route is absent: the screen still has a wait (the product's first value) and asks once", () => {
  const { w, asked } = load({ first: null });
  w.CREW.waitOf();
  assert.ok(Number.isInteger(w.CREW.waitOf()));
  assert.equal(asked.filter(a => a === "GET /api/v3/rules/contact").length, 1);
});

const outOf = (o: Parameters<typeof load>[0]) => {
  const { w, K } = load(o);
  return w.CREW.atClient(K, w.CREW.clientList(K)).length;
};
test("the settings let people at the clients be contacted and no client list was saved: no one is ruled out", () => {
  assert.equal(
    outOf({
      first: { daysBetweenContacts: 30, maxOpenNeedsPerPerson: 2, contactOwnClientsPeople: true, from: "settings" }
    }),
    0
  );
});

test("the settings rule people at the clients out: the two people at Brivane Group are ruled out", () => {
  assert.equal(outOf({}), 2);
});

test("what a new wait stops is said beside the one in force, and a saved one is kept", () => {
  const { w, K, saved } = load({});
  w.CREW.startEdit(K, "wait");
  assert.match(w.CREW.stops(K, []).lines[0], /^No change yet/);
  w.CREW.startEdit(K, "wait", { wait: 45 });
  assert.deepEqual(JSON.parse(JSON.stringify(w.CREW.stops(K, []))), {
    stops: true,
    lines: ["A second contact waits 45 days, not 30"]
  });
  w.CREW.saveRule();
  assert.equal(w.CREW.waitOf(), 45);
  assert.equal(Reflect.get(saved["x.team"].rules, "wait"), 45);
});
