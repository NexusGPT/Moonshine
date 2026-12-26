/* The Connections screen shows the signed-in member's own network account from its connection row, and Connect (or Sign in
   again) asks the sign-in action for a link and opens it, naming only the product: the server takes the member from the
   session. Invented data only.
   Run: node --test public/app/ui/connections-own.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import { connectorChoices } from "./connector-pick.ts";
import { connectorGroups, connectorRow, isSample, partName, type Card } from "./connector-row.ts";
import { accountSaid } from "./own-account.ts";
import { safeWords } from "./safe-words.ts";
import type { CONN } from "./screen-connections.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tick = () => new Promise(r => setImmediate(r));

/** what the fake server says to one address: the status and the JSON */
export type Answer = () => [number, unknown];
/** x.connections as the page saved it */
export type Drawing = {
  accounts: {
    [id: string]: { kind: string; state: string; real: boolean; paused?: boolean; lim: number[]; rules: object };
  };
  log: never[];
};
type Win = {
  [key: string]: unknown;
  CONN?: typeof CONN;
  O01CONN?: {
    accounts(): { id: string; state: string; live: boolean; sample: boolean }[];
    refresh(): Promise<void>;
    live(kind: string): boolean;
  };
};
/** The page file in a context of its own: answers by address, the requests it made, the windows it opened, its timers. */
function screen(answers: { [address: string]: Answer }, saved: Drawing | null = null) {
  const asked: { url: string; method: string; body: unknown }[] = [],
    opened: string[] = [],
    timers: (() => void)[] = [];
  const fetch = async (url: string, init: { method?: string; body?: string } = {}) => {
    asked.push({ url, method: init.method || "GET", body: init.body ? JSON.parse(init.body) : undefined });
    const [status, body] = answers[`${init.method || "GET"} ${url}`]?.() ?? [
      404,
      { error: { code: "not-found", message: "no route" } }
    ];
    return { ok: status < 400, status, json: async () => body };
  };
  const win: Win = {
    APPSERVICE: { networkHead: "The network", emailHead: "E-mail" },
    APPBRAND: { name: "The app" },
    accountSaid,
    connectorChoices,
    connectorGroups,
    connectorRow,
    isSample,
    partName,
    safeWords,
    AppStore: {
      off: false,
      get: (k, make) => (k === "x.connections" && saved ? saved : make()),
      save() {},
      flush: async () => {}
    },
    open: url => {
      opened.push(url);
      return {};
    }
  };
  const document = { addEventListener() {}, querySelector: () => null };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-connections.ts")),
    vm.createContext({
      window: win,
      document,
      fetch,
      console,
      setTimeout: fn => timers.push(fn),
      clearTimeout() {},
      CSS: { escape: v => v },
      /* the elements of this fake page are plain objects */
      Element: Object,
      HTMLElement: Object,
      HTMLButtonElement: Object,
      HTMLInputElement: Object
    })
  );
  const { CONN: page, O01CONN } = win;
  assert.ok(page && O01CONN);
  return { page, win: { O01CONN }, asked, opened, timers };
}
/* a messaging service that works for the team: without one a person's own account has nothing to sign in through */
const MESSAGING = {
  kind: "messaging",
  name: "invented-messaging",
  label: "Invented messaging: dry run",
  state: "connected",
  source: null,
  last4: null,
  can: ["test"]
} satisfies Card;
const own: (state: string, extra?: { [field: string]: unknown }) => Answer =
  (state, extra = {}) =>
  () => [
    200,
    {
      screen: "connect-signin",
      at: "2026-12-19T10:00:00Z",
      data: {
        product: "LinkedIn",
        provider: "LinkedIn",
        connectionId: "conn-invented",
        state,
        kind: state === "not connected" ? "create" : "reconnect",
        stoppedAt: null,
        stopReason: null,
        unipile: { ok: true, missing: [] },
        sample: false,
        ready: true,
        ...extra
      }
    }
  ];
