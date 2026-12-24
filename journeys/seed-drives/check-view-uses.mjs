// In real mode window.moonshine.O01X hides the sample records a
// store kept (data.ts, hideList): X.needs, X.tasks, X.searches and X.crm keep each record at its place and read a hidden place as an empty slot,
// so their .length is the number of PLACES, not of records that show. A count or a yes/no must read X.count(list).
// This check lists every `.length` on those four lists (on X, X0, XX, data(K), window.moonshine.O01X, and on a name a file sets to one of them) in
// public/app/ui, and fails on each one that is not in the allowed list below (one line per allowed use, with its reason).
// It reads EVERY .js file of public/app/ui (the new search screen's files included), not a fixed list.
// UI=<folder> checks another copy of public/app/ui (used to see it red on an older copy).
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)),
  UI = path.resolve(process.env.UI || path.join(here, "../../public/app/ui"));
/* allowed: [file, a piece of the line, the reason] */
const ALLOWED = [
  [
    "needs-list.ts",
    "i = X.needs.length",
    "the place of a new record (it goes after every stored place, hidden ones included)"
  ],
  [
    "newneed/create.ts",
    "i = X.needs.length",
    "the place of a new record (it goes after every stored place, hidden ones included)"
  ],
  [
    "newneed/create.ts",
    "at = draft < 0 ? X.searches.length : draft",
    "the place of a new record (it goes after every stored place, hidden ones included)"
  ],
  [
    "newneed/state.ts",
    "X.searches[at < 0 ? X.searches.length : at] =",
    "the place of a new record (it goes after every stored place, hidden ones included)"
  ],
  ["search/sentence.ts", "return di >= 0 ? di : X.searches.length - 1;", "the place of the search just pushed"],
  ["searches/moves.ts", "x.at === X.searches.length - 1", "the place of the search just pushed"],
  [
    "dash/dashboard.tsx",
    "{X.needs.length} open",
    "the Dashboard's own X: its needs are already filtered, so none is hidden"
  ],
  [
    "dash/tiles.tsx",
    "active = X.needs.length - paused",
    "the Dashboard's own X: its needs are already filtered, so none is hidden"
  ],
  [
    "dash/tiles.tsx",
    "plus(X.needs.length,",
    "the Dashboard's own X: its needs are already filtered, so none is hidden"
  ],
  [
    "dash/tiles.tsx",
    "<Count n={X.needs.length}",
    "the Dashboard's own X: its needs are already filtered, so none is hidden"
  ],
  [
    "screen-dash.ts",
    "D.closed = all.length - X.needs.length",
    "the Dashboard's own X: its needs are already filtered, so none is hidden"
  ]
];
const LISTS = "needs|tasks|searches|crm",
  ROOT = String.raw`(?:\bX0?|\bXX|data\(K\)|window\.O01X)`;
let bad = 0,
  n = 0;
