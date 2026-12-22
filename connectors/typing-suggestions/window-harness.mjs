/* Tests only: renders a typing-suggestions Connect window with the real kit (public/app/_kit/connect-kit.js) in jsdom,
   as server/connectors/connect-kit.test.mjs does. The window's calls are answered from `answers` (path -> answer);
   nothing leaves the process.

   mountWindow(file, { state, answers, kind?, name? }) ->
     { text(), keyBoxes, typeKey(value), pressTest(), close(), calls: [[path, body]], urls: [url], done: [answer], doc } */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el, input } from "../../server/page-of.mjs";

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
  dom.window.fetch = async (url, init) => {
    urls.push(String(url));
    const p = String(url).split("/").pop() ?? "";
    calls.push([p, JSON.parse(String(init?.body))]);
    return Response.json(answers[p] ?? { state: "failed", reason: "no answer in the test" });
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
      input(doc, ".ck-key").value = v;
    },
    pressTest: async () => {
      el(doc, ".ck-test").click();
      for (let i = 0; i < 5; i++) await settle();
    },
    close: () => el(doc, ".ck-close").click()
  };
}
