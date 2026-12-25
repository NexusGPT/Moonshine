/* The window that offers a member's own sign-in right after the messaging service was connected (public/app/ui/own-account.ts),
   with the real kit. Invented data only. Run: node --test public/app/ui/own-account.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { accountSaid, offerSignIn, signInNext, type MeData } from "./own-account.ts";

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../_kit/connect-kit.js");
const NOT_YET: MeData = { state: "not connected", ready: true };

async function offered(me: MeData | null, { connected = true, here = true } = {}) {
  const dom = new JSDOM(
    `<!doctype html><body><div class="scr ${here ? "v-o01-connections" : "v-o01-home"}"></div></body>`,
    {
      runScripts: "outside-only",
      url: "http://localhost/"
    }
  );
  dom.window.eval(readFileSync(KIT, "utf8"));
  const before = { document: globalThis.document, sessionStorage: globalThis.sessionStorage };
  Object.defineProperty(globalThis, "document", { value: dom.window.document, configurable: true, writable: true });
  Object.defineProperty(globalThis, "sessionStorage", {
    value: dom.window.sessionStorage,
    configurable: true,
    writable: true
  });
  let signs = 0;
  const offer = () =>
    offerSignIn({
      kit: async () => dom.window.ConnectKit,
      me: async () => me,
      network: "Harbour",
      service: "Pier",
      signIn: () => signs++
    });
  if (connected) signInNext();
  await offer();
  const doc = dom.window.document;
  return {
    doc,
    offer,
    signs: () => signs,
    words: () => doc.querySelector(".ck-card")?.textContent ?? "",
    press: (text: string) => {
      const b = [...doc.querySelectorAll("button")].find(x => x.textContent === text);
      assert.ok(b, `${text} is there`);
      b.click();
    },
    restore: () => {
      for (const [name, value] of Object.entries(before))
        Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    }
  };
}

test("messaging just connected: the window says so and offers the person's own sign-in, ready under Enter", async () => {
  const w = await offered(NOT_YET);
  try {
    assert.match(w.words(), /Pier is connected for your team/);
    assert.match(w.words(), /Now sign in to your own Harbour account to send messages/);
    assert.equal(w.doc.activeElement?.textContent, "Sign in to Harbour");
    w.press("Sign in to Harbour");
    assert.deepEqual([w.signs(), w.words()], [1, ""], "the page behind follows the sign-in");
  } finally {
    w.restore();
  }
});

test("Later closes it, and it is offered once: the card on the page waits", async () => {
  const w = await offered(NOT_YET);
  try {
    w.press("Later");
    assert.deepEqual([w.signs(), w.words()], [0, ""]);
    await w.offer();
    assert.equal(w.words(), "");
  } finally {
    w.restore();
  }
});

test("nothing is offered when nothing was just connected, when the account works already, or when no sign-in can start", async () => {
  for (const [me, more] of [
    [NOT_YET, { connected: false }],
    [NOT_YET, { here: false }],
    [{ state: "connected", ready: true }, {}],
    [{ state: "not connected", ready: false }, {}],
    [null, {}]
  ] satisfies [MeData | null, object][]) {
    const w = await offered(me, more);
    try {
      assert.equal(w.words(), "", JSON.stringify([me, more]));
    } finally {
      w.restore();
    }
  }
});

test("an account the network asked to slow down says so and when it goes on; once the time is past it is an ordinary one", () => {
  const view = {
      admin: true,
      when: () => "28 Dec 09:00",
      cards: [
        {
          kind: "messaging",
          name: "pier",
          label: "Pier",
          sample: false,
          state: "connected",
          source: null,
          last4: null,
          can: []
        }
      ]
    },
    me = (restsUntil: string | null) =>
      accountSaid({ state: "connected", ready: true, product: "Harbour", restsUntil }, view);
  assert.deepEqual(me(new Date(Date.now() + 3_600_000).toISOString()), {
    tone: "warning",
    state: "Resting",
    line: "Harbour asked this account to slow down. Sending goes on by itself from 28 Dec 09:00: nothing to do.",
    does: ""
  });
  for (const past of [null, new Date(Date.now() - 1000).toISOString()])
    assert.deepEqual(me(past), {
      tone: "success",
      state: "Connected",
      line: "Messages are sent from your account.",
      does: ""
    });
});
