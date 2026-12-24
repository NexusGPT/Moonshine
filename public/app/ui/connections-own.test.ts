/* The Connections screen shows the signed-in member's own network account from its connection row, and Connect (or Sign in
   again) asks the sign-in action for a link and opens it, naming only the product: the server takes the member from the
   session. Invented data only.
   Run: node --test public/app/ui/connections-own.test.ts */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import { cardOf as serverCard } from "../../../server/app/usecases/connections/connector-keys.ts";
import { loadConnector } from "../../../server/connectors/registry.ts";
import { connectorChoices } from "./connector-pick.ts";
import { connectorGroups, isSample, partName, type Card } from "./connector-row.ts";
import type { WindowDeps } from "./connector-window.ts";
import { accountCard, messagingService } from "./own-account.ts";
import { safeWords } from "./safe-words.ts";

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
function screen(
  answers: { [address: string]: Answer },
  saved: Drawing | null = null,
  kept = new Map<string, string>()
) {
  const asked: { url: string; method: string; body: unknown }[] = [],
    opened: string[] = [],
    timers: (() => void)[] = [],
    steps: string[] = [],
    windows: { card: Card; deps: WindowDeps }[] = [];
  const fetch = async (url: string, init: { method?: string; body?: string } = {}) => {
    asked.push({ url, method: init.method || "GET", body: init.body ? JSON.parse(init.body) : undefined });
    const [status, body] = answers[`${init.method || "GET"} ${url}`]?.() ?? [
      404,
      { error: { code: "not-found", message: "no route" } }
    ];
    return { ok: status < 400, status, json: async () => body };
  };
  /* connector-pick.ts runs outside the fake page: it asks the same fake server */
  mock.method(globalThis, "fetch", fetch);
  const toasts: string[] = [];
  const win: Win = {
    APP: { redraw() {}, toast: (t: string) => toasts.push(t) },
    APPSERVICE: { networkHead: "The network", emailHead: "E-mail" },
    APPBRAND: { name: "The app" },
    accountCard,
    messagingService,
    signInNext: () => steps.push("kept"),
    offerSignIn: async () => steps.push("offered"),
    connectorChoices,
    connectorGroups,
    isSample,
    partName,
    openConnector: async (card: Card, deps: WindowDeps) => {
      windows.push({ card, deps });
    },
    windowKit: async () => ({ open: () => ({}) }),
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
  /** what the page shows: the Connections screen or another one, and a window over it */
  const at = { here: true, window: false, reloads: 0 };
  const element = () => ({ textContent: "", className: "", append() {}, setAttribute() {} });
  const document = {
    addEventListener() {},
    querySelectorAll: () => [],
    createElement: element,
    body: element(),
    querySelector: (sel: string) =>
      (sel === ".scr.v-o01-connections" && at.here) || (sel === "[data-ck-veil]" && at.window) ? {} : null
  };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-connections.ts")),
    vm.createContext({
      window: win,
      document,
      location: {
        reload() {
          at.reloads++;
        }
      },
      fetch,
      console,
      setTimeout: fn => timers.push(fn),
      clearTimeout() {},
      sessionStorage: {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => kept.set(k, v),
        removeItem: (k: string) => kept.delete(k)
      },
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
    win: { O01CONN, toasts },
    at,
    asked,
    opened,
    timers,
    steps,
    kept,
    windows,
    /* a click on the element whose data-* holds a value, as the page's one listener reads it */
    clickOn: (name: string, value: string) =>
      click?.({
        target: {
          closest: (sel: string) =>
            sel.startsWith("[data-cx-open]")
              ? { dataset: { [name]: value }, disabled: false, hasAttribute: () => false }
              : null
        }
      }),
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
        ready: true,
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
  assert.match(html, /Messages are sent from your account/);
  assert.doesNotMatch(html, /data-cx-me /);
});

test("no card while no messaging service signs anyone in: its button could not work. A teammate reads why", async () => {
  const none = own("not connected", { ready: false });
  const as = (admin: boolean) =>
    screen(
      base("not connected", {
        "GET /api/v3/connections": () => [200, { cards: [], me: { admin } }],
        "GET /api/screens/connect-signin?a=li": none
      })
    );
  const admin = await drawn(as(true));
  assert.doesNotMatch(admin, /data-cx-me/);
  assert.match(admin, /No connector is connected yet/, "the rest of the page is there");
  const member = await drawn(as(false));
  assert.match(member, /Your administrator hasn(’|')t connected messaging yet/);
  assert.doesNotMatch(member, /data-cx-me /);
});

test("the card names the service whose page the person signs in on", async () => {
  const at = async (card: object) =>
    drawn(
      screen(
        base("not connected", {
          "GET /api/v3/connections": () => [200, { cards: [card], me: { admin: true } }]
        })
      )
    );
  const real = { ...cardOf("messaging", "Messaging", "invented", "connected"), label: "Harbour: messages and email" };
  assert.match(await at(real), /You sign in on Harbour(’|'|&#39;)s page: this app never sees your password/);
  assert.match(await at({ ...real, sample: true }), /You sign in on the messaging service(’|'|&#39;)s page/);
});

test("messaging just connected: the sign-in is offered next, and also after the reload a new service needs", async () => {
  const cards = [cardOf("messaging", "Messaging", "practice", "connected", { noAccount: true })];
  const t = screen(
    base("not connected", { "GET /api/v3/connections": () => [200, { cards, me: { admin: true } }] }),
    NEVER_OPENED()
  );
  await drawn(t);
  t.steps.length = 0;
  t.clickOn("cxOpen", "messaging/practice");
  await tick();
  await tick();
  await t.windows[0].deps.answered({ result: "failed", changed: false, copy: false });
  assert.deepEqual(
    t.steps.filter(s => s === "kept"),
    [],
    "nothing connected"
  );
  t.steps.length = 0;
  await t.windows[0].deps.answered({ result: "connected", changed: false, copy: false });
  assert.deepEqual(t.steps, ["kept", "offered"]);
  t.steps.length = 0;
  await t.windows[0].deps.answered({ result: "connected", changed: true, copy: false });
  assert.deepEqual([t.steps, t.at.reloads], [["kept"], 1], "the page that loads next offers it");
  const next = screen(base("not connected"));
  await drawn(next);
  assert.deepEqual(next.steps, ["offered"]);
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
  assert.match(t.s.html(K), /Messages are sent from your account/);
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
  assert.match(u.s.html(K), /Messages are sent from your account/);
  assert.equal(u.asked.filter(a => a.url.startsWith("/api/screens/connect-signin")).length, 2);
});

test("a sample row is never shown connected: no connected line, and Connect stays", async () => {
  const html = await drawn(
    screen(base("connected", { "GET /api/screens/connect-signin?a=li": own("connected", { sample: true }) }))
  );
  assert.doesNotMatch(html, /Messages are sent from your account/);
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
  more: { noAccount?: boolean; sample?: boolean; can?: string[] } = {}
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
  assert.match(html, /aria-label="The network messages: Connected"/);
  assert.doesNotMatch(html, /Needs attention/);
  assert.doesNotMatch(html, /Your own account is not connected yet/);
  assert.match(html, /Connected <span class="o01cx-n">2</);
});

test("services on invented data have a place of their own, never under Connected", async () => {
  const sample = cardOf("crm", "Sample clients", "sample", "connected", { sample: true });
  const html = await drawn(screen(withCards([sample, cardOf("file-reading", "Built in", "builtin", "connected")])));
  assert.match(html, /Sample data <span class="o01cx-n">1</);
  assert.match(html, /Connected <span class="o01cx-n">1</);
  assert.match(html, /Connect your own to start working\./);
});

const SERVICES = "crm/sample people-search/sample messaging/dry-run file-reading/builtin ai-steps/canned email/off";
const NEW = SERVICES.split(" ").map(s => s.split("/"));
/** The words of the page of a new installation, its cards as the server makes them for each start. */
async function newInstallation(sampleChosen: boolean, admin: boolean) {
  const cards = await Promise.all(
    NEW.map(async ([kind, name]) =>
      serverCard(await loadConnector(kind, name), {}, { env: {}, can: ["test"], sampleChosen })
    )
  );
  const html = await drawn(
    screen(
      base("not connected", {
        "GET /api/v3/connections": () => [200, { cards, me: { admin } }],
        "GET /api/screens/connect-signin?a=li": own("not connected", { ready: false })
      })
    )
  );
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

test("a new installation on its own data: no word of the page speaks of a sample or of invented data", async () => {
  for (const admin of [true, false]) {
    const page = await newInstallation(false, admin);
    assert.match(page, /Not connected 4 /);
    assert.doesNotMatch(page, /sample|invented|practice|needs attention/i, admin ? "administrator" : "member");
    assert.equal(page.match(/An administrator connects it\./g)?.length ?? 0, admin ? 0 : 4);
    const agency = await newInstallation(true, admin);
    assert.match(agency, /Sample data 4 .*Connect your own to start working\..*Sample people search/);
  }
});

test("what is left to connect comes before what works; the history waits for something to tell", async () => {
  const cards = [
    cardOf("file-reading", "Built in", "builtin", "connected"),
    cardOf("email", "E-mail", "off", "switched off")
  ];
  const html = await drawn(screen(withCards(cards)));
  assert.ok(html.indexOf("Switched off <span") < html.indexOf("Connected <span"));
  assert.doesNotMatch(html, /id="o01cx-hist"/);
  const tested = { ...cards[0], testedAt: "2026-12-23T10:00:00Z" };
  assert.match(await drawn(screen(withCards([tested]))), /id="o01cx-hist"/);
});

test("a switched-off connector says Off, sits under Switched off, never under Needs attention or Connected, and offers a member no button", async () => {
  const t = screen(
    withCards([
      cardOf("email", "E-mail", "off", "switched off", { can: [] }),
      cardOf("typing-suggestions", "Typing suggestions", "off", "switched off", { can: [] })
    ])
  );
  const html = await drawn(t);
  assert.match(html, /aria-label="Email: Off"/);
  assert.match(html, /aria-label="Typing help: Off"/);
  assert.doesNotMatch(html, /Needs attention/);
  assert.match(html, /Connected <span class="o01cx-n">0</);
  assert.match(html, /Switched off <span class="o01cx-n">2</);
  assert.doesNotMatch(html, /data-cx-open=/);
});

test("a failed connector: the administrator reads the setting that is missing, a member does not", async () => {
  const reason = "no mail server: set connector_settings.email.smtp.host in the settings file";
  const card = { kind: "email", kindWords: "e-mail", name: "smtp", label: "Mail server", state: "failed", reason };
  const as = (admin: boolean) =>
    drawn(
      screen(
        base("not connected", {
          "GET /api/v3/connections": () => [200, { cards: [{ ...card, can: ["test"] }], me: { admin } }]
        })
      )
    );
  assert.match(await as(true), /no mail server: set connector_settings\.email\.smtp\.host/);
  const member = await as(false);
  assert.match(member, /no reason was given/);
  assert.doesNotMatch(member, /connector_settings/);
});

const CRM = { kind: "crm", name: "folio", label: "Folio", source: "typed", last4: "7f3a", can: ["test", "put-key"] };
const crmChoices: (sample: boolean) => Answer = sample => () => [
  200,
  {
    kinds: {
      crm: {
        current: "folio",
        file: "folio",
        options: [
          { name: "sample", label: "Invented clients and contacts", loads: true, idle: true, sample },
          { name: "folio", label: "Folio", loads: true, idle: false }
        ]
      }
    }
  }
];
const asAdmin = (state: string, more: { [address: string]: Answer } = {}) =>
  screen(
    base("not connected", {
      "GET /api/v3/connections": () => [200, { cards: [{ ...CRM, state }], me: { admin: true } }],
      "GET /api/v3/connections/choices": crmChoices(true),
      ...more
    })
  );

test("a click on a row opens its window, on the spot: nothing expands, and the page has no key box of its own", async () => {
  const t = asAdmin("connected");
  const before = await drawn(t);
  assert.doesNotMatch(before, /Paste the key|<select|<input|Use it|aria-expanded/);
  t.clickOn("cxOpen", "crm/folio");
  await tick();
  assert.deepEqual(
    t.windows.map(w => [w.card.name, w.deps.admin, w.deps.choices?.options.length, w.deps.leave?.words]),
    [["folio", true, 2, "You'll see invented clients and contacts again."]]
  );
  assert.equal(t.s.html(K), before);
});

test("Stop using it on a failed row says what comes back, and switches on the second click only", async () => {
  const t = asAdmin("failed", { "PUT /api/v3/connections/choice": () => [409, { error: { message: "no address" } }] });
  assert.match(await drawn(t), /data-cx-leave="crm"/);
  t.clickOn("cxLeave", "crm");
  assert.match(t.s.html(K), /You&#39;ll see invented clients and contacts again\./);
  assert.equal(t.asked.filter(a => a.method === "PUT").length, 0);
  t.clickOn("cxLeaveYes", "crm");
  await tick();
  await tick();
  assert.deepEqual(t.asked.find(a => a.method === "PUT")?.body, { kind: "crm", name: "sample" });
  assert.match(t.s.html(K), /no address/, "a refusal is said on the row");
});

test("Stop using it on your own data says what stops", async () => {
  const t = asAdmin("failed", { "GET /api/v3/connections/choices": crmChoices(false) });
  await drawn(t);
  t.clickOn("cxLeave", "crm");
  assert.match(t.s.html(K), /<p>Nothing more is copied until a CRM is connected again\.<\/p>/);
});

test("Copy now sits under the CRM's own row, and only once a CRM is connected", async () => {
  const { html } = await copyRow(copied("none"));
  assert.match(html, /data-cx-tile="crm\/folio"[\s\S]*data-cx-copy=/);
  assert.doesNotMatch((await copyRow(copied("none"), { state: "failed" })).html, /data-cx-copy=/);
  const invented = await copyRow(copied("none"), { sample: true });
  assert.doesNotMatch(invented.html, /data-cx-copy=/, "invented clients are not copied");
  const own = await copyRow(copied("none"), { state: "not connected", source: null });
  assert.doesNotMatch(own.html, /data-cx-copy=/, "nor is anything, before a CRM is connected");
});

test("Try again on the CRM's row tests from there: no window opens, and the row reads what the test found", async () => {
  let card: object = { ...CRM, state: "failed", code: "unavailable", reason: "invented" };
  const t = asAdmin("failed", {
    "GET /api/v3/connections": () => [200, { cards: [card], me: { admin: true } }],
    "POST /api/v3/connections/crm/folio/test": () => {
      card = { ...CRM, state: "connected", account: "Invented agency" };
      return [200, card];
    }
  });
  assert.match(await drawn(t), /data-cx-try="crm\/folio"/);
  t.clickOn("cxTry", "crm/folio");
  assert.match(t.s.html(K), /aria-label="Your CRM: Testing"/);
  for (let i = 0; i < 6; i++) await tick();
  assert.equal(t.windows.length, 0);
  assert.equal(t.asked.filter(a => a.method === "POST").length, 1);
  assert.match(t.s.html(K), /aria-label="Your CRM: Connected"[\s\S]*Invented agency/);
});

/** What the server says of the copy. */
const copied =
  (state: string, people = 0, more: object = {}): Answer =>
  () => [200, { available: true, copy: { state, people, at: "2026-12-24T10:00:00Z" }, ...more }];
/** The CRM's row once the state of its copy was read. */
async function copyRow(answer: Answer, card: object = {}, admin = true) {
  const cards = [{ ...CRM, state: "connected", testedAt: "2026-12-24T09:00:00Z", ...card }];
  const t = asAdmin("connected", {
    "GET /api/v3/connections": () => [200, { cards, me: { admin } }],
    "GET /api/v3/crm-sync": answer
  });
  await drawn(t);
  for (const run of t.timers.splice(0)) run();
  for (let i = 0; i < 4; i++) await tick();
  const html = t.s.html(K);
  return { ...t, html, chip: html.match(/aria-label="Your CRM: ([^"]*)"/)?.[1] };
}
const copyButton = (html: string) => html.match(/<button class="([^"]*)" data-cx-copy="(\w+)"[^>]*>([^<]*)</)?.slice(1);

test("a copy shows below the CRM's row, and leaves its chip alone: the key works", async () => {
  const black = "o01cx-btn pri";
  for (const [state, words, button] of [
    ["none", "", [black, "copy", "Copy now"]],
    ["whole", "Invented agency", ["o01cx-btn", "copy", "Copy now"]],
    ["partial", "Copied in part", [black, "copy", "Copy now"]],
    ["stopped", "The copy stopped.", [black, "copy", "Copy now"]]
  ] satisfies [string, string, string[]][]) {
    const r = await copyRow(copied(state, 12), { account: "Invented agency" });
    assert.equal(r.chip, "Connected", state);
    assert.equal(r.html.match(/data-copy-people>([^<]*)</)?.[1], words, state);
    assert.deepEqual(copyButton(r.html), button, state);
    assert.equal(/o01cx-cpt good/.test(r.html), state === "whole", `${state}: a check only over a whole copy`);
  }
  const running = await copyRow(copied("copying", 1240));
  assert.match(running.html, /o01cx-spin[\s\S]*1,240 people/);
  assert.equal(copyButton(running.html), undefined);
  assert.doesNotMatch(running.html, /Written|Failed \d/, "one figure, not a table of them");
});

test("a key refused during the copy: the row says it, and Reconnect opens the window on it", async () => {
  const r = await copyRow(copied("refused", 12), { account: "Invented agency" });
  assert.equal(r.chip, "Key refused");
  assert.match(r.html, /class="o01cx-btn pri" data-cx-open="crm\/folio"[^>]*>Reconnect</);
  assert.equal(copyButton(r.html), undefined, "one thing to do");
  assert.doesNotMatch(r.html, /tested: failed/, "no test failed: the History does not say one did");
  r.clickOn("cxOpen", "crm/folio");
  await tick();
  assert.deepEqual([r.windows[0].card.state, r.windows[0].card.code], ["failed", "refused"]);
  const member = await copyRow(copied("refused", 12), {}, false);
  assert.match(member.html, /An administrator connects it\./);
  assert.doesNotMatch(member.html, /Reconnect/);
});

test("a key that passed a test since the copy was refused works: what is left to do is to copy", async () => {
  const r = await copyRow(copied("refused", 12), { testedAt: "2026-12-24T11:00:00Z" });
  assert.equal(r.chip, "Connected");
  assert.match(r.html, /The copy stopped\./);
  assert.equal(copyButton(r.html)?.[2], "Copy now");
});

test("Copy now on the row starts the copy, and what it read of each list ends in the History", async () => {
  const last = { progress: { objects: { people: { read: 3, written: 2, failed: 1 } } } };
  const t = await copyRow(copied("partial", 3, { last }));
  assert.match(t.html, /Your CRM: copied in part/);
  t.clickOn("cxEv", "0");
  assert.match(t.s.html(K), /People: 3 read, 2 written, 1 failed\./);
  t.clickOn("cxCopy", "copy");
  await tick();
  assert.deepEqual(t.asked.find(a => a.method === "POST")?.url, "/api/v3/crm-sync/start");
});

/** The window of the CRM's row, once it was opened. */
async function crmWindow(started: Answer) {
  const t = asAdmin("connected", {
    "POST /api/v3/crm-sync/start": started,
    "GET /api/v3/crm-sync": copied("copying", 1240)
  });
  await drawn(t);
  t.clickOn("cxOpen", "crm/folio");
  await tick();
  await tick();
  t.asked.length = 0;
  t.timers.length = 0;
  return { ...t, answered: t.windows[0].deps.answered, posts: () => t.asked.filter(a => a.method === "POST") };
}
const STARTED: Answer = () => [200, { started: true, id: "run-invented" }];

test("Copy now in the window starts the copy here, and the row follows it; connected with no such press copies nothing", async () => {
  const t = await crmWindow(STARTED);
  await t.answered({ result: "connected", changed: false, copy: false });
  assert.deepEqual(t.posts(), []);
  assert.deepEqual(t.win.toasts, ["Your CRM: connected"]);
  await t.answered({ result: "connected", changed: false, copy: true });
  assert.deepEqual(
    t.posts().map(a => [a.url, a.body]),
    [["/api/v3/crm-sync/start", { kind: "manual" }]]
  );
  await tick();
  await tick();
  assert.match(t.s.html(K), /o01cx-spin[\s\S]*Copying[\s\S]*1,240 people/);
  assert.equal(t.win.toasts.length, 1, "the row says it, a toast would say it twice");
});

test("another CRM: the copy is started before the page is read again, and a start that was refused is not lost with it", async () => {
  const t = await crmWindow(STARTED);
  const reloads: number[] = [];
  const asked = t.asked.push.bind(t.asked);
  t.asked.push = (...more) => {
    reloads.push(t.at.reloads);
    return asked(...more);
  };
  await t.answered({ result: "connected", changed: true, copy: true });
  assert.equal(t.posts().length, 1);
  assert.deepEqual([reloads[0], t.at.reloads], [0, 1]);
  const refused = await crmWindow(() => [200, { started: false, reason: "not-connected" }]);
  await refused.answered({ result: "connected", changed: true, copy: true });
  assert.equal(refused.at.reloads, 1);
  assert.equal(refused.kept.size, 1);
});

test("a copy that did not start says so on the row, in words, also when the page was read again since", async () => {
  const t = await crmWindow(() => [200, { started: false, reason: "not-connected" }]);
  await t.answered({ result: "connected", changed: true, copy: true });
  assert.match(t.s.html(K), /The copy stopped\./);
  assert.doesNotMatch(t.s.html(K), /not-connected/, "a code word is for the program");
  const cards = [{ ...CRM, state: "connected" }];
  const again = screen(
    base("not connected", {
      "GET /api/v3/connections": () => [200, { cards, me: { admin: true } }],
      "GET /api/v3/crm-sync": copied("whole", 7)
    }),
    null,
    t.kept
  );
  await drawn(again);
  for (const run of again.timers.splice(0)) run();
  for (let i = 0; i < 4; i++) await tick();
  assert.match(again.s.html(K), /The copy stopped\./, "the last copy does not take its place");
});

/* one key of the agency serves everybody's people search: a member who never opened its window can search all the same */
const NEVER_OPENED = (): Drawing => ({
  accounts: { pd: { kind: "people", state: "off", real: true, lim: [200, 0, 0], rules: {} } },
  log: []
});

test("a people search an administrator connected reads Connected for everybody, not as an account each person must connect", async () => {
  const cards = [cardOf("people-search", "People search", "invented-search", "connected")];
  const html = await drawn(screen(withCards(cards), NEVER_OPENED()));
  assert.match(html, /aria-label="People search: Connected"/);
  assert.doesNotMatch(html, /Your own account is not connected yet/);
});

test("a service connected in place of the sample is one the hourly check reads from now on", async () => {
  const saved = NEVER_OPENED();
  const cards = [cardOf("people-search", "People search", "sample", "connected", { noAccount: true })];
  const t = screen(
    base("not connected", { "GET /api/v3/connections": () => [200, { cards, me: { admin: true } }] }),
    saved
  );
  await drawn(t);
  t.clickOn("cxOpen", "people-search/sample");
  await tick();
  await tick();
  assert.equal(t.windows.length, 1);
  await t.windows[0].deps.answered({ result: "connected", changed: true, copy: false });
  assert.equal(saved.accounts.pd.state, "ok");
});

test("a service that connects after its window was closed never reloads the page under another screen", async () => {
  const cards = [cardOf("people-search", "People search", "sample", "connected", { noAccount: true })];
  const t = screen(
    base("not connected", { "GET /api/v3/connections": () => [200, { cards, me: { admin: true } }] }),
    NEVER_OPENED()
  );
  await drawn(t);
  t.clickOn("cxOpen", "people-search/sample");
  await tick();
  await tick();
  t.at.here = false;
  await t.windows[0].deps.answered({ result: "connected", changed: true, copy: false });
  assert.equal(t.at.reloads, 0, "the person is on another screen, maybe typing");
  assert.deepEqual(t.win.toasts, ["People search: connected"]);
  t.at.here = true;
  t.timers.length = 0;
  await drawn(t);
  for (const run of t.timers) run();
  assert.equal(t.at.reloads, 1, "the names are read again when Connections is next on screen");
});

test("a service that connects late, under a second window, waits for that window to close", async () => {
  const cards = [cardOf("people-search", "People search", "sample", "connected", { noAccount: true })];
  const t = screen(
    base("not connected", { "GET /api/v3/connections": () => [200, { cards, me: { admin: true } }] }),
    NEVER_OPENED()
  );
  await drawn(t);
  t.clickOn("cxOpen", "people-search/sample");
  await tick();
  await tick();
  t.at.window = true;
  await t.windows[0].deps.answered({ result: "connected", changed: true, copy: false });
  assert.equal(t.at.reloads, 0, "a key may be half typed there");
  t.at.window = false;
  await t.windows[0].deps.answered({ result: "closed", changed: false, copy: false });
  assert.equal(t.at.reloads, 1);
});
