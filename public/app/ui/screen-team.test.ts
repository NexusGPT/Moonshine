/* The Team screen's Accounts column for a member of the server: read from the members' connection rows (GET
   /api/v3/connections/team-accounts), the same record the member's own card reads. Invented members only.
   Run: node --test public/app/ui/screen-team.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
type Crew = {
  ui: { invite: unknown; inviting: boolean };
  DOC: { invites: unknown[] };
  set(to: object): void;
  send(): Promise<void>;
};
function team(fetch, more: object = {}) {
  const matchMedia = () => ({ matches: false, addEventListener() {} });
  const win: {
    [name: string]: unknown;
    O01TEAM?: { accounts(id: string): unknown; ofUser(userId: string): { n: string } | undefined };
    CREW?: Crew;
  } = {
    APPSERVICE: {
      networkHead: "The network",
      emailHead: "E-mail",
      searchHead: "The people search",
      networkName: "network",
      emailName: "e-mail"
    },
    APPBRAND: { name: "Moonshine" },
    APPWORDS: { KEY: { replied: "Replied", contacted: "Contacted" } },
    AppStore: { get: (k, make) => (typeof make === "function" ? make() : make), save() {} },
    O01CLOCK: { todayAt: () => "10:00", todayIn: () => "10:00" },
    TEAM: { partner: { n: "Noor Example" }, members: [] },
    matchMedia,
    addEventListener() {},
    ...more
  };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-team.ts")),
    vm.createContext({
      window: win,
      document: { addEventListener() {}, querySelector: () => null },
      console,
      matchMedia,
      fetch
    })
  );
  assert.ok(win.O01TEAM);
  assert.ok(win.CREW);
  return Object.assign(win.O01TEAM, { crew: win.CREW });
}

test("a member connected through the messaging connector's own sign-in reads Connected; one the read does not name stays as it was", async () => {
  const asked: string[] = [],
    T = team(async url => {
      asked.push(url);
      return {
        ok: true,
        json: async () => ({ people: {}, members: { "member-ilse": { network: true, email: false } } })
      };
    });
  assert.equal(T.accounts("member-ilse"), null, "nothing until the read answers");
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(JSON.parse(JSON.stringify(T.accounts("member-ilse"))), [
    ["ok", "Connected"],
    ["none", "No seat"],
    ["warn", "Not connected yet"]
  ]);
  assert.equal(T.accounts("member-noor"), null);
  assert.deepEqual(asked, ["/api/v3/connections/team-accounts"], "asked once a page");
});

test("signed in, an invitation the server refuses is not recorded and keeps the form; one it takes closes it", async () => {
  const said: string[] = [],
    asked: object[] = [];
  let refusal: string | null = "This e-mail already has an account.";
  const { crew } = team(async () => ({ ok: true, json: async () => ({}) }), {
      O01MODE: { mode: "real" },
      APP: { toast: (t: string) => said.push(t), redraw() {} },
      O01TLIST: {
        state: { data: null },
        invite: async (who: object) => {
          asked.push(who);
          return refusal;
        },
        mailToast: () => null
      }
    }),
    typed = { mail: "noor.halvik@example.com", role: "recruiter", share: [] };
  crew.set({ invite: typed });
  const first = crew.send();
  crew.send(); /* a second click while the server answers */
  await first;
  assert.equal(asked.length, 1);
  assert.deepEqual([crew.DOC.invites.length, crew.ui.invite, crew.ui.inviting], [0, typed, false]);
  assert.deepEqual(said, [refusal]);
  refusal = null;
  await crew.send();
  assert.deepEqual([crew.DOC.invites.length, crew.ui.invite], [0, null]);
  assert.match(said[1], /give noor\.halvik@example\.com the code shown once/);
});

test("an invitation that is taken gives the ticked needs to the member, and only those", async () => {
  const needs = [
      { i: 0, own: [{ n: "Ilse Marvent", i: "IM", ind: [] }] },
      { i: 1, own: [] }
    ],
    saves: string[] = [],
    { crew } = team(async () => ({ ok: true, json: async () => ({}) }), {
      O01MODE: { mode: "real" },
      O01: () => ({ needs, save: (key: string) => saves.push(key) }),
      APP: { toast() {}, redraw() {} },
      O01TLIST: { state: { data: null }, invite: async () => null, mailToast: () => null }
    });
  crew.set({ invite: { mail: "noor.halvik@example.com", role: "recruiter", share: [0] } });
  await crew.send();
  assert.deepEqual(JSON.parse(JSON.stringify(needs.map(n => n.own.map(o => o.n)))), [
    ["Ilse Marvent", "Noor Halvik"],
    []
  ]);
  assert.deepEqual(saves, ["needs"]);
});

test("the member with an account is found by it, as the server's list names them", () => {
  const T = team(async () => ({ ok: true, json: async () => ({}) }), {
    O01MODE: { mode: "real" },
    O01TLIST: {
      state: {
        data: {
          team: { name: "Projects" },
          viewer: { memberId: "member-noor" },
          members: [
            { memberId: "member-noor", name: "Noor Halvik", role: "partner", userId: "user-noor" },
            { memberId: "member-ilse", name: "Ilse Marvent", role: "member", userId: "user-ilse" }
          ]
        }
      }
    }
  });
  assert.equal(T.ofUser("user-ilse")?.n, "Ilse Marvent");
  assert.equal(T.ofUser("user-gone"), undefined);
});
