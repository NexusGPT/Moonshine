/* Tests only: renders a typing-suggestions Connect window with the real kit (public/app/_kit/connect-kit.js) in jsdom,
   as server/connectors/connect-kit.test.ts does. The window's calls are answered from `answers` (path -> answer, or a function of the body);
   nothing leaves the process.

   mountWindow(file, { state, answers, kind?, name? }) ->
     { text(), keyBoxes, typeKey(value), type({ field: value }), press(words), pressTest(), close(), calls: [[path, body]], urls: [url], done: [answer], doc } */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el, input } from "../../server/page-of.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");

export async function mountWindow(
  file: string,
  {
    state = {},
    answers = {},
    kind = "typing-suggestions",
    name = path.basename(path.dirname(file))
  }: {
    state?: { state?: string; last4?: string; account?: string; reason?: string };
    answers?: { [name: string]: unknown };
    kind?: string;
    name?: string;
  } = {}
) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: [string, unknown][] = [],
    urls: string[] = [],
    done: unknown[] = [];
  dom.window.fetch = async (url, init) => {
    urls.push(String(url));
    const p = String(url).split("/").pop() ?? "";
    calls.push([p, JSON.parse(String(init?.body))]);
    const a = answers[p];
    return Response.json(
      (typeof a === "function" ? a(calls.at(-1)?.[1]) : a) ?? { state: "failed", reason: "no answer in the test" }
    );
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(file).href);
  dom.window.ConnectKit.open(mod, {
    kind,
    name,
    state,
    brand: { colour: "#336699" },
    done: (a: object) => done.push({ ...a })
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
    typeKey: (v: string) => {
      input(doc, ".ck-key").value = v;
    },
    /* a window of several boxes: each value in the box of its name */
    type: (values: { [field: string]: string }) => {
      for (const [field, v] of Object.entries(values)) input(doc, `[data-ck-field="${field}"]`).value = v;
    },
    /* a button or a link of the window, by its words */
    press: async (words: string) => {
      const b = [...doc.querySelectorAll<HTMLElement>(".ck-card button")].find(n => n.textContent === words);
      if (!b) throw new Error(`the window draws no ${words} button`);
      b.click();
      for (let i = 0; i < 5; i++) await settle();
    },
    pressTest: async () => {
      el(doc, ".ck-test").click();
      for (let i = 0; i < 5; i++) await settle();
    },
    close: () => el(doc, ".ck-close").click()
  };
}
