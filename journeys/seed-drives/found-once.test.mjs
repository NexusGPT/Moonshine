// The real text of X.keepFound (data.js, from "X.keepFound = (p, o) =>" to its end) runs in a vm with stubs (named): K.P, FASIDE, FOUND, FDOCS,
// FWHERE, mkFound (a line { id, xf: 1, ...marks }), saveTold (resolves true), ST, XV, FK. Cases: the judge's four inputs of check-2.mjs lines 83 to
// 86 (the "stored" people list is K.P written with its toJSON, i.e. with the set-aside lines, as data.js:527 writes it). Last line "<ok>/<n> OK, <bad> BAD".
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { assignmentsOf } from "../../scripts/lib/source-text.mjs";
import { withImports } from "../../scripts/lib/module-as-script.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)),
  F = process.argv[2] || path.join(here, "../../public/app/ui/data.js");
const cut = assignmentsOf(fs.readFileSync(F, "utf8"), "X.keepFound")[0];
if (!cut) {
  console.log("BAD keepFound not found in " + F);
  process.exit(2);
}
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
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))
  );
};
async function keep(people, aside, found, adds) {
  const P = people.map(x => ({ ...x })),
    FASIDE = aside.map(x => ({ ...x }));
  Object.defineProperty(P, "toJSON", {
    enumerable: false,
    value: function () {
      return [...this, ...FASIDE];
    }
  });
  const c = {
    REAL: true,
    FOUND: JSON.parse(JSON.stringify(found)),
    FDOCS: [{}],
    FWHERE: new Map(),
    FASIDE,
    K: { P },
    X: {},
    XV: "1.1",
    FK: ["name"],
    FOUND_PER_DOC: 100,
    FOUND_DOC_CHARS: 1e6,
    mkFound: (id, r, marks) => ({ ...(marks || {}), id, xf: 1, pdl: true, name: r && r.person ? r.person.name : "?" }),
    saveTold: () => new Promise(res => setTimeout(() => res(true), 20)),
    ST: { set: (k, v) => v, save() {} },
    window: {},
    JSON,
    Object,
    String,
    Number,
    Promise,
    Date,
    setTimeout
  };
  vm.createContext(c);
  vm.runInContext(withImports(fs.readFileSync(F, "utf8"), cut), c);
  await Promise.all(adds.map(p => c.X.keepFound(p, { search: "Invented search" })));
  const stored = JSON.parse(JSON.stringify(P)),
    lines = stored.filter(x => String(x.id) === "7");
  return {
    lines: lines.length,
    stored: lines.map(x => "7:" + (x.xf ? "xf" : "pdl") + (x.status ? ":" + x.status : ""))
  };
}
{
  const r = await keep([], [], {}, [
    { id: "7", name: "A" },
    { id: "7", name: "A" }
  ]);
  say(r.lines === 1, "judge B6-2: two overlapping adds of a new id 7 give one line", r);
}
{
  const r = await keep([{ id: "7", pdl: true, name: "A" }], [], { "7": { person: { name: "A" } } }, [{ id: "7" }]);
  say(r.lines === 1, "judge B6-2: an older pdl line of 7 and its record give one line", r);
}
{
  const r = await keep([], [{ id: "7", pdl: true, xf: 1, status: "kept" }], {}, [{ id: "7", name: "A" }]);
  say(
    r.lines === 1 && r.stored[0] === "7:xf:kept",
    "judge B6-2: a set-aside line of 7 and a new record give one line, with the aside line's marks",
    r
  );
}
{
  const r = await keep([{ id: "7", pdl: true, name: "A" }], [{ id: "7", pdl: true, xf: 1, status: "kept" }], {}, [
    { id: "7", name: "A" }
  ]);
  say(
    r.lines === 1 && r.stored[0] === "7:pdl:kept",
    "judge B6-2: an older pdl line AND a set-aside line of 7 give one line (the pdl line, with the aside line's marks)",
    r
  );
}
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