const base: (state: string, more?: { [address: string]: Answer }) => { [address: string]: Answer } = (
  state,
  more = {}
) => ({
  "GET /api/v3/connections": () => [200, { cards: [MESSAGING], me: { admin: false } }],
  "GET /api/screens/connect-signin?a=li": own(state),
  ...more
});
/** the page opened and its answers read; what it says of the member's own account */
async function visit(t: ReturnType<typeof screen>) {
  t.page.open();
  for (let i = 0; i < 4; i++) await tick();
  const said = t.page.own();
  return said && "does" in said ? said : null;
}
const stateOf = ({ page }: ReturnType<typeof screen>) => {
  const said = page.own();
  return said && "state" in said ? said.state : null;
};
/** the connectors under each heading, as a screen reader hears them */
function heard({ page }: ReturnType<typeof screen>) {
  const { attention, never, sample, connected, off } = page.groups(),
    names = (list: Card[]) => list.map(c => `${page.nameOf(c)}: ${page.rowOf(c).state}`);
  return {
    attention: names(attention),
    never: names(never),
    sample: names(sample),
    connected: names(connected),
    off: names(off)
  };
}

test("the member's own account: not connected shows Connect, stopped shows Sign in again, connected shows no button", async () => {
  for (const [state, says, does] of [
    ["not connected", "Not connected", "Connect"],
    ["stopped", "Needs signing in again", "Sign in again"],
    ["connected", "Connected", ""]
  ]) {
    const own = await visit(screen(base(state)));
    assert.deepEqual([own?.state, own?.does], [says, does]);
  }
});

test("Connect asks the action for a link with the product only, opens it, and reads the line again until it is connected", async () => {
  let state = "not connected";
  const t = screen(
    base(state, {
      "GET /api/screens/connect-signin?a=li": () => own(state)(),
      "POST /api/actions/connect-connection": () => [
        200,
        {
          ok: true,
          action: "connect-connection",
          changes: [
            {
              record: "connection",
              id: "conn-invented",
              field: "signInLink",
              before: null,
              after: {
                url: "https://example.com/sign-in/invented",
                expiresAt: "2099-01-01T00:00:00Z",
                kind: "create",
                product: "LinkedIn"
              }
            }
          ]
        }
      ]
    })
  );
  await visit(t);
  await t.page.signIn();
  const sent = t.asked.find(a => a.method === "POST");
  assert.ok(sent);
  assert.deepEqual(
    [sent.url, sent.body],
    ["/api/actions/connect-connection", { product: "LinkedIn" }],
    "the page never names a member"
  );
  assert.deepEqual(t.opened, ["https://example.com/sign-in/invented"]);
  assert.match(t.page.ME.msg?.t ?? "", /Finish signing in/);
  state = "connected";
  t.timers.shift()?.();
  await tick();
  await tick();
  assert.equal(stateOf(t), "Connected");
});

test("a server with no public address says so in plain words, one not set up for sign-in says so, and a service that does not answer is not called that", async () => {
  const refusals: [{ code: string; message: string; field: string | null }, RegExp][] = [
    [{ code: "unavailable", message: "set APP_PUBLIC_URL", field: "origin" }, /no public address yet/],
    [
      { code: "unavailable", message: "the environment variable APP_UNIPILE_DSN is not set", field: "setup" },
      /not set up on this server yet/
    ],
    [{ code: "unavailable", message: "no answer of APP_X", field: null }, /messaging service does not answer right now/]
  ];
  for (const [error, words] of refusals) {
    const t = screen(
      base("not connected", {
        "POST /api/actions/connect-connection": () => [503, { ok: false, action: "connect-connection", error }]
      })
    );
    await visit(t);
    await t.page.signIn();
    const said = t.page.ME.msg?.t ?? "";
    assert.match(said, words);
    assert.doesNotMatch(said, /APP_/, "a setting's name never shows");
    assert.deepEqual(t.opened, []);
  }
});

