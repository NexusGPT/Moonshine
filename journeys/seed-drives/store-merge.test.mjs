// node journeys/v3/store-merge.test.mjs [<a store.js>]   The three-way merge of store.js (AppStore.merge) on lists merged by place (lane run-chips,
// Owner's fault: a page that read 9 needs made a tenth while the store lost the 9; merge(base 9, mine 10, theirs 0) let the side
// that removed win and dropped the new need. Rule: when one side lost items by place and the other side ADDED items after the base's end, the added
// items are kept, in both directions; with nobody adding, the side that removed still wins (today's behaviour). store.js runs in a vm with ?nostore=1
// (it asks nothing). Last line: "<ok>/<n> OK, <bad> BAD".
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../scripts/lib/module-as-script.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || path.join(here, "../../public/app/ui/store.js");
const win = { addEventListener() {} },
  ctx = {
    window: win,
    location: { search: "?nostore=1" },
    document: { addEventListener() {}, body: null, getElementById: () => null },
    URLSearchParams,
    JSON,
    console,
    setTimeout,
    clearTimeout,
    fetch: () => {
      throw new Error("no fetch in this test");
    }
  };
vm.createContext(ctx);
vm.runInContext(scriptOf(file), ctx);
const M = win.AppStore.merge;
let n = 0,
  bad = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") + String(n).padStart(3) + " " + l + (ok ? "" : " -> " + JSON.stringify(x).slice(0, 400))
  );
};
const N = k => ({ need: "Invented " + k, client: "Invented Client" }),
  L = (a, z) => Array.from({ length: z - a }, (_, i) => N(a + i)),
  nm = a => a.map(x => (typeof x === "object" ? x.need : x));