const found = [];
for (const f of fs
  .readdirSync(UI, { recursive: true })
  .filter(f => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))
  .sort()) {
  const src = fs.readFileSync(path.join(UI, f), "utf8"),
    lines = src.split("\n");
  /* the names a file sets to one of the four lists: `const N = X.needs`, `needs = X.needs;`. A name is such an alias from the line that sets it
     to one of the lists up to the line that sets it to something else (`const L = dupLeft(K)` later in the same file is another list). */
  const setTo = new RegExp(
    String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*(${ROOT}\.(?:${LISTS})\b(?!\s*[.[(]))?`,
    "g"
  );
  const live = new Set(),
    aliasAt = lines.map(l => {
      for (const m of l.matchAll(setTo)) {
        if (/^(X|X0|XX)$/.test(m[1])) continue;
        if (m[2]) live.add(m[1]);
        else live.delete(m[1]);
      }
      return [...live];
    });
  const reFor = alias =>
    new RegExp(
      String.raw`(?:${ROOT}\.(?:${LISTS})${alias.length ? "|(?<![\\w$.])(?:" + alias.map(a => a.replace(/\$/g, "\\$")).join("|") + ")" : ""})\.length\b`,
      "g"
    );
  lines.forEach((l, i) => {
    for (const m of l.matchAll(reFor(aliasAt[i]))) {
      n++;
      const ok = ALLOWED.find(([af, piece]) => af === f && l.includes(piece));
      found.push({ f, line: i + 1, use: m[0], ok: !!ok });
      if (!ok) {
        bad++;
        console.log(
          `BAD ${f}:${i + 1} ${m[0]} (a count of a list that may hide records: use X.count(...))  ${l.trim().slice(0, 140)}`
        );
      } else console.log(`OK  ${f}:${i + 1} ${m[0]} allowed: ${ok[2]}`);
    }
  });
}
/* So `.length` of such a derived list
   counts hidden places, and so does a list handed to the table as a column's `opts` (screen-table.ts counts and lists them). This part follows each
   chain of calls that starts at one of the four lists (or an alias) and fails when the chain still keeps empty slots and ends in `.length`, or is
   given as `opts:`, or is set to a name whose `.length` the same file reads. */
const KEEP = new Set(["map", "slice", "concat", "fill", "copyWithin"]),
  DENSE = new Set(["filter", "flatMap", "flat"]);
let dn = 0,
  dbad = 0;
const closeAt = (s, i) => {
  let d = 0,
    q = null;
  for (let j = i; j < s.length; j++) {
    const ch = s[j];
    if (q) {
      if (ch === "\\") {
        j++;
        continue;
      }
      if (ch === q) q = null;
      else if (q === "`" && ch === "$" && s[j + 1] === "{") {
        /* a template part: skip it whole */ let e = 1;
        j += 2;
        for (; j < s.length && e; j++) {
          if (s[j] === "{") e++;
          else if (s[j] === "}") e--;
        }
        j--;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      q = ch;
      continue;
    }
    if (ch === "(") d++;
    else if (ch === ")") {
      d--;
      if (!d) return j;
    }
  }
  return -1;
};
for (const f of fs
  .readdirSync(UI, { recursive: true })
  .filter(f => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))
  .filter(f => !f.startsWith("dash/")) /* the Dashboard's own X is already filtered: its lists hold no hidden place */
  .sort()) {
  const src = fs.readFileSync(path.join(UI, f), "utf8");
  /* a list taken by name (`const { tasks } = X`) and then counted or cut */
  for (const m of src.matchAll(new RegExp(String.raw`\{([^{}]*)\}\s*=\s*${ROOT}\s*[;,\n]`, "g")))
    for (const [name] of m[1].matchAll(new RegExp(String.raw`\b(?:${LISTS})\b`, "g")))
      if (new RegExp(String.raw`(?<![\w$.])${name}\.(?:length|slice)\b`).test(src)) {
        bad++;
        console.log(
          `BAD ${f} { ${name} } = X, then ${name}.length or .slice: hidden places are counted; use X.count, or spread it first`
        );
      }
  const alias = [
    ...src.matchAll(new RegExp(String.raw`\b([A-Za-z_$][\w$]*)\s*=\s*${ROOT}\.(?:${LISTS})\b(?!\s*[.[(])`, "g"))
  ]
    .map(m => m[1])
    .filter(a => !/^(X|X0|XX)$/.test(a));
  const start = new RegExp(
    String.raw`(?:${ROOT}\.(?:${LISTS})${alias.length ? "|(?<![\\w$.])(?:" + [...new Set(alias)].map(a => a.replace(/\$/g, "\\$")).join("|") + ")" : ""})(?=\.(?:map|slice|concat|filter|flatMap|flat|fill|copyWithin)\()`,
    "g"
  );
  for (const m of src.matchAll(start)) {
    let i = m.index + m[0].length,
      holey = true,
      chain = [];
    for (;;) {
      const mm = /^\s*\.\s*([A-Za-z_$][\w$]*)\s*\(/.exec(src.slice(i));
      if (!mm) break;
      const e = closeAt(src, i + mm[0].length - 1);
      if (e < 0) break;
      chain.push(mm[1]);
      if (KEEP.has(mm[1])) {
        /* keeps the state */
      } else if (DENSE.has(mm[1])) holey = false;
      else {
        holey = false;
        chain.push("(ends: a plain value or a proxied call)");
        i = e + 1;
        break;
      }
      i = e + 1;
    }
    const line = src.slice(0, m.index).split("\n").length,
      after = src.slice(i, i + 12),
      before = src.slice(Math.max(0, m.index - 40), m.index);
    const cnt = holey && /^\s*\.length\b/.test(after),
      asOpts = holey && /\bopts\s*:\s*$/.test(before);
    const nm = holey && (/(?:const|let|var|,)\s*([A-Za-z_$][\w$]*)\s*=\s*$/.exec(before) || [])[1];
    const nmLen = nm && new RegExp(String.raw`(?<![\w$.])${nm.replace(/\$/g, "\\$")}\.length\b`).test(src);
    if (!holey) continue;
    dn++;
    const why = cnt
      ? "its .length counts hidden places"
      : asOpts
        ? "handed to the table as opts (counted and listed there)"
        : nmLen
          ? `set to ${nm}, whose .length this file reads`
          : "";
    if (why) {
      dbad++;
      console.log(
        `BAD ${f}:${line} ${m[0]}.${chain.join(".")} (a derived list that keeps hidden places: ${why}; spread it first, [...list])`
      );
    } else
      console.log(
        `OK  ${f}:${line} ${m[0]}.${chain.join(".")} keeps hidden places, but is not counted, not given as opts and not set to a counted name`
      );
  }
}
console.log(
  `RESULT: ${n} uses of .length on the four lists, ${n - bad} allowed, ${bad} not allowed; ${dn} derived lists that keep hidden places, ${dbad} counted or handed on`
);
bad += dbad;
process.exit(bad ? 1 : 0);