test("one source: the screens that read window.O01CONN (Inbox, Sequences, Team) see the member's own row, connected once it is", async () => {
  let state = "not connected";
  const t = screen(base(state, { "GET /api/screens/connect-signin?a=li": () => own(state)() }));
  const li = () => t.win.O01CONN.accounts().find(a => a.id === "li");
  await t.win.O01CONN.refresh();
  assert.deepEqual([li()?.live, li()?.state, t.win.O01CONN.live("linkedin")], [false, "off", false]);
  state = "connected";
  const again = screen(base(state, { "GET /api/screens/connect-signin?a=li": () => own(state)() }));
  await again.win.O01CONN.refresh();
  const on = again.win.O01CONN.accounts().find(a => a.id === "li");
  assert.deepEqual([on?.live, on?.state, on?.sample, again.win.O01CONN.live("linkedin")], [true, "ok", false, true]);
  const sample = screen(
    base("connected", { "GET /api/screens/connect-signin?a=li": own("connected", { sample: true }) })
  );
  await sample.win.O01CONN.refresh();
  assert.equal(sample.win.O01CONN.live("linkedin"), false, "a sample row is never a real connection");
});

/* the drawing of x.connections: a network account saved as connected for real, before any answer of the server */
const DRAWN = () => ({
  accounts: {
    li: { kind: "linkedin", state: "ok", real: true, paused: false, lim: [80, 150, 150], rules: {} },
    ol: { kind: "outlook", state: "off", real: false, lim: [0, 0, 0], rules: {} }
  },
  log: []
});
const failing: Answer = () => [500, { error: { code: "internal", message: "invented failure" } }];

test("the server's answer is authoritative: a stopped or not connected row is never live, whatever the drawing says; no answer falls back", async () => {
  for (const state of ["stopped", "not connected"]) {
    const t = screen(base(state), DRAWN());
    await t.win.O01CONN.refresh();
    assert.equal(t.win.O01CONN.live("linkedin"), false, state);
    assert.equal(t.win.O01CONN.accounts().find(a => a.id === "li")?.live, false, state);
  }
  const none = screen(base("stopped", { "GET /api/screens/connect-signin?a=li": failing }), DRAWN());
  await none.win.O01CONN.refresh();
  assert.equal(none.win.O01CONN.live("linkedin"), true, "with no answer at all the drawing is read, as before");
});

test("a failed read forgets the last answer, and polling never says Connected from it", async () => {
  let answer = own("stopped");
  const t = screen(
    base("stopped", {
      "GET /api/screens/connect-signin?a=li": () => answer(),
      "POST /api/actions/connect-connection": () => [
        200,
        {
          ok: true,
          changes: [
            {
              field: "signInLink",
              after: { url: "https://example.com/sign-in/invented", expiresAt: "2099-01-01T00:00:00Z" }
            }
          ]
        }
      ]
    })
  );
  await visit(t);
  await t.page.signIn();
  answer = failing;
  t.timers.shift()?.();
  await tick();
  await tick();
  assert.equal(
    t.win.O01CONN.accounts().find(a => a.id === "li")?.state,
    "off",
    "the stopped answer is not kept: the drawing is read"
  );
  assert.notEqual(stateOf(t), "Connected");
  assert.doesNotMatch(t.page.ME.msg?.t ?? "", /Connected\./);
  assert.equal(t.timers.length, 1, "the line is read again");
});

test("a failed first read is asked again: by refresh, and by Try again", async () => {
  let answer = failing;
  const t = screen(base("connected", { "GET /api/screens/connect-signin?a=li": () => answer() }));
  await t.win.O01CONN.refresh();
  assert.equal(t.win.O01CONN.live("linkedin"), false);
  answer = own("connected");
  await t.win.O01CONN.refresh();
  assert.equal(t.win.O01CONN.live("linkedin"), true);
  const u = screen(base("connected", { "GET /api/screens/connect-signin?a=li": () => answer() }));
  answer = failing;
  assert.equal(await visit(u), null);
  assert.equal(u.page.ME.failed, true);
  answer = own("connected");
  await u.page.loadMe();
  assert.equal(stateOf(u), "Connected");
  assert.equal(u.asked.filter(a => a.url.startsWith("/api/screens/connect-signin")).length, 2);
});

test("a sample row is never shown connected: no connected line, and Connect stays", async () => {
  const says = await visit(
    screen(base("connected", { "GET /api/screens/connect-signin?a=li": own("connected", { sample: true }) }))
  );
  assert.deepEqual([says?.state, says?.does], ["Sample", "Connect"]);
});

