/* What the buttons of Connections do: Test all, Connect (the connector's own window, ../connector-window.ts), Stop using it, and
   the person's own sign-in once messaging works. A key is typed in the connector's window only: it is never kept in this
   page and never logged. */
import type { App } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { openConnector, windowKit } from "../connector-window.ts";
import { messagingService, offerSignIn, signInNext } from "../own-account.ts";
import { CONN, type Card } from "../screen-connections.ts";
import { AppStore } from "../store.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";

const {
  N,
  ME,
  CHOICES,
  OFFLINE,
  OWN,
  API,
  cards,
  doc,
  keyOf,
  load,
  loadMe,
  nameOf,
  ownOf,
  post,
  redraw,
  safeMsg,
  why
} = CONN;
const at = (kind: string, name: string, file: string) =>
  `${encodeURIComponent(kind)}/${encodeURIComponent(name)}/${file}`;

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
      log(c, "repair", `Repaired: ${nameOf(c)}`);
    }
    a.state = "ok";
  }
  log(c, how, `${nameOf(c)} ${how === "connect" ? "connected" : "tested"}: ${ok ? "connected" : "failed"}`);
  if (OFFLINE) return;
  /* written at once: the screen says connected only once x.connections holds it */
  AppStore.save("x.connections");
  await AppStore.flush().catch((e: unknown) => console.info(`[app connections] save: ${e}`));
}

/** A test of the key the server keeps; the row says how it went by its own state. */
async function test(c: Card) {
  const k = keyOf(c);
  if (N.busy[k]) return;
  N.busy[k] = true;
  N.says[k] = "";
  redraw();
  if (OFFLINE) {
    await new Promise(r => setTimeout(r, 300));
    N.busy[k] = false;
    N.says[k] = "Sample: no server is asked, nothing was tested.";
    return redraw();
  }
  const r = await post(`${API}/${at(c.kind, c.name, "test")}`);
  N.busy[k] = false;
  if (r.status === 200 && r.j) await keepOwn(c, r.j.state === "connected", "test");
  else
    N.says[k] =
      r.status === 0
        ? `${APPBRAND.name}'s server does not answer. Check that it runs, then try again.`
        : why(r, "The test could not run here.");
  return load();
}

export async function testAll(K: App) {
  if (N.all || !N.cards) return;
  const list = N.cards.filter(c => (c.can || []).includes("test"));
  if (!list.length) return K.toast("No connector of the settings has a test.");
  N.all = { done: 0, of: list.length };
  redraw();
  for (const c of list) {
    await test(c);
    N.all.done++;
    redraw();
  }
  const failed = cards().filter(c => c.state === "failed").length;
  N.all = null;
  K.toast(`${list.length} tested: ${failed ? `${failed} failed` : "all connected"}`);
  redraw();
}

/** Another service changes the names, the sample line and the people shown too, so the page is read again: at once, or when the
    person is back here with no window open, for they may be typing. */
export function readAgain() {
  if (!N.stale || document.body.dataset.cur !== "o01-connections" || document.querySelector("[data-ck-veil]"))
    return false;
  N.stale = false;
  location.reload();
  return true;
}
/** Messaging was connected just now: the person's own sign-in comes next. */
export const nextStep = () =>
  offerSignIn({
    kit: windowKit,
    me: () => loadMe().then(() => ME.d),
    network: APPSERVICE.networkHead,
    service: messagingService(cards()),
    signIn: CONN.signIn
  });
/** Opens the connector's own window. Connected changes the row there and then. */
export async function connect(c: Card) {
  const k = keyOf(c),
    words = CHOICES.leave(c.kind);
  N.says[k] = "";
  const answered = async (a: { result: string; changed: boolean }) => {
    const connected = a.result === "connected";
    /* another service took the place of c, which may be a sample with no account of its own */
    if (connected) await keepOwn(a.changed ? { ...c, noAccount: false } : c, true, "connect");
    if (connected && c.kind === "messaging") signInNext();
    N.stale ||= a.changed;
    if (readAgain()) return;
    if (connected) APP.toast(`${nameOf(c)}: connected`);
    if (a.result === "unopened") N.says[k] = "Its window could not open here. Try again.";
    await load();
    if (a.result !== "failed" && c.kind === "messaging") await nextStep();
    const row = document.querySelector(`[data-cx-open="${CSS.escape(k)}"]`);
    if (row instanceof HTMLElement && !document.querySelector("[data-ck-veil]")) row.focus();
  };
  try {
    await openConnector(c, {
      kit: windowKit,
      load: (kind, name) => import(/* @vite-ignore */ `/connectors/${at(kind, name, "connect-window.js")}`),
      brand: APPBRAND || {},
      admin: !!N.me?.admin,
      choices: CHOICES.of(c.kind),
      leave: words ? { words, go: () => CHOICES.stop(c.kind) } : null,
      say: safeMsg,
      answered
    });
  } catch (e) {
    console.info(`[app connections] window: ${e}`);
    await answered({ result: "unopened", changed: false });
  }
}

/** "Stop using it" on a row: its words show, with the button that does it; null puts them away. */
export function leave(kind: string | null) {
  N.leaving = kind ? { kind, problem: "" } : null;
  redraw();
}
export async function stopUsing(kind: string) {
  const problem = await CHOICES.stop(kind);
  if (!problem) return;
  N.leaving = { kind, problem };
  redraw();
}
