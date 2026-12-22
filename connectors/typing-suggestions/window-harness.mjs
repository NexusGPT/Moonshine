/* Tests only: renders a typing-suggestions Connect window with the real kit (public/app/_kit/connect-kit.js) in jsdom,
   as server/connectors/connect-kit.test.mjs does. The window's calls are answered from `answers` (path -> answer);
   nothing leaves the process.

   mountWindow(file, { state, answers, kind?, name? }) ->
     { text(), keyBoxes, typeKey(value), pressTest(), close(), calls: [[path, body]], urls: [url], done: [answer], doc } */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");

export async function mountWindow(
  /** @type {string} */ file,
  /** @type {{ state?: { state?: string, last4?: string }, answers?: { [name: string]: unknown }, kind?: string, name?: string }} */ {
    state = {},
    answers = {},
    kind = "typing-suggestions",
    name = path.basename(path.dirname(file))
  } = {}
) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  /** @type {[string, unknown][]} */
  const calls = [],
    /** @type {string[]} */
    urls = [],
    /** @type {unknown[]} */
    done = [];
  dom.window.fetch = async (/** @type {string} */ url, /** @type {{ body: string }} */ init) => {
    urls.push(url);
    const p = String(url).split("/").pop() ?? "";
    calls.push([p, JSON.parse(init.body)]);
    return { json: async () => answers[p] ?? { state: "failed", reason: "no answer in the test" } };
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(file).href);
  dom.window.ConnectKit.open(mod, {
    kind,
    name,
    state,
    brand: { colour: "#336699" },
    done: (/** @type {unknown} */ a) => done.push(a)
  });
  const doc = dom.window.document;
  const settle = () => new Promise(ok => setTimeout(ok, 0));
  return {
    doc,
    calls,
    urls,
    done,
    text: () => doc.body.textContent,
    keyBoxes: doc.querySelectorAll(".ck-key").length,
    typeKey: (/** @type {string} */ v) => {
      doc.querySelector(".ck-key").value = v;
    },
    pressTest: async () => {
      doc.querySelector(".ck-test").click();
      for (let i = 0; i < 5; i++) await settle();
    },
    close: () => doc.querySelector(".ck-close").click()
  };
}