/** the page with these connectors, opened by an administrator or a member */
async function shows(cards: Card[], { admin = false, state = "connected", me = {} } = {}) {
  const t = screen(
    base(state, {
      "GET /api/v3/connections": () => [200, { cards, me: { admin } }],
      "GET /api/screens/connect-signin?a=li": own(state, me)
    })
  );
  await visit(t);
  return t;
}
const FAILED = {
  ...MESSAGING,
  kind: "crm",
  name: "invented-crm",
  label: "Invented CRM",
  state: "failed",
  reason: "APP_CRM_KEY is not set"
};

test("the messaging row follows the member's own network account: with none connected it says so", async () => {
  const off = await shows([MESSAGING], { state: "not connected" });
  assert.deepEqual(heard(off).never, ["The network messages: Not connected"]);
  assert.match(off.page.rowOf(off.page.cards()[0]).why, /Your own account is not connected yet/);
  assert.deepEqual(heard(await shows([MESSAGING])).connected, ["The network messages: Connected"]);
});

test("no own account is offered while no messaging service works: a teammate reads why, the administrator connects it first", async () => {
  const none: [Card[], object][] = [
    [[{ ...MESSAGING, sample: true }], {}],
    [[{ ...MESSAGING, sample: true }], { state: "connected" }] /* an account of before, while messages are practised */,
    [[{ ...MESSAGING, state: "waits for its key" }], {}] /* a service of the settings with no key yet */,
    [[], {}]
  ];
  for (const [cards, more] of none) {
    const seen = { state: "not connected", ...more },
      member = (await shows(cards, seen)).page.own(),
      admin = (await shows(cards, { ...seen, admin: true })).page.own();
    assert.ok(member && "waits" in member, JSON.stringify([cards, more]));
    assert.equal(admin, null);
  }
  const unready = await shows([MESSAGING], { state: "not connected", me: { ready: false } });
  assert.ok("waits" in (unready.page.own() ?? {}), "the server cannot start a sign-in");
});

test("the card names the service whose page the person signs in on", async () => {
  const said = await visit(await shows([MESSAGING], { state: "not connected" }));
  assert.match(said?.line ?? "", /You sign in on Invented messaging’s page/);
});

test("each connector is under one heading: to do, invented data, off, or working; a member gets no button they cannot use", async () => {
  const logos = { ...MESSAGING, kind: "company-logos", name: "site" },
    cards = [
      FAILED,
      { ...MESSAGING, sample: true, noAccount: true },
      { ...MESSAGING, kind: "email", name: "off", state: "switched off", can: [] },
      logos,
      { ...MESSAGING, kind: "sign-in", name: "local", can: [] }
    ],
    t = await shows(cards);
  assert.deepEqual(heard(t), {
    attention: ["Your CRM: Failed"],
    never: [],
    sample: ["The network messages: Sample data"],
    connected: ["Company logos: Connected", "Sign-in: Connected"],
    off: ["Email: Off"]
  });
  const buttons = (page: ReturnType<typeof screen>["page"]) => cards.map(c => page.rowOf(c).action);
  assert.deepEqual(buttons(t.page), ["", "", "", "", ""], "the CRM is the administrator's");
  const admin = await shows(cards, { admin: true });
  assert.deepEqual(
    buttons(admin.page),
    ["Try again", "Connect", "Connect", "Change", ""],
    "sign-in is set on the server"
  );
});

test("a people search an administrator connected reads Connected for everybody", async () => {
  const t = await shows([{ ...MESSAGING, kind: "people-search", name: "invented" }]);
  assert.deepEqual(heard(t).connected, ["People search: Connected"]);
});

test("a failed connector: the administrator reads the setting that is missing, a member does not", async () => {
  const why = async (admin: boolean) => (await shows([FAILED], { admin })).page.rowOf(FAILED).why;
  assert.match(await why(true), /APP_CRM_KEY is not set/);
  assert.equal(await why(false), "An administrator connects it.");
});

test("the parts of a Connect window keep their styles: the kit that draws them names them only as text", () => {
  const css = readFileSync(new URL("./connect-window.css", import.meta.url), "utf8"),
    bare = ["ck-card", "ck-close", "ck-keybox", "ck-key", "ck-last4", "ck-test", "ck-state", "ck-veil"].filter(
      part => !css.includes(`.${part}`)
    );
  assert.deepEqual(bare, []);
});
