/* What a person's line says on the Sequences screen from their run in x.sequences: why the next step waits (held, the sequences job's
   own words, escaped) and who stopped them. Invented data only.
   Run: node --test public/app/ui/screen-sequences.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
function sequences(live = null) {
  const win = {
    APPSERVICE: { networkHead: "The network", network: "the network", networkCap: "The network", networkName: "network", email: "e-mail", emailHead: "E-mail", emailCap: "E-mail", emailName: "e-mail", live },
    APPWORDS: { KEY: { replied: "Replied", contacted: "Contacted" } }, APPBRAND: { name: "Moonshine" }, addEventListener() {},
  };
  vm.runInContext(fs.readFileSync(path.join(HERE, "screen-sequences.js"), "utf8"), vm.createContext({ window: win, document: { addEventListener() {} } }));
  return win.O01SEQ;
}
const K = { esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") };
const st = (run) => sequences().line(K, run)?.st ?? null;

test("a person whose next step waits shows why, in the job's words", () => {
  assert.equal(st({ steps: {}, held: "no value for {sector}" }), "Waiting: no value for {sector}");
  assert.equal(st({ steps: { 0: { dry: false } }, held: "waiting for the invitation to be accepted" }), "Waiting for the invitation to be accepted");
  assert.equal(st({ steps: {}, held: "the owner's own LinkedIn account is not connected" }), "Waiting: the owner's own LinkedIn account is not connected");
  assert.equal(st({ steps: {}, held: "could not check for a reply: <b>refused</b>" }), "Waiting: could not check for a reply: &lt;b&gt;refused&lt;/b&gt;", "written as text");
  assert.equal(st({ steps: { 0: { dry: true } } }), null, "nothing waits: the line of the step stays");
});

test("a person the job stopped on a reply shows they replied; one stopped on the screen shows it was you", () => {
  assert.equal(st({ steps: {}, stopped: "replied", held: "the person replied" }), "Stopped: they replied");
  assert.equal(st({ steps: {}, stopped: true }), "Stopped by you");
});

test("once people are added, step 1 is said to go in dry run only when the messaging connection sends dry runs", () => {
  assert.match(sequences(false).firstStep(), /in dry run\. Nothing is sent\./);
  for (const live of [true, null]) {
    const line = sequences(live).firstStep();
    assert.match(line, /^Queued: the next run sends step 1/, `live ${live}`);
    assert.doesNotMatch(line, /dry run/);
  }
});

test("a person's steps done say dry run only when every one of them was a dry run", () => {
  const s = { steps: [{ ch: "out", d: 0 }, { ch: "out", d: 4 }] }, Q = sequences(true);
  assert.equal(Q.done({ steps: { 0: { dry: true } } }, s, 1).st, "Step 1 done, dry run");
  assert.equal(Q.done({ steps: { 0: { dry: false } } }, s, 1).st, "Step 1 done");
  assert.equal(Q.done({ steps: { 0: { dry: false }, 1: { dry: false } } }, s, 2).st, "Every step done");
});
