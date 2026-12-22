/* The app's files are ES modules that main.js starts in order. Many tests run one of them against a fake window
   holding what it depends on, as they did when the files were classic scripts. This turns a module's text into a
   script for vm.runInContext with the same meaning: what the module imports is looked up on the context's
   `window` when it is used, what it exports is written to that window, `shared` is the window itself, and the
   script ends by calling the module's start(), as main.js does. */
import { readFileSync } from "node:fs";

/* dom.js asks what kind of element something is: a test gets the real helpers, not a name on its window. */
const DOM = readFileSync(new URL("../../public/app/ui/dom.js", import.meta.url), "utf8").replace(/^export /gm, "");
const DOM_IMPORT = /^import \{[^}]*\} from "[^"]*\/dom\.js";\n/m;

/** @param {string} source */
export function moduleAsScript(source) {
  if (!/^export function start\(\)/m.test(source)) return source; // a classic script (lists.js, a copied library) runs as it is
  /** @type {string[]} */
  const exported = [];
  /** @type {[string, string][]} */
  const renamed = [];
  /** @type {string[]} */
  const imported = [];
  const dom = DOM_IMPORT.test(source) ? DOM : "";
  let s = source
    .replace(DOM_IMPORT, "")
    .replace(/^import \{([^}]*)\} from "[^"]+";\n/gm, (_match, /** @type {string} */ names) => {
      imported.push(
        ...names
          .split(",")
          .map(n => n.trim())
          .filter(n => n && n !== "shared")
      );
      return "";
    });
  s = s.replace(/^export let ([^;]+);\n/gm, (_match, /** @type {string} */ names) => {
    exported.push(...names.split(",").map(n => n.trim()));
    return "";
  });
  s = s.replace(
    /^export \{ (\w+) as (\w+) \};\n/gm,
    (_match, /** @type {string} */ local, /** @type {string} */ name) => {
      renamed.push([local, name]);
      return "";
    }
  );
  s = s.replace(/^export function start\(\)/m, "function start()");
  s = s.replace(/^export function (\w+)\(/gm, (_match, /** @type {string} */ name) => {
    renamed.push([name, name]);
    return `function ${name}(`;
  });
  const own = [...imported, ...exported]
    .map(n => `if (!(${JSON.stringify(n)} in window)) window.${n} = undefined;`)
    .join("\n");
  // main.js reads ahead what a module reads with answerOf (read-ahead.js); here the test's own fake XMLHttpRequest answers it
  const readAhead = imported.includes("answerOf")
    ? 'if (window.answerOf === undefined) window.answerOf = url => { const x = new XMLHttpRequest(); x.open("GET", url, false); x.send(); return x; };\n'
    : "";
  const back = renamed.map(([local, name]) => `window.${name} = ${local};`).join("\n");
  return `if (!("shared" in window)) window.shared = window;\n${own}\nwith (window) {\n${readAhead}${dom}${s}\nstart();\n${back}\n}\n`;
}

/** The script of an app file at a path. */
export const scriptOf = (/** @type {string | URL} */ file) => moduleAsScript(readFileSync(file, "utf8"));

/** The names an app module imports or exports, from its text. */
export const importedNames = (/** @type {string} */ source) =>
  [...source.replace(DOM_IMPORT, "").matchAll(/^(?:import \{([^}]*)\} from "[^"]+"|export let ([^;]+));$/gm)].flatMap(
    m =>
      (m[1] ?? m[2])
        .split(",")
        .map(n => n.trim())
        .filter(n => n && n !== "shared")
  );

/** A piece cut from app modules (their texts given), run as moduleAsScript runs a whole file: each name they import is
    read on the context's window when used (undefined when the test did not put it there). */
export const withImports = (/** @type {string | string[]} */ sources, /** @type {string} */ code) =>
  `${[...new Set([sources].flat().flatMap(importedNames))]
    .map(n => `if (!(${JSON.stringify(n)} in window)) window.${n} = undefined;`)
    .join(
      "\n"
    )}\nif (!("shared" in window)) window.shared = window;\nwith (window) {\n${[sources].flat().some(s => DOM_IMPORT.test(s)) ? DOM : ""}${code}\n}\n`;