const nine = L(0, 9);
{
  const r = M(nine, [...L(0, 9), N("new")], []);
  say(
    JSON.stringify(nm(r)) === JSON.stringify(["Invented new"]),
    "base 9, mine 10, theirs 0: 1 need, the added one",
    nm(r)
  );
}
{
  const ed = L(0, 9);
  ed[3] = { ...ed[3], state: "paused" };
  const r = M(nine, ed, L(0, 8));
  say(
    r.length === 8 && !r.some(x => x.state === "paused"),
    "base 9, mine 9 with one edited, theirs 8: nobody added, theirs wins as today (8; the edit of mine is not kept, as today)",
    nm(r)
  );
}
{
  const r = M(nine, [...L(0, 9), N("mine")], [...L(0, 9), N("theirs")]);
  say(
    JSON.stringify(nm(r).slice(9)) === JSON.stringify(["Invented theirs", "Invented mine"]) && r.length === 11,
    "both sides add: both kept (11)",
    nm(r)
  );
}
{
  const a = M(nine, L(0, 9), L(0, 5)),
    c = M(nine, L(0, 4), L(0, 9));
  say(a.length === 5 && c.length === 4, "nobody adds: the side that removed wins, as today (5, 4)", {
    a: a.length,
    c: c.length
  });
}
{
  const r = M(nine, [...L(0, 9), N("new")], L(0, 5));
  say(
    JSON.stringify(nm(r)) === JSON.stringify([...nm(L(0, 5)), "Invented new"]),
    "theirs removed 4, mine added 1: theirs' 5 then the added one",
    nm(r)
  );
}
{
  const r = M(nine, L(0, 3), [...L(0, 9), N("theirs")]);
  say(
    JSON.stringify(nm(r)) === JSON.stringify([...nm(L(0, 3)), "Invented theirs"]),
    "mine removed 6, theirs added 1: mine's 3 then the added one",
    nm(r)
  );
}
{
  const r = M([1, 2, 3], [1, 2, 3, 4], [1]);
  say(JSON.stringify(r) === "[1,4]", "plain values: [1,2,3] / [1,2,3,4] / [1] gives [1,4]", r);
}
{
  const R = k => ({ id: k, v: 1 });
  const r = M([R(1), R(2)], [R(1), R(2), R(3)], []);
  say(
    JSON.stringify(r.map(x => x.id)) === "[3]",
    "records with ids (merged by id, unchanged): base 1,2 / mine 1,2,3 / theirs none gives 3",
    r
  );
}
{
  const r = M(undefined, [N(0), N(1)], [N(0)]);
  say(r.length === 2, "no base: by place, the longer list (unchanged)", nm(r));
}
/* Both sides add after the base's end: each added item once, and no growth on more saves. */
const SRC = scriptOf(file);
function pg(srv) {
  const w = { addEventListener() {}, location: { search: "" } };
  const c = {
    window: w,
    location: w.location,
    URLSearchParams,
    JSON,
    console,
    setTimeout,
    clearTimeout,
    document: { addEventListener() {}, body: null, getElementById: () => null },
    XMLHttpRequest: class {
      open() {}
      send() {
        this.status = 200;
        this.responseText = JSON.stringify({
          status: 200,
          docs: JSON.parse(JSON.stringify(srv.docs)),
          at: { ...srv.at }
        });
      }
    },
    fetch: async (url, opt) => {
      const key = decodeURIComponent(url.split("state/")[1]);
      const bd = JSON.parse(opt.body);
      srv.puts++;
      if ((srv.at[key] ?? null) !== bd.base)
        return {
          status: 409,
          ok: false,
          json: async () => ({ current: { value: JSON.parse(JSON.stringify(srv.docs[key])), at: srv.at[key] } })
        };
      srv.docs[key] = bd.value;
      srv.at[key] = "t" + srv.puts;
      return { status: 200, ok: true, json: async () => ({ at: srv.at[key] }) };
    }
  };
  vm.createContext(c);
  vm.runInContext(SRC, c);
  return w.AppStore;
}
const T = L => L.map(o => o.t).join(",");
{
  const srv = { docs: { "x.needs": { v: 1, d: [{ t: "a" }] } }, at: { "x.needs": "t0" }, puts: 0 },
    P = pg(srv),
    Q = pg(srv),
    p = P.get("x.needs", [], 1),
    q = Q.get("x.needs", [], 1);
  q.push({ t: "z" });
  Q.save("x.needs");
  await Q.flush();
  p.push({ t: "y" });
  P.save("x.needs");
  await P.flush();
  const s1 = T(srv.docs["x.needs"].d),
    p1 = T(p);
  say(
    s1 === "a,z,y" && p1 === "a,z,y",
    "save path, both sides add (base a; Q adds z; P adds y): the store and page P hold a,z,y, each once",
    { store: s1, page: p1 }
  );
  q.push({ t: "w" });
  Q.save("x.needs");
  await Q.flush();
  p.push({ t: "v" });
  P.save("x.needs");
  await P.flush();
  const s2 = T(srv.docs["x.needs"].d);
  say(s2 === "a,z,y,w,v", "save path, both add again (Q adds w; P adds v): a,z,y,w,v, no item twice, no growth", {
    store: s2,
    page: T(p)
  });
  P.save("x.needs");
  await P.flush();
  Q.save("x.needs");
  await Q.flush();
  const s3 = T(srv.docs["x.needs"].d);
  say(s3 === "a,z,y,w,v", "save path, both save again with no change: the list does not grow", { store: s3 });
}
{
  const srv = {
      docs: { "x.needs": { v: 1, d: [{ t: "a" }, { t: "b" }, { t: "c" }] } },
      at: { "x.needs": "t0" },
      puts: 0
    },
    P = pg(srv),
    Q = pg(srv),
    p = P.get("x.needs", [], 1),
    q = Q.get("x.needs", [], 1);
  q.splice(0, 3);
  Q.save("x.needs");
  await Q.flush();
  p.push({ t: "x" });
  P.save("x.needs");
  await P.flush();
  say(
    T(srv.docs["x.needs"].d) === "x" && T(p) === "x",
    "save path, the incident (store lost all; P added x): x, once",
    { store: T(srv.docs["x.needs"].d), page: T(p) }
  );
}
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
