/* How store.js reads a stored document that lacks a part or holds one of another kind: the sound part is kept, the rest is left out and
   the document's key is named, so no screen meets a value it cannot draw. No browser: store.js run in its own context over a stand-in
   for the start read. Invented records only.
   Run: node --test public/app/ui/store-read.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

const SRC = scriptOf(path.join(path.dirname(fileURLToPath(import.meta.url)), "store.js"));
const NEED = { uid: "need-1", need: "Data engineer", client: "Brivane Group", people: [] };

/** The page's store after a start read that answered these documents. */
function storeOver(docs: { [key: string]: unknown }) {
  const ctx = {
    console: { ...console, warn() {}, info() {}, error() {} },
    URLSearchParams,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { search: "" },
    document: { body: null, addEventListener() {}, getElementById: () => null },
    setTimeout: () => 0,
    clearTimeout() {},
    addEventListener() {},
    XMLHttpRequest: class {
      status = 0;
      responseText = "";
      open() {}
      send() {
        this.status = 200;
        this.responseText = JSON.stringify({
          status: 200,
          docs,
          at: {},
          me: { userId: "u-1", email: "a@agency.example" }
        });
      }
    }
  };
  const page = Object.assign(ctx, { window: ctx, AppStore: undefined });
  vm.createContext(page);
  vm.runInContext(SRC, page);
  return vm.runInContext("AppStore", page);
}
/* values of the page's context carry that context's prototypes: compared as JSON */
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

test("a stored list keeps only its records, and the key is named", () => {
  const S = storeOver({ "x.needs": { v: "1.2", d: [42, null, "x", NEED] } });
  assert.deepEqual(plain(S.get("x.needs", [], "1.2")), [NEED]);
  assert.deepEqual(plain(S.unreadable()), ["x.needs"]);
});

test("a document of another kind than the page reads gives the page's own start value, and the key is named", () => {
  const S = storeOver({ "x.tasks": { v: "1.2", d: "nonsense" }, "ui.home": "nonsense" });
  assert.deepEqual(plain(S.get("x.tasks", [], "1.2")), []);
  assert.deepEqual(plain(S.get("ui.home", { open: [] })), { open: [] });
  assert.deepEqual(plain(S.unreadable()), ["x.tasks", "ui.home"]);
});

test("a sound document is read as stored, a missing part comes from the start value, and no key is named", () => {
  const S = storeOver({ "x.needs": { v: "1.2", d: [NEED] }, "ui.home": { v: 1, d: { open: ["a"] } } });
  assert.deepEqual(plain(S.get("x.needs", [], "1.2")), [NEED]);
  assert.deepEqual(plain(S.get("ui.home", { open: [], tab: "all" })), { open: ["a"], tab: "all" });
  assert.deepEqual(plain(S.unreadable()), []);
});

test("listOf: a value that is not a list is read as none; a list keeps the items the screen accepts", () => {
  const S = storeOver({});
  assert.equal(S.listOf(3, "x.searches", Array.isArray).length, 0);
  assert.deepEqual(plain(S.listOf([[1, 2], null, "x"], "x.searches", Array.isArray)), [[1, 2]]);
});
