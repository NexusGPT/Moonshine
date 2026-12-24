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
import { connectorPick } from "./connector-pick.ts";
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
    connectorPick,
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
        ...extra
      }
    }
  ];
const base: (state: string, more?: { [address: string]: Answer }) => { [address: string]: Answer } = (
  state,
  more = {}
) => ({
  "GET /api/v3/connections": () => [200, { cards: [], me: { admin: false } }],
  "GET /api/screens/connect-signin?a=li": own(state),
  ...more
});
/** the page opened and its answers read; what it says of the member's own account */
async function visit(t: ReturnType<typeof screen>) {
  t.page.open();
  for (let i = 0; i < 4; i++) await tick();
  return t.page.own();
}
/** the connectors under each heading, as a screen reader hears them */
function heard({ page }: ReturnType<typeof screen>) {
  const { attention, connected, off } = page.groups(),
    names = (list: typeof off) => list.map(c => `${page.nameOf(c)}: ${page.stateOf(c)[2]}`);
  return { attention: names(attention), connected: names(connected), off: names(off) };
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
  assert.equal(t.page.own()?.state, "Connected");
});

test("a server with no public address says so in plain words; a server not set up for sign-in says so too", async () => {
  const refusals: [{ code: string; message: string; field: string | null }, RegExp][] = [
    [{ code: "unavailable", message: "set APP_PUBLIC_URL", field: "origin" }, /no public address yet/],
    [
      { code: "unavailable", message: "the environment variable APP_UNIPILE_DSN is not set", field: null },
      /not set up on this server yet/
    ]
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
  assert.notEqual(t.page.own()?.state, "Connected");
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
  assert.equal(u.page.own()?.state, "Connected");
  assert.equal(u.asked.filter(a => a.url.startsWith("/api/screens/connect-signin")).length, 2);
});

test("a sample row is never shown connected: no connected line, and Connect stays", async () => {
  const says = await visit(
    screen(base("connected", { "GET /api/screens/connect-signin?a=li": own("connected", { sample: true }) }))
  );
  assert.deepEqual([says?.state, says?.does], ["Sample", "Connect"]);
});

test("the messaging card follows the member's own network account: its row connected, the card is not drawn as not connected", async () => {
  const card = {
    kind: "messaging",
    kindWords: "Messaging",
    name: "invented-messaging",
    label: "Invented messaging",
    state: "connected",
    source: null,
    last4: null,
    can: ["test"]
  };
  const answers = state =>
    base(state, { "GET /api/v3/connections": () => [200, { cards: [card], me: { admin: false } }] });
  const off = screen(answers("not connected"));
  await visit(off);
  assert.match(
    off.page.waits(off.page.groups().attention[0]),
    /Your own account is not connected yet/,
    "row not connected: the card says so, as before"
  );
  const on = screen(answers("connected"));
  await visit(on);
  assert.deepEqual(heard(on), { attention: [], connected: ["Messaging: Connected"], off: [] });
});

/* issue 1.4: the state of each card on a fresh install (sample people search, dry run, e-mail and typing help off) */
const cardOf = (
  kind: string,
  kindWords: string,
  name: string,
  state: string,
  more: { noAccount?: boolean; can?: string[] } = {}
) => ({
  kind,
  kindWords,
  name,
  label: `Invented ${name}`,
  state,
  source: null,
  last4: null,
  can: ["test"],
  ...more
});
const withCards = (cards: object[]) =>
  base("not connected", { "GET /api/v3/connections": () => [200, { cards, me: { admin: false } }] });

test("a connector with no account of its own (sample people search, dry run) says the server's state: connected, not under Needs attention", async () => {
  const t = screen(
    withCards([
      cardOf("people-search", "People search", "sample", "connected", { noAccount: true }),
      cardOf("messaging", "Messaging", "dry-run", "connected", { noAccount: true })
    ])
  );
  await visit(t);
  assert.deepEqual(heard(t), {
    attention: [],
    connected: ["People search: Connected", "Messaging: Connected"],
    off: []
  });
});

test("a switched-off connector says Off, sits under Switched off, never under Needs attention or Connected", async () => {
  const t = screen(
    withCards([
      cardOf("email", "E-mail", "off", "switched off", { can: [] }),
      cardOf("typing-suggestions", "Typing suggestions", "off", "switched off", { can: [] })
    ])
  );
  await visit(t);
  assert.deepEqual(heard(t), { attention: [], connected: [], off: ["E-mail: Off", "Typing suggestions: Off"] });
});

test("the parts of a Connect window keep their styles: the kit that draws them names them only as text", () => {
  const css = readFileSync(new URL("./connections/connections.css", import.meta.url), "utf8"),
    bare = ["ck-card", "ck-close", "ck-keybox", "ck-key", "ck-last4", "ck-test", "ck-state", "ck-veil"].filter(
      part => !css.includes(`.${part}`)
    );
  assert.deepEqual(bare, []);
});
