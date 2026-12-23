/* The Connections screen shows the signed-in member's own network account from its connection row, and Connect (or Sign in
   again) asks the sign-in action for a link and opens it, naming only the product: the server takes the member from the
   session. Invented data only.
   Run: node --test public/app/ui/connections-own.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import { connectorPick } from "./connector-pick.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const K = { esc, ic: () => "", kbd: () => "", toast() {} };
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
  SCREENS?: { [id: string]: { mount(root: object, k: typeof K): void; html(k: typeof K): string } };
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
  const { SCREENS, O01CONN } = win;
  assert.ok(SCREENS && O01CONN);
  const s = SCREENS["o01-connections"];
  let click: ((e: object) => void) | undefined;
  s.mount(
    {
      addEventListener: (type, fn) => {
        if (type === "click") click = click || fn;
      },
      querySelector: () => null
    },
    K
  );
  return {
    s,
    win: { O01CONN },
    asked,
    opened,
    timers,
    press: (attr = "[data-cx-me]") => click?.({ target: { closest: sel => (sel.startsWith(attr) ? {} : null) } })
  };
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
async function drawn(t) {
  t.s.html(K);
  await tick();
  t.s.html(K);
  await tick();
  await tick();
  return t.s.html(K);
}

test("the member's own account: not connected shows Connect, stopped shows Sign in again, connected shows no button", async () => {
  let html = await drawn(screen(base("not connected")));
  assert.match(html, /Your The network account/);
  assert.match(html, /Not connected/);
  assert.match(html, /data-cx-me [^>]*>Connect</);
  html = await drawn(screen(base("stopped")));
  assert.match(html, /Needs signing in again/);
  assert.match(html, />Sign in again</);
  html = await drawn(screen(base("connected")));
  assert.match(html, /Your own account is connected/);
  assert.doesNotMatch(html, /data-cx-me /);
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
  await drawn(t);
  await t.press();
  const sent = t.asked.find(a => a.method === "POST");
  assert.ok(sent);
  assert.deepEqual(
    [sent.url, sent.body],
    ["/api/actions/connect-connection", { product: "LinkedIn" }],
    "the page never names a member"
  );
  assert.deepEqual(t.opened, ["https://example.com/sign-in/invented"]);
  assert.match(t.s.html(K), /Finish signing in/);
  state = "connected";
  t.timers.shift()?.();
  await tick();
  await tick();
  assert.match(t.s.html(K), /Your own account is connected/);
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
    await drawn(t);
    await t.press();
    const html = t.s.html(K);
    assert.match(html, words);
    assert.doesNotMatch(html, /APP_/, "a setting's name never shows");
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
  await drawn(t);
  await t.press();
  answer = failing;
  t.timers.shift()?.();
  await tick();
  await tick();
  assert.equal(
    t.win.O01CONN.accounts().find(a => a.id === "li")?.state,
    "off",
    "the stopped answer is not kept: the drawing is read"
  );
  assert.doesNotMatch(t.s.html(K), /Connected\.|Your own account is connected/);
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
  assert.match(await drawn(u), /data-cx-me-again/);
  answer = own("connected");
  await u.press("[data-cx-me-again]");
  assert.match(u.s.html(K), /Your own account is connected/);
  assert.equal(u.asked.filter(a => a.url.startsWith("/api/screens/connect-signin")).length, 2);
});

test("a sample row is never shown connected: no connected line, and Connect stays", async () => {
  const html = await drawn(
    screen(base("connected", { "GET /api/screens/connect-signin?a=li": own("connected", { sample: true }) }))
  );
  assert.doesNotMatch(html, /Your own account is connected/);
  assert.match(html, />Sample</);
  assert.match(html, /data-cx-me [^>]*>Connect</);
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
  const off = await drawn(screen(answers("not connected")));
  assert.match(off, /Your own account is not connected yet/, "row not connected: the card says so, as before");
  const on = await drawn(screen(answers("connected")));
  assert.doesNotMatch(on, /Your own account is not connected yet/);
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
  const html = await drawn(
    screen(
      withCards([
        cardOf("people-search", "People search", "sample", "connected", { noAccount: true }),
        cardOf("messaging", "Messaging", "dry-run", "connected", { noAccount: true })
      ])
    )
  );
  assert.match(html, /aria-label="People search: Connected"/);
  assert.match(html, /aria-label="Messaging: Connected"/);
  assert.doesNotMatch(html, /Needs attention/);
  assert.doesNotMatch(html, /Your own account is not connected yet/);
  assert.match(html, /Connected <span class="o01cx-n">2</);
});

test("a switched-off connector says Off, sits under Switched off, never under Needs attention or Connected, and offers no key box", async () => {
  const t = screen(
    withCards([
      cardOf("email", "E-mail", "off", "switched off", { can: [] }),
      cardOf("typing-suggestions", "Typing suggestions", "off", "switched off", { can: [] })
    ])
  );
  const html = await drawn(t);
  assert.match(html, /aria-label="E-mail: Off"/);
  assert.match(html, /aria-label="Typing suggestions: Off"/);
  assert.doesNotMatch(html, /Needs attention/);
  assert.match(html, /Connected <span class="o01cx-n">0</);
  assert.match(html, /Switched off <span class="o01cx-n">2</);
  assert.doesNotMatch(html, /data-cx-key=/);
});
