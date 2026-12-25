/* The app's files are ES modules that main.ts starts in order. Many tests run one of them against a fake window
   holding what it depends on, as they did when the files were classic scripts. This turns a module's text into a
   script for vm.runInContext with the same meaning: what the module imports is looked up on the context's
   `window` when it is used, what it exports is written to that window, `shared` is the window itself, and the
   script ends by calling the module's start(), as main.ts does. */
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

/* dom.ts asks what kind of element something is, store-merge.ts merges two documents, live-screen.ts keeps an open window still,
   connect-part.ts opens a connect window and crm-copy-state.ts follows a copy: a test gets the real helpers, not a name on its
   window. What they import is on that window. */
const HELPER_IMPORT =
  /^import \{[^}]*\} from "[^"]*\/(dom|store-merge|live-screen|connect-part|crm-copy-state)\.ts";\n/gm;
const helpersOf = (source: string) =>
  [...new Set([...source.matchAll(HELPER_IMPORT)].map(m => m[1]))]
    .map(name =>
      stripTypeScriptTypes(readFileSync(new URL(`../../public/app/ui/${name}.ts`, import.meta.url), "utf8"))
        .replace(/^import .*\n/gm, "")
        .replace(/^export /gm, "")
    )
    .join("");

export function moduleAsScript(typed: string) {
  const source = stripTypeScriptTypes(typed);
  if (!/^export function start\(\)/m.test(source)) {
    /* a classic script (lists.ts, a copied library) runs as it is; a module of plain functions puts what it exports on the window */
    const names = [...source.matchAll(/^export (?:const|function) (\w+)/gm)].map(m => m[1]);
    if (!names.length) return source;
    return `(() => {\n${source.replace(/^export (?=const|function)/gm, "")}\nObject.assign(window, { ${names.join(", ")} });\n})();`;
  }
  const exported: string[] = [];
  const renamed: [string, string][] = [];
  const imported: string[] = [];
  let s = source
    .replace(HELPER_IMPORT, "")
    .replace(/^import \{([^}]*)\} from "[^"]+";\n/gm, (_match, names: string) => {
      imported.push(
        ...names
          .split(",")
          .map(n => n.trim())
          .filter(n => n && n !== "shared")
      );
      return "";
    });
  s = s.replace(/^export let ([^;]+);\n/gm, (_match, names: string) => {
    exported.push(...names.split(",").map(n => n.trim()));
    return "";
  });
  s = s.replace(/^export \{ (\w+) as (\w+) \};\n/gm, (_match, local: string, name: string) => {
    renamed.push([local, name]);
    return "";
  });
  s = s.replace(/^export function start\(\)/m, "function start()");
  s = s.replace(/^export function (\w+)\s*\(/gm, (_match, name: string) => {
    renamed.push([name, name]);
    return `function ${name}(`;
  });
  const own = [...imported, ...exported]
    .map(n => `if (!(${JSON.stringify(n)} in window)) window.${n} = undefined;`)
    .join("\n");
  // main.ts reads ahead what a module reads with answerOf (read-ahead.ts); here the test's own fake XMLHttpRequest answers it
  const readAhead = imported.includes("answerOf")
    ? 'if (window.answerOf === undefined) window.answerOf = url => { const x = new XMLHttpRequest(); x.open("GET", url, false); x.send(); return x; };\n'
    : "";
  const back = renamed.map(([local, name]) => `window.${name} = ${local};`).join("\n");
  return `if (!("shared" in window)) window.shared = window;\n${own}\nwith (window) {\n${readAhead}${helpersOf(source)}${s}\nstart();\n${back}\n}\n`;
}

/** The text of an app file without its types, spaced as before they were written: for a test that finds code by its text. */
export const untypedText = (file: string | URL) =>
  stripTypeScriptTypes(readFileSync(file, "utf8"))
    .replace(/(\S) {2,}(?=[=,()])/g, "$1 ")
    .replace(/(\w) +(?=[,)])/g, "$1");

/** The script of an app file at a path. */
export const scriptOf = (file: string | URL) => moduleAsScript(readFileSync(file, "utf8"));

/** The names an app module imports or exports, from its text. */
export const importedNames = (source: string) =>
  [
    ...source.replace(HELPER_IMPORT, "").matchAll(/^(?:import \{([^}]*)\} from "[^"]+"|export let ([^;]+));$/gm)
  ].flatMap(m =>
    (m[1] ?? m[2])
      .split(",")
      .map(n => n.trim())
      .filter(n => n && n !== "shared")
  );

/** A piece cut from app modules (their texts given, without types: untypedText), run as moduleAsScript runs a whole file: each name they import is
    read on the context's window when used (undefined when the test did not put it there). */
export const withImports = (sources: string | string[], code: string) =>
  `${[...new Set([sources].flat().flatMap(importedNames))]
    .map(n => `if (!(${JSON.stringify(n)} in window)) window.${n} = undefined;`)
    .join(
      "\n"
    )}\nif (!("shared" in window)) window.shared = window;\nwith (window) {\n${helpersOf([sources].flat().join("\n"))}${code}\n}\n`;
