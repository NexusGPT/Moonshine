/* The Team screen (public/app/ui/screen-team.ts) in jsdom, with a stand-in kit: the role names of the settings in the
   invite form, the stored members under their own names, and the rules of contact: the team's saved values win, else
   the reader's answer (GET /api/v3/rules/contact, answered here by a stand-in request object; nothing leaves the process).
   Every name and value is invented (sample/invented-names.json, sample/roster.json). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import { el, input } from "../../page-of.ts";

const ROOT = new URL("../../../", import.meta.url);
const read = f => readFileSync(new URL(f, ROOT), "utf8");
const esc = s =>
  String(s ?? "").replace(
    /[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c
  );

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
  w.O01LOGO = () => "";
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
  w.eval(scriptOf(new URL("public/app/ui/words.ts", ROOT)));
  w.eval(scriptOf(new URL("public/app/ui/screen-team.ts", ROOT)));
  w.eval(scriptOf(new URL("public/app/ui/team-list.ts", ROOT)));
  const K = {
    esc,
    ic: () => "",
    kbd: () => "",
    bav: b => `<span class="av">${esc(b.i)}</span>`,
    av: () => "",
    bfaces: () => "",
    ring: () => "",
    stepsN: () => "",
    T: w.TEAM,
    P: PEOPLE,
    H: { member: "Lena", accounts: [0, 1, 2].map(() => ({ state: "connected", detail: "Last sync 1 min ago" })) },
    stage: p => p.stage,
    redraw() {},
    toast() {}
  };
  w.APP = K;
  const S = w.SCREENS["o01-team"];
  const draw = st => {
    const v = el(w.document, "#view");
    v.innerHTML = `<div class="scr v-o01-team">${S.html(K, st)}</div>`;
    return v;
  };
  return { w, K, S, draw, store, saved, asked };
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

test("the invite form (key I) lists the role names of the settings", () => {
  const { draw } = load({ team: { teams: ["Data platform"], members: MEMBERS, invites: [], rules: RULES, seq: 0 } });
  const roles = [...draw("invite").querySelectorAll(".o01tm-inv [data-s-role] b")].map(b => b.textContent);
  assert.deepEqual(roles, ["Sourcer", "Desk head"]);
});

test("an invitation is listed among the member rows, as invited", () => {
  const { draw } = load({
    team: {
      teams: ["Data platform"],
      members: MEMBERS,
      invites: [{ mail: "new.member@example.com", role: "recruiter", needs: [0], state: "dry run" }],
      rules: RULES,
      seq: 0
    }
  });
  const rows = [...draw("loaded").querySelectorAll(".o01tm-tr:not(.o01tm-th)")].filter(r =>
    r.textContent.includes("new.member@example.com")
  );
  assert.equal(rows.length, 1);
  assert.match(rows[0].textContent, /Invited as Sourcer/);
});

test("a stored member at the kit's own place keeps the stored name; the signed-in name renames no one else", () => {
  const { draw } = load({ team: { teams: ["Data platform"], members: MEMBERS, invites: [], rules: RULES, seq: 0 } });
  const names = [...draw("loaded").querySelectorAll(".o01tm-tr:not(.o01tm-th) .o01tm-who b")].map(b => b.textContent);
  assert.deepEqual(names, ["Noor Example", "Ilse Marvent", "Jodie Varn"]);
});

test("the sample team (nothing stored): the kit's own member is drawn as you, under the signed-in name", () => {
  const { draw } = load({});
  const me = draw("loaded").querySelector(".o01tm-tr:not(.o01tm-th) .o01tm-who b em");
  assert.ok(me, "one member is marked you");
  assert.ok(me.parentElement);
  assert.match(me.parentElement.textContent, /^Lena/);
});

test("a new installation: the wait card shows the settings' first value, read from the reader's route", () => {
  const { draw, asked } = load({});
  const v = draw("rules");
  assert.equal(el(v, '[data-rule="wait"] .o01tm-tt b').textContent, "30 days");
  assert.ok(asked.includes("GET /api/v3/rules/contact"), asked.join(", "));
});

test("the team saved a wait: the screen shows it, not the file's value", () => {
  const { draw } = load({
    team: { teams: ["Data platform"], members: MEMBERS, invites: [], rules: { ...RULES, wait: 14 }, seq: 0 }
  });
  assert.equal(el(draw("rules"), '[data-rule="wait"] .o01tm-tt b').textContent, "14 days");
});

test("a save of something else writes no wait of the screen's own into x.team", () => {
  const { w, draw, saved } = load({});
  const v = draw("loaded");
  w.SCREENS["o01-team"].mount(el(v, ".scr"), w.APP);
  w.SCREENS["o01-team"].key("i", {}, w.APP); /* open the invite form */
  const root = el(w.document, "#view");
  root.innerHTML = `<div class="scr v-o01-team">${w.SCREENS["o01-team"].html(w.APP, "loaded")}</div>`;
  w.SCREENS["o01-team"].mount(el(root, ".scr"), w.APP);
  const mail = input(root, "[data-s-mail]");
  mail.value = "new.member@example.com";
  mail.dispatchEvent(new w.Event("input", { bubbles: true }));
  el(root, "[data-s-send]").click();
  assert.ok(saved["x.team"], "the invitation is saved in x.team");
  assert.equal(saved["x.team"].invites.length, 1);
  assert.equal("wait" in saved["x.team"].rules, false, "no wait was chosen by anyone");
});

test("the route is absent: the screen still draws a wait (the product's first value) and asks once", () => {
  const { draw, asked } = load({ first: null });
  draw("rules");
  draw("rules");
  assert.match(el(draw("rules"), '[data-rule="wait"] .o01tm-tt b').textContent, /^\d+ days$/);
  assert.equal(asked.filter(a => a === "GET /api/v3/rules/contact").length, 1);
});

test("the settings let people at the clients be contacted and no client list was saved: no one is ruled out", () => {
  const { draw } = load({
    first: { daysBetweenContacts: 30, maxOpenNeedsPerPerson: 2, contactOwnClientsPeople: true, from: "settings" }
  });
  assert.equal(draw("rules").querySelectorAll(".o01tm-or").length, 0);
});

test("the settings rule people at the clients out: the two people at Brivane Group are ruled out", () => {
  const { draw } = load({});
  assert.equal(draw("rules").querySelectorAll(".o01tm-or").length, 2);
});

test("a second message 14 days after a first one late in the month falls on a real date", () => {
  const { draw } = load({
    team: { teams: ["Data platform"], members: MEMBERS, invites: [], rules: { ...RULES, wait: 30 }, seq: 0 }
  });
  const text = el(draw("rules"), '[data-rule="wait"]').textContent;
  assert.doesNotMatch(text, /\b(3[2-9]|[4-9]\d) (November|December)/);
});
