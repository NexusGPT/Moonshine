/* Lets a test import a screen's .tsx file and draw it: Node runs .ts as it is and knows neither .tsx nor .css. Import this file
   first, then the screen with `await import(...)`, so that the hook and the page are there when the screen loads. */
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import ts from "typescript";

registerHooks({
  load(url, context, next) {
    if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
    if (!url.endsWith(".tsx")) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
    });
    return { format: "module", source: outputText, shortCircuit: true };
  }
});

/** An empty page under the test: what a browser gives a screen and Node does not have. */
export function emptyPage() {
  const { window } = new JSDOM(`<!doctype html><body><div id="view"></div></body>`, {
    url: "http://localhost/",
    pretendToBeVisual: true
  });
  const put = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  for (const name of Object.getOwnPropertyNames(window))
    if (!(name in globalThis)) put(name, Reflect.get(window, name));
  /* jsdom loads no font and matches no media query */
  put("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
  Object.defineProperty(window.document, "fonts", { value: { load: async () => [], ready: Promise.resolve() } });
  put("window", window);
  put("navigator", window.navigator);
  return window;
}
