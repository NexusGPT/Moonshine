/* What the buttons of Connections do: Test, Test all, Connect (the connector's own window,
   /connectors/<kind>/<name>/connect-window.js, in the frame of _kit/connect-kit.js) and Repair.
   A typed key is sent once to POST /api/v3/connections/<kind>/<name>/test and dropped: it is never kept in this page and
   never logged. */
import type { App } from "../../../../src/screen-types.ts";
import { CONN, type Card } from "../screen-connections.ts";
import { AppStore } from "../store.ts";
import { APPBRAND } from "../words.ts";

const { N, OFFLINE, OWN, API, cards, doc, keyOf, load, nameOf, ownOf, post, redraw, safeMsg, why } = CONN;
type Answer = { result?: string; reason?: string } | undefined;
type ConnectKit = {
  open(
    mod: unknown,
    opts: {
      kind: string;
      name: string;
      state: { state: string; last4: string | null };
      brand: unknown;
      done(a: Answer): void;
    }
  ): { close?(): void };
};
const lower = (c: Card) => c.kindWords || c.kind;
const at = (c: Card, file: string) => `${encodeURIComponent(c.kind)}/${encodeURIComponent(c.name)}/${file}`;

function log(c: Card, ev: string, t: string) {
  const D = doc();
  D.log = Array.isArray(D.log) ? D.log : [];
  D.log.unshift({ at: new Date().toISOString(), id: OWN[c.kind] || null, kind: c.kind, name: c.name, ev, t });
  D.log.length = Math.min(D.log.length, 400);
}
/* a passed test or Connect of an own account connects it; every test is one line of the log; saved in x.connections */
async function keepOwn(c: Card, ok: boolean, how: string) {
  const a = ownOf(c);
  if (a && ok) {
    if (a.state === "down") {
      delete a.reason;
      log(c, "repair", `Repaired: ${lower(c)}`);
    }
    a.state = "ok";
  }
  log(c, how, `${nameOf(c)} ${how === "connect" ? "connected" : "tested"}: ${ok ? "connected" : "failed"}`);
  if (OFFLINE) return;
  /* written at once: the screen says connected only once x.connections holds it */
  AppStore.save("x.connections");
  await AppStore.flush().catch((e: unknown) => console.info(`[app connections] save: ${e}`));
}

/** Tests a connector with the typed key, or with the key the server keeps when none is typed. */
export async function test(c: Card, key: string) {
  const k = keyOf(c);
  if (N.busy[k]) return;
  N.busy[k] = true;
  N.msg[k] = null;
  redraw();
  if (OFFLINE) {
    await new Promise(r => setTimeout(r, 300));
    N.busy[k] = false;
    N.msg[k] = { ok: false, t: "Sample: no server is asked, nothing was tested." };
    return redraw();
  }
  const r = await post(`${API}/${at(c, "test")}`, key ? { key } : {}),
    said = r.status === 200 ? r.j : null,
    ok = said?.state === "connected";
  N.busy[k] = false;
  if (said) await keepOwn(c, ok, "test");
  N.msg[k] = {
    ok,
    t: ok
      ? said?.last4
        ? `Connected. The kept key ends in ${said.last4}.`
        : "Connected."
      : said
        ? `Not connected: ${safeMsg(said.reason, "the test failed")}.`
        : r.status === 0
          ? `${APPBRAND.name}'s server does not answer. Check that it runs, then try again.`
          : why(r, "The test could not run here.")
  };
  return load();
}

export async function testAll(K: App) {
  if (N.all || !N.cards) return;
  const list = N.cards.filter(c => (c.can || []).includes("test"));
  if (!list.length) return K.toast("No connector of the settings has a test.");
  N.all = { done: 0, of: list.length };
  redraw();
  for (const c of list) {
    await test(c, "");
    N.all.done++;
    redraw();
  }
  const failed = cards().filter(c => c.state === "failed").length;
  N.all = null;
  K.toast(`${list.length} tested: ${failed ? `${failed} failed` : "all connected"}`);
  redraw();
}

/** _kit/connect-kit.js sets window.ConnectKit; it is read at the first Connect */
let kitRead: Promise<ConnectKit> | null = null;
const kit = () => {
  kitRead ??= new Promise((res, rej) => {
    const s = document.createElement("script"),
      no = () => rej(new Error("the window kit did not load"));
    s.src = "../_kit/connect-kit.js";
    s.onload = () => {
      const k: ConnectKit | undefined = Reflect.get(window, "ConnectKit");
      if (k) res(k);
      else no();
    };
    s.onerror = no;
    document.head.appendChild(s);
  });
  return kitRead;
};
/** Opens the connector's own window; `then` hears its answer once it is kept. */
export async function connect(c: Card, then?: (a: Answer) => void) {
  const k = keyOf(c);
  try {
    const ck = await kit(),
      mod = await import(/* @vite-ignore */ `/connectors/${at(c, "connect-window.js")}`);
    N.win = true;
    redraw();
    let frame: { close?(): void } | null = null;
    frame = ck.open(mod, {
      kind: c.kind,
      name: c.name,
      state: {
        state: c.state === "connected" || c.state === "failed" ? c.state : "not-connected",
        last4: c.last4 || null
      },
      brand: APPBRAND || {},
      async done(a) {
        N.win = false;
        /* a window that answered closes; its answer is kept for the person's own account */
        if (a && a.result !== "closed") frame?.close?.();
        if (a?.result === "connected") {
          await keepOwn(c, true, "connect");
          N.msg[k] = { ok: true, t: "Connected through its window." };
        } else if (a?.result === "failed") {
          await keepOwn(c, false, "connect");
          N.msg[k] = { ok: false, t: `Not connected: ${safeMsg(a.reason, "the window says it failed")}.` };
        }
        then?.(a);
        await load();
      }
    });
  } catch (e) {
    kitRead = null;
    N.win = false;
    N.msg[k] = { ok: false, t: "Its Connect window could not open here." };
    console.info(`[app connections] window: ${e}`);
    redraw();
  }
}

/** what waits while an own account is stopped */
export const WAITS: { [kind: string]: string[] } = {
  "messaging": ["Messages", "Replies"],
  "people-search": ["Searches"]
};
/* Repair, three steps: 1 connect again (the server's test of the account; when it fails, the connector's own window),
   2 the test runs by itself, 3 what waited runs now */
export const repairing = () => {
  const { repair } = N;
  return repair ? cards().find(c => keyOf(c) === repair.key) : undefined;
};
export function repair(c: Card | null) {
  N.repair = c && { key: keyOf(c), step: 1, res: null };
  redraw();
}
export async function repairNext() {
  const R = N.repair,
    c = repairing();
  if (!R || !c) return;
  if (R.step === 2) {
    if (R.res?.ok) R.step = 3;
    return redraw();
  }
  R.step = 2;
  R.res = null;
  redraw();
  await test(c, "");
  R.res =
    repairing()?.state === "connected"
      ? { ok: true, t: "Connected: the test passed." }
      : { ok: false, t: N.msg[R.key]?.t || "The test did not pass." };
  redraw();
}
/** The connector's own window, when the test failed: connected there, the test runs again. */
export function repairWindow() {
  const R = N.repair,
    c = repairing();
  if (R && c)
    connect(c, a => {
      if (a?.result !== "connected") return;
      R.step = 1;
      repairNext();
    });
}
