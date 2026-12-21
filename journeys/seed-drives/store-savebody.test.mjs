// save sends the list AS READ plus uids, never the page's live list. The real store.js in a node vm; the server is a stand-in (named) that records every
// PUT body and answers, per case, 200, 409 with { current }, 503 or 426. Last line "<ok>/<n> OK, <bad> BAD".
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../scripts/lib/module-as-script.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)),
  STF = process.argv[2] || path.join(here, "../../public/app/ui/store.js"),
  SRC = scriptOf(STF);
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
const V = "1.1",
  READ = () => ({
    v: V,
    d: [
      { need: "A", client: "c" },
      { need: "B", client: "c" }
    ]
  });
function page(answers) {
  const srv = { docs: { "x.needs": READ() }, at: { "x.needs": "t0" }, bodies: [], k: 0 };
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
      const a = answers[srv.k++] || "200";
      if (a === "503") return { status: 503, ok: false, json: async () => ({}) };
      if (a === "426") return { status: 426, ok: false, json: async () => ({ error: { code: "upgrade-required" } }) };
      if (a === "409") {
        srv.docs[key] = {
          v: V,
          d: [
            { need: "A", client: "c", uid: "theirs-a" },
            { need: "B", client: "c", uid: "theirs-b" }
          ]
        };
        srv.at[key] = "t-other";
        return { status: 409, ok: false, json: async () => ({ current: { value: srv.docs[key], at: srv.at[key] } }) };
      }
      srv.docs[key] = bd.value;
      srv.at[key] = "t" + srv.k;
      return { status: 200, ok: true, json: async () => ({ at: srv.at[key] }) };
    }
  };
  vm.createContext(c);
  vm.runInContext(SRC, c);
  return { ST: w.AppStore, srv };
}
const step = P => {
  const L = P.ST.get("x.needs", [], V);
  L[0].cr = { computed: true }; /* a field a load computes in the page */
  L.forEach((x, i) => {
    x.uid = "u" + i;
  });
  const rd = typeof P.ST.readCopy === "function" ? P.ST.readCopy("x.needs") : null;
  if (rd)
    rd.d.forEach((x, i) => {
      x.uid = L[i].uid;
    });
  if (typeof P.ST.saveBody === "function" && rd) P.ST.saveBody("x.needs", rd);
  else P.ST.save("x.needs");
  return L;
};
const waitFlush = P => Promise.race([P.ST.flush(), new Promise(r => setTimeout(r, 300))]);
{
  const P = page(["200"]);
  const L = step(P);
  await waitFlush(P);
  const b = P.srv.bodies[0];
  say(
    typeof P.ST.readCopy === "function" && typeof P.ST.saveBody === "function",
    "store.js offers readCopy and saveBody"
  );
  say(
    !!b &&
      b.base === "t0" &&
      b.gen === P.ST.gen &&
      JSON.stringify(b.value) ===
        JSON.stringify({
          v: V,
          d: [
            { need: "A", client: "c", uid: "u0" },
            { need: "B", client: "c", uid: "u1" }
          ]
        }),
    "the one-time save sends the list as read plus the uids, with the base version read and the generation; not the field the page computed (cr)",
    b
  );
  say(L[0].cr && L[0].uid === "u0", "the page's live list keeps its own fields and the same uids", L[0]);
  P.ST.save("x.needs");
  await waitFlush(P);
  const b2 = P.srv.bodies[1];
  say(
    !!b2 && b2.base === "t1" && b2.value.d[0].cr && b2.value.d[0].uid === "u0",
    "a later save of the page sends its live list (today's behaviour), on the new version",
    b2
  );
}
{
  const P = page(["409", "200"]);
  step(P);
  await waitFlush(P);
  const b = P.srv.bodies;
  /* the store alone (no rule registered here): the save goes on as any save, the page's live list merged with the stored one, on the stored version.
     Taking the stored uids is the x.needs rule's part (screen-need.js placesRule), proven in needs-pointer-property.test.mjs (S5a) */
  say(
    b.length === 2 &&
      b[0].base === "t0" &&
      !b[0].value.d[0].cr &&
      b[1].base === "t-other" &&
      b[1].value.d.length === 2 &&
      !!b[1].value.d[0].cr,
    "a 409 drops the given body; the save goes on as any save of the key: the page's list merged with the stored one, on the stored version (the one case where a computed field rides along)",
    b.map(x => ({ base: x.base, d: x.value.d }))
  );
}
{
  const P = page(["503", "200"]);
  step(P);
  await waitFlush(P);
  await new Promise(r => setTimeout(r, 5400));
  const b = P.srv.bodies;
  say(
    b.length === 2 && JSON.stringify(b[0].value) === JSON.stringify(b[1].value) && !b[1].value.d[0].cr,
    "a failed one-time save (503) is retried after 5 s with the same body, still without the computed field",
    b.map(x => x.value.d[0])
  );
}
{
  const P = page(["426"]);
  step(P);
  await waitFlush(P);
  await new Promise(r => setTimeout(r, 5400));
  say(
    P.srv.bodies.length === 1 && P.ST.older && P.ST.older() === true,
    "a 426 on the one-time save is final, as for any save (no retry)",
    { puts: P.srv.bodies.length }
  );
}
{
  const P = page(["503", "200"]);
  const L = step(P);
  await waitFlush(P);
  L[1].kept = 7;
  P.ST.save("x.needs");
  await waitFlush(P);
  const b = P.srv.bodies;
  say(
    b.length === 2 && b[1].value.d[1].kept === 7 && b[1].value.d[0].cr,
    "a save of the page while the one-time body waits supersedes it: the person's change is sent (with the live list)",
    b.map(x => x.value.d[1])
  );
}
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
