// A page of the NEW code starts a save while the server is the one of before or is restarting (the PUT fails: 503); the
// retry reaches the new server. store.js builds the body again at each PUT, so the retry carries gen too and the new route (its own refuseOld)
// accepts it. The real store.js runs in a vm; the server is a stand-in that answers 503 first, then applies the route's refuseOld. Last line
// "<ok>/<n> OK, <bad> BAD".
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { scriptOf } from "../../scripts/lib/module-as-script.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const STF = process.argv[2] || path.join(here, "../../public/app/ui/store.js"),
  RTF = process.argv[3] || path.join(here, "../../server/app/routes/v3/state.mjs");
const R = await import(pathToFileURL(RTF).href);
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
const srv = {
  docs: { "x.needs": { v: "1.1", d: [{ client: "c", need: "A", uid: "ua" }] } },
  at: { "x.needs": "t0" },
  bodies: [],
  answers: [],
  down: 1
};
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
    srv.bodies.push(bd);
    if (srv.down > 0) {
      srv.down--;
      srv.answers.push(503);
      return { status: 503, ok: false, json: async () => ({}) };
    } /* the deploy: the server restarts */
    if (typeof R.refuseOld === "function" && R.refuseOld(key, bd)) {
      srv.answers.push(426);
      return { status: 426, ok: false, json: async () => ({ error: { code: "upgrade-required" } }) };
    }
    if ((srv.at[key] ?? null) !== bd.base) {
      srv.answers.push(409);
      return { status: 409, ok: false, json: async () => ({ current: { value: srv.docs[key], at: srv.at[key] } }) };
    }
    srv.docs[key] = bd.value;
    srv.at[key] = "t1";
    srv.answers.push(200);
    return { status: 200, ok: true, json: async () => ({ at: "t1" }) };
  }
};
vm.createContext(c);
vm.runInContext(scriptOf(STF), c);
const ST = w.AppStore;
const L = ST.get("x.needs", [], "1.1");
L[0].kept = 3;
ST.save("x.needs");
await Promise.race([
  ST.flush(),
  new Promise(r => setTimeout(r, 200))
]); /* the first PUT fails (503): the store keeps the key and retries in 5 s */
await Promise.race([ST.flush(), new Promise(r => setTimeout(r, 6000))]); /* the retry */
say(
  typeof ST.gen === "number" && ST.gen >= (R.MIN_GEN || 1),
  "store.js exports its generation (AppStore.gen), at least the route's MIN_GEN",
  { gen: ST.gen, min: R.MIN_GEN }
);
say(
  srv.bodies.length >= 2 && srv.bodies.every(b => typeof b.gen === "number" && b.gen === ST.gen),
  "every PUT body, the first and the retry, carries gen",
  srv.bodies.map(b => b.gen)
);
say(
  JSON.stringify(srv.answers.slice(0, 2)) === "[503,200]" && srv.docs["x.needs"].d[0].kept === 3,
  "the retry after the deploy is accepted by the new route (not 426) and the edit is stored",
  { answers: srv.answers, stored: srv.docs["x.needs"].d }
);
/* Reload to keep working." with a Reload button. A stand-in DOM (named). */
{
  const puts = [];
  const els = new Map();
  const mk = tag => {
    const e = {
      tagName: tag,
      children: [],
      style: {},
      dataset: {},
      textContent: "",
      attrs: {},
      setAttribute(k, v) {
        this.attrs[k] = v;
      },
      appendChild(ch) {
        this.children.push(ch);
        if (ch.id) els.set(ch.id, ch);
      },
      addEventListener() {},
      remove() {
        els.delete(this.id);
      }
    };
    return e;
  };
  const body = mk("body");
  const doc = { body, addEventListener() {}, createElement: mk, getElementById: id => els.get(id) || null };
  const w2 = { addEventListener() {}, location: { search: "" } };
  const c2 = {
    window: w2,
    location: w2.location,
    URLSearchParams,
    JSON,
    console,
    setTimeout,
    clearTimeout,
    document: doc,
    XMLHttpRequest: class {
      open() {}
      send() {
        this.status = 200;
        this.responseText = JSON.stringify({
          status: 200,
          docs: { "x.needs": { v: "1.1", d: [{ need: "A", uid: "ua" }] } },
          at: { "x.needs": "t0" }
        });
      }
    },
    fetch: async (url, opt) => {
      puts.push(JSON.parse(opt.body));
      return { status: 426, ok: false, json: async () => ({ error: { code: "upgrade-required" } }) };
    }
  };
  vm.createContext(c2);
  vm.runInContext(scriptOf(STF), c2);
  const S2 = w2.AppStore;
  const L2 = S2.get("x.needs", [], "1.1");
  L2[0].kept = 5;
  S2.save("x.needs");
  await Promise.race([S2.flush(), new Promise(r => setTimeout(r, 1000))]);
  L2[0].kept = 6;
  S2.save("x.needs"); /* typed after the refusal */
  await new Promise(r => setTimeout(r, 12000));
  const b = els.get("app-store-badge"),
    txt = b ? [b.textContent, ...b.children.map(x => x.textContent)].join(" ").trim() : null;
  say(
    puts.length === 1,
    "a 426 on a save is final: one PUT, no second try within 12 s, and nothing typed after it is sent",
    { puts: puts.length }
  );
  say(
    typeof S2.older === "function" &&
      S2.older() === true &&
      /This tab runs an older app\. Reload to keep working\./.test(txt || "") &&
      /Reload/.test((b && b.children[1] && b.children[1].textContent) || ""),
    "the badge shows the line and a Reload button",
    { txt, older: typeof S2.older === "function" ? S2.older() : "none" }
  );
}
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
