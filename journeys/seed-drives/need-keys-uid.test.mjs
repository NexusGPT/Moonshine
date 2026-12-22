// The readers, cut by their text from the app files and run in a node vm (stand-ins named: window.moonshine.O01X with the list, window.moonshine.O01NEED.key, data(K)):
//   NKEY (screen-need.js, also x.ui.openKey and the page's stored open need), needKey (need-doc.js, the key of the need's document),
//   nkey (reason.js), nkey(K) and keyN (screen-need.js, the calibration keys), keyOf (screen-dash.js).
// The migration is the one data.js runs at load (store.js uid() on each need with no uid), on a list WITH `id` on some needs and one WITHOUT any.
// Check: every reader gives every need the same key before and after. Last line "<ok>/<n> OK, <bad> BAD".
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { declarationsOf } from "../../scripts/lib/source-text.mjs";
import { moduleAsScript, withImports } from "../../scripts/lib/module-as-script.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)),
  UI = process.argv[2] || path.join(here, "../../public/app/ui");
const rd = f => fs.readFileSync(path.join(UI, f), "utf8"),
  line = (txt, re) => {
    const name = /^\^const (\w+)/.exec(re.source)[1];
    const m = declarationsOf(txt, name).find(d =>
      re.test(d.replace(/\s+/g, " ").replace(/\(\/\*\* @type .*? \*\/ (\w+)\) =>/, "$1 =>"))
    ); /* a typed parameter reads as a plain one */
    if (!m) throw new Error("reader not found: " + re);
    return m;
  };
const SN = rd("screen-need.js"),
  ND = rd("need-doc.js"),
  RS = rd("reason.js"),
  SD = rd("screen-dash.js");
const cuts = [
  line(SN, /^const NKEY = n =>/),
  line(ND, /^const needKey = n =>/),
  line(RS, /^const nkey = need =>/).replace("const nkey", "const nkeyR"),
  line(SN, /^const nkey = K =>/).replace("const nkey", "const nkeyCal"),
  line(SN, /^const keyN = n =>/),
  line(SD, /^const keyOf = n =>/)
];
let n = 0,
  bad = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(3) +
      " " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))
  );
};
/* store.js for NID and uid() (store off) */
const w0 = { addEventListener() {} },
  s0 = {
    window: w0,
    location: { search: "?nostore=1" },
    document: { addEventListener() {}, body: null, getElementById: () => null },
    URLSearchParams,
    JSON,
    console,
    setTimeout,
    clearTimeout
  };
vm.createContext(s0);
vm.runInContext(moduleAsScript(rd("store.js")), s0);
const ST = w0.AppStore;
say(ST.NID === "uid" && typeof ST.uid === "function", "store.js names the field uid (NID) and makes one (uid())", {
  NID: ST.NID
});
function keys(list) {
  const X = { needs: list, open: null },
    c = { window: { O01X: X, O01NEED: null }, String, data: () => X, X };
  vm.createContext(c);
  vm.runInContext(
    withImports([SN, ND, RS, SD], cuts.join("\n") + "\nthis.R = { NKEY, needKey, nkeyR, nkeyCal, keyN, keyOf };"),
    c
  );
  c.window.O01NEED = { key: c.R.NKEY };
  return list.map(nd => {
    X.open = nd;
    return {
      NKEY: c.R.NKEY(nd),
      needKey: c.R.needKey(nd),
      reason: c.R.nkeyR(nd),
      cal: c.R.nkeyCal({}),
      keyN: c.R.keyN(nd),
      dash: c.R.keyOf(nd)
    };
  });
}
for (const [label, list] of [
  [
    "a list with id on some needs",
    [
      { id: "opportunity:9001", client: "Invented Client A", need: "Invented need 1", i: 0 },
      { client: "Invented Client A", need: "Invented need 2", i: 1 },
      { id: 77, client: "Invented Client B", need: "Invented need 3", i: 2 }
    ]
  ],
  [
    "a list with no id at all",
    [
      { client: "Invented Client A", need: "Invented need 1", i: 0 },
      { client: "Invented Client B", need: "Invented need 2", i: 1 }
    ]
  ]
]) {
  const before = keys(list);
  list.forEach(x => {
    if (x[ST.NID] == null) x[ST.NID] = ST.uid();
  }); /* the migration of data.js at load */
  const after = keys(list),
    same = JSON.stringify(before) === JSON.stringify(after),
    all = list.every(x => typeof x[ST.NID] === "string" && x[ST.NID].length > 4);
  say(
    same && all,
    `${label}: every need has a uid after the migration, and NKEY, needKey, reason.js, the calibration keys (nkey, keyN), the dashboard key and openKey give the same keys before and after`,
    { before, after }
  );
  say(
    list.filter(x => "id" in x).length === (label.startsWith("a list with id") ? 2 : 0),
    `${label}: the migration adds no id field`,
    list
  );
}
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
