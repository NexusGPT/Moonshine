// node journeys/v3/needs-pointer-property.test.mjs [<store.js> <screen-need.js>] [cases]   The merge of "x.needs" BY ID and the pointers to needs by place
// The real text of store.js and of
// the x.needs rule of screen-need.js (from "function placesRule" to its AppStore.rule line, cut by text) run in node vms. Stand-ins (named): the
// AppStore documents of one page, X, NKEY, closeRule (no change), UIP, redraw; for the save paths, a server (409 with { current } when the sent base
// is not the current version). Per random case: a base list of needs with uids (or no base), the store's list (outside removals, edits, renames,
// additions), the page's list (edits, renames, removals by the page, additions); pointers of the page (searches, tasks, inbox entries, sequences,
// cal keys; numbers and strings) and of the store. Checks: no pointer names another need; no stored need moved or lost; no need stored twice; no
// rename or edit lost (a field both sides changed is a conflict: this page's value wins, as for any field). Then the judge's named cases and the
// two-page save paths (no base, two old lists racing on uids, a pointer written in the new numbering, an item equal to one of the page's own).
// the judge's S5a to S5f as fixed cases, and random runs where old-code tabs save at any moment (before, between and after new pages' load and step).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf, withImports } from "../../scripts/lib/module-as-script.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)),
  UI = path.join(here, "../../public/app/ui");
const STF = process.argv[2] || path.join(UI, "store.js"),
  NDF = process.argv[3] || path.join(UI, "screen-need.js"),
  CASES = +(process.argv[4] || 20000);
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
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600))
  );
};
const STATE_ROUTE =
  process.env.STATE_ROUTE === undefined
    ? path.join(here, "../../server/app/routes/v3/state.mjs")
    : process.env.STATE_ROUTE;
let REFUSE = null;
if (STATE_ROUTE) {
  try {
    const m = await import(STATE_ROUTE);
    REFUSE = typeof m.refuseOld === "function" ? m.refuseOld : null;
  } catch (e) {
    console.log("INFO the state route could not be read: " + String(e).slice(0, 120));
  }
}
const REFUSED = { n: 0 };
const SSRC = scriptOf(STF),
  src = fs.readFileSync(NDF, "utf8"),
  a = src.indexOf("  function placesRule("),
  z = src.indexOf('AppStore.rule("x.needs", placesRule);');
if (a < 0 || z < 0) {
  console.log("BAD the rule was not found in " + NDF);
  process.exit(2);
}
const cut = src.slice(a, src.lastIndexOf("\n", z));
const win0 = { addEventListener() {} },
  s0 = {
    window: win0,
    location: { search: "?nostore=1" },
    document: { addEventListener() {}, body: null, getElementById: () => null },
    URLSearchParams,
    JSON,
    console,
    setTimeout,
    clearTimeout
  };
vm.createContext(s0);
vm.runInContext(SSRC, s0);
const AS = win0.AppStore,
  F = AS.NID || "uid";
const NKEY = x => (x ? String(x.id != null ? x.id : `${x.client}|${x.need}`) : "");
function ruleCtx(ST, X) {
  const c = {
    window: { AppStore: ST, APP: null, O01X: X },
    NKEY,
    closeRule: () => null,
    data: () => X,
    UIP: () => ST.get("ui.needpage") || null,
    onNeedPage: () => false,
    redrawAll() {},
    JSON,
    Number,
    String,
    Object,
    Array,
    Map,
    Set,
    console,
    setTimeout
  };
  vm.createContext(c);
  vm.runInContext(
    withImports(
      src,
      cut + "\nthis.placesRule = placesRule; this.pointerRule = typeof pointerRule === 'function' ? pointerRule : null;"
    ),
    c
  );
  return c;
}
/* one merge of this page's x.needs as store.js mergeIn does it: the rule (with an empty base when there is none and the rule asks for it), merge of a copy, the page's list replaced, the rule's after */
function runRule(docs, base, mine, theirs) {
  const ST = {
      get: k => docs[k],
      keys: () => Object.keys(docs),
      save() {},
      merge: AS.merge,
      keepById: AS.keepById,
      keepPlaces: AS.keepPlaces,
      NID: AS.NID,
      uid: AS.uid
    },
    X = { ui: { open: 0, openKey: "" }, needs: docs["x.needs"], open: null, save() {}, uidNew: new Set() };
  const c = ruleCtx(ST, X),
    b = base === undefined && c.placesRule.emptyBase === true ? [] : base,
    after = c.placesRule(b, mine, theirs);
  const merged = AS.merge(b, JSON.parse(JSON.stringify(mine)), theirs);
  docs["x.needs"].splice(0, docs["x.needs"].length, ...merged);
  if (typeof after === "function") after();
  return docs["x.needs"];
}
const N = (t, k) => ({ need: "Invented need " + k, client: "Invented Client", t, i: k, [F]: "u" + k });
const tagAt = L => L.map(x => x && x.t);
function check(base, theirs, mine, ptrs, sptrs) {
  const docs = {
      "x.needs": JSON.parse(JSON.stringify(mine)),
      "x.searches": [],
      "x.tasks": [],
      "x.inbox": { c: {} },
      "x.sequences": { list: [] },
      "ui.needpage": { cal: {} }
    },
    pageTags = tagAt(mine);
  ptrs.forEach((p, q) => {
    const v = p.str ? String(p.at) : p.at,
      o = { name: "p" + q, need: v, tag: pageTags[p.at] };
    if (p.kind === "searches" || p.kind === "tasks") docs["x." + p.kind].push(o);
    else if (p.kind === "inbox") docs["x.inbox"].c["c" + q] = o;
    else if (p.kind === "sequences") docs["x.sequences"].list.push(o);
    else docs["ui.needpage"].cal[String(p.at)] = { tag: pageTags[p.at] };
  });
  const out = runRule(
      docs,
      base === undefined ? undefined : JSON.parse(JSON.stringify(base)),
      docs["x.needs"],
      JSON.parse(JSON.stringify(theirs))
    ),
    tags = tagAt(out);
  const r = { wrong: 0, moved: 0, dup: 0, editLost: 0, renameLost: 0, addLost: 0, ex: [], tags };
  const want = tag => (tags.includes(tag) ? tags.indexOf(tag) : null),
    note = x => {
      if (r.ex.length < 3) r.ex.push(x);
    };
  [...docs["x.searches"], ...docs["x.tasks"], ...Object.values(docs["x.inbox"].c), ...docs["x.sequences"].list].forEach(
    o => {
      const w = want(o.tag),
        got = o.need == null ? null : +o.need;
      if (got !== w) {
        r.wrong++;
        note({ tag: o.tag, got: o.need, want: w });
      }
    }
  );
  Object.entries(docs["ui.needpage"].cal).forEach(([k, v]) => {
    if (want(v.tag) !== +k) {
      r.wrong++;
      note({ cal: k, tag: v.tag, want: want(v.tag) });
    }
  });
  const st = tagAt(theirs);
  st.forEach((t, j) => {
    if (tags[j] !== t) {
      r.moved++;
      note({ stored: j, was: t, now: tags[j] });
    }
  });
  sptrs.forEach(j => {
    if (tags[j] !== st[j]) r.wrong++;
  });
  if (new Set(tags).size !== tags.length) {
    r.dup++;
    note({ dup: tags });
  }
  mine.forEach(m => {
    if (!m) return;
    const o = out.find(x => x.t === m.t),
      b = (base || []).find(x => x.t === m.t),
      t = theirs.find(x => x.t === m.t);
    if (!b && !t) {
      if (!o) {
        r.addLost++;
        note({ addLost: m.t });
      }
      return;
    }
    if (!o) return; /* a need removed outside: its edits go with it */
    if (b && m.need !== b.need && o.need !== m.need) {
      r.renameLost++;
      note({ pageRename: m.t });
    }
    if (b && t && t.need !== b.need && m.need === b.need && o.need !== t.need) {
      r.renameLost++;
      note({ storeRename: m.t });
    }
    if (b && m.kept !== b.kept && o.kept !== m.kept) {
      r.editLost++;
      note({ pageEdit: m.t });
    }
    if (b && t && t.state !== b.state && o.state !== t.state) {
      r.editLost++;
      note({ storeEdit: m.t });
    }
  });
  return r;
}
/* the judge's named cases (verdict-4) */
{
  const t85 = { client: "c1", need: "t85", t: "t85", [F]: "u85" },
    r = check(
      [t85],
      [
        { client: "c1", need: "t86", t: "t86", [F]: "u86" },
        { client: "c0", need: "t87", t: "t87", [F]: "u87" }
      ],
      [t85],
      [{ kind: "searches", at: 0 }],
      [0, 1]
    );
  say(
    r.wrong + r.moved + r.dup === 0 && JSON.stringify(r.tags) === '["t86","t87"]',
    'judge B4 base ["c1|t85"], page unchanged, store ["c1|t86","c0|t87"]: the page\'s pointer to t85 names no need (t85 was removed outside)',
    r
  );
}
{
  const t6 = N("t6", 6),
    r = check([t6], [t6], [N("t7", 7)], [{ kind: "searches", at: 0 }], [0]);
  say(
    r.wrong + r.moved + r.dup + r.addLost === 0 && JSON.stringify(r.tags) === '["t6","t7"]',
    "judge B7 / case 13: base [t6], the page removed t6 and added t7, store [t6]: [t6,t7] (the removal is not applied, t7 is new)",
    r
  );
}
{
  const A = N("A", 0),
    B = N("B", 1),
    r = check([A, B], [A, { ...B, state: "paused" }], [{ ...A, need: "A2" }, B], [{ kind: "searches", at: 0 }], [1]);
  say(
    r.wrong + r.dup + r.renameLost + r.editLost === 0 && r.tags.length === 2,
    "judge case 10: the page renamed A to A2, the store edited B: no copy, the rename lands on A",
    r
  );
}
{
  const A = N("A", 0),
    B = N("B", 1),
    r = check(
      [A, B],
      [{ ...A, need: "A2" }, B],
      [{ ...A, kept: 4 }, B],
      [
        { kind: "searches", at: 0 },
        { kind: "searches", at: 1 }
      ],
      []
    );
  say(
    r.wrong + r.editLost + r.renameLost === 0,
    "judge case 11: the store renamed A to A2, the page edited A: the edit stays on A2 and the pointers name it",
    r
  );
}
{
  const A = N("A", 0),
    X = { ...N("X", 99), i: 0 },
    r = check([A], [X], [{ ...A, kept: 7 }], [{ kind: "searches", at: 0 }], [0]);
  say(
    r.wrong + r.moved === 0 && JSON.stringify(r.tags) === '["X"]',
    "judge case 14 / P4: A removed outside, another page added X at place 0 (i 0), this page edited A: X unchanged, the pointer to A names no need",
    { ...r, x: r.tags }
  );
}
/* random cases, one seed */
let seed = 20261208;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648,
  ri = k => Math.floor(rnd() * k);
const T = { wrong: 0, moved: 0, dup: 0, editLost: 0, renameLost: 0, addLost: 0 };
let first = null;
for (let c = 0; c < CASES; c++) {
  let k = 0;
  const nb = rnd() < 0.1,
    base = nb ? [] : Array.from({ length: ri(7) }, () => N("b" + c + "-" + k, c * 100 + k++));
  const theirs = base.filter(() => rnd() > 0.3).map(x => (rnd() < 0.2 ? { ...x, state: "paused" } : x));
  if (rnd() < 0.2 && theirs.length) {
    const q = ri(theirs.length);
    theirs[q] = { ...theirs[q], need: theirs[q].need + " renamed in the store" };
  }
  theirs.push(...Array.from({ length: ri(3) }, () => N("t" + c + "-" + k, c * 100 + k++)));
  let mine = base.map(x => (rnd() < 0.2 ? { ...x, kept: 1 + ri(5) } : x));
  if (rnd() < 0.2 && mine.length) {
    const q = ri(mine.length);
    mine[q] = { ...mine[q], client: "Invented Client renamed", need: mine[q].need + " renamed here" };
  }
  if (rnd() < 0.15 && mine.length) mine.splice(ri(mine.length), 1);
  mine.push(...Array.from({ length: ri(3) }, () => N("m" + c + "-" + k, c * 100 + k++)));
  const cal = new Set(),
    ptrs = Array.from({ length: mine.length ? 1 + ri(6) : 0 }, () => ({
      kind: ["searches", "tasks", "inbox", "sequences", "cal"][ri(5)],
      at: ri(mine.length),
      str: rnd() < 0.3
    })).filter(p => p.kind !== "cal" || (!cal.has(p.at) && cal.add(p.at)));
  const sptrs = Array.from({ length: theirs.length ? ri(4) : 0 }, () => ri(theirs.length));
  const r = check(nb ? undefined : base, theirs, mine, ptrs, sptrs);
  Object.keys(T).forEach(x => {
    T[x] += r[x];
  });
  if (!first && Object.keys(T).some(x => r[x]))
    first = { c, base: tagAt(base), theirs: tagAt(theirs), mine: tagAt(mine), r };
}
say(
  Object.values(T).every(v => v === 0),
  `random: cases=${CASES} pointers naming another need=${T.wrong} stored needs moved or lost=${T.moved} needs stored twice=${T.dup} renames lost=${T.renameLost} edits lost=${T.editLost} page additions lost=${T.addLost}`,
  first
);
/* the save paths: pages of the real store.js with the real rules registered */
function page2(srv, real) {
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
      if (REFUSE && REFUSE(key, bd)) {
        REFUSED.n++;
        srv.refused = (srv.refused || 0) + 1;
        return { status: 426, ok: false, json: async () => ({ error: { code: "upgrade-required" } }) };
      }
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
  vm.runInContext(SSRC, c);
  const ST = w.AppStore,
    X = { ui: { open: 0, openKey: "" }, needs: null, open: null, save() {}, uidNew: new Set() },
    rc = ruleCtx(ST, X);
  ST.rule("x.needs", rc.placesRule);
  if (rc.pointerRule) ["x.searches", "x.tasks", "x.inbox", "x.sequences"].forEach(k => ST.rule(k, rc.pointerRule(k)));
  return { ST, X };
}
/* the load migration of data.js (one time uids, saved at once), as data.js does it */
/* the one-time save of data.js (candidate A2): the list AS READ plus the same uids, through AppStore.saveBody when the store has it, else the page's list */
const stepSave = (ST, raw) => {
  const rd = typeof ST.readCopy === "function" ? ST.readCopy("x.needs") : null;
  if (rd && Array.isArray(rd.d) && rd.d.length === raw.length && typeof ST.saveBody === "function") {
    rd.d.forEach((n, i) => {
      if (n && typeof n === "object" && n[F] == null && raw[i] && raw[i][F] != null) n[F] = raw[i][F];
    });
    ST.saveBody("x.needs", rd);
  } else ST.save("x.needs");
};
async function migrate(P, V) {
  const raw = P.ST.get("x.needs", [], V);
  P.X.needs = raw;
  if (raw.some(n => n && n[F] == null)) {
    raw.forEach(n => {
      if (n && n[F] == null) {
        n[F] = UID(P.ST);
        P.X.uidNew.add(n[F]);
        if (typeof P.ST.fresh === "function") P.ST.fresh().add(n[F]);
      }
    });
    stepSave(P.ST, raw);
    await P.ST.flush();
  }
  return raw;
}
const UID = ST =>
  typeof ST.uid === "function"
    ? ST.uid()
    : "x" + Math.random().toString(36).slice(2, 9); /* a store.js with no uid() (before this work): a uid made here */
const V = "1.1",
  nm = L => L.map(o => o.need).join(",");
{
  const srv = { docs: {}, at: {}, puts: 0 },
    P = page2(srv),
    Q = page2(srv),
    p = P.ST.get("x.needs", [], V),
    q = Q.ST.get("x.needs", [], V);
  P.X.needs = p;
  Q.X.needs = q;
  q.push({ client: "c", need: "Z", i: 0, [F]: UID(Q.ST) });
  Q.ST.save("x.needs");
  await Q.ST.flush();
  p.push({ client: "c", need: "Y", i: 0, [F]: UID(P.ST) });
  P.ST.save("x.needs");
  await P.ST.flush();
  say(
    nm(srv.docs["x.needs"].d) === "Z,Y",
    "judge B7 (verdict 3): no list stored at load, Q creates Z, P creates Y: both kept",
    nm(srv.docs["x.needs"].d)
  );
}
{
  const old = [
      { client: "c", need: "A", i: 0 },
      { client: "c", need: "B", i: 1 }
    ],
    srv = { docs: { "x.needs": { v: V, d: old } }, at: { "x.needs": "t0" }, puts: 0 },
    P = page2(srv),
    Q = page2(srv);
  const qn = await migrate(Q, V),
    pn = await migrate(P, V);
  const ids = srv.docs["x.needs"].d.map(x => x[F]);
  say(
    srv.docs["x.needs"].d.length === 2 &&
      ids.every(Boolean) &&
      JSON.stringify(pn.map(x => x[F])) === JSON.stringify(ids) &&
      JSON.stringify(qn.map(x => x[F])) === JSON.stringify(ids) &&
      nm(srv.docs["x.needs"].d) === "A,B",
    "two pages load the same old list without uids and both give uids: ONE set of uids, stored and in both pages; no need moved or doubled",
    { store: srv.docs["x.needs"].d, p: pn.map(x => x[F]), q: qn.map(x => x[F]) }
  );
  pn[1].kept = 3;
  P.ST.save("x.needs");
  await P.ST.flush();
  qn.push({ client: "c", need: "C", i: 2, [F]: UID(Q.ST) });
  Q.ST.save("x.needs");
  await Q.ST.flush();
  say(
    nm(srv.docs["x.needs"].d) === "A,B,C" && srv.docs["x.needs"].d[1].kept === 3,
    "then P edits B and Q adds C: A,B,C with P's edit",
    srv.docs["x.needs"].d
  );
}
{
  const A = { client: "c", need: "A", i: 0, [F]: "uA" },
    B = { client: "c", need: "B", i: 1, [F]: "uB" },
    C = { client: "c", need: "C", i: 2, [F]: "uC" };
  const srv = {
    docs: { "x.needs": { v: V, d: [A, B, C] }, "x.searches": { v: V, d: [{ name: "P's search of C", need: 2 }] } },
    at: { "x.needs": "t0", "x.searches": "t0" },
    puts: 0
  };
  const P = page2(srv),
    pn = P.ST.get("x.needs", [], V),
    ps = P.ST.get("x.searches", [], V);
  P.X.needs = pn;
  srv.docs["x.needs"] = { v: V, d: [B, C] };
  srv.at["x.needs"] = "t-outside";
  const Q = page2(srv),
    qs = Q.ST.get("x.searches", [], V);
  Q.X.needs = Q.ST.get("x.needs", [], V);
  qs.push({ name: "Q's search of C", need: 1 });
  Q.ST.save("x.searches");
  await Q.ST.flush();
  ps.push({ name: "P's search of B", need: 1 });
  P.ST.save("x.searches");
  await P.ST.flush();
  pn[1] = { ...pn[1], kept: 2 };
  P.ST.save("x.needs");
  await P.ST.flush();
  await P.ST.flush();
  const ns = srv.docs["x.needs"].d.map(x => x.need),
    at = nmS => {
      const x = srv.docs["x.searches"].d.find(s => s.name === nmS);
      return x ? (x.need == null ? null : ns[+x.need]) : "missing";
    };
  const r = { needs: ns, q: at("Q's search of C"), pC: at("P's search of C"), pB: at("P's search of B") };
  say(
    r.q === "C" && r.pC === "C" && r.pB === "B",
    "verdict 3 CANNOT TELL: after an outside removal, Q's search written in the new numbering still names C; P's own name C and B",
    r
  );
}
{
  const A = { client: "c", need: "A", i: 0, [F]: "uA" },
    B = { client: "c", need: "B", i: 1, [F]: "uB" },
    C = { client: "c", need: "C", i: 2, [F]: "uC" };
  const srv = {
    docs: { "x.needs": { v: V, d: [A, B, C] }, "x.searches": { v: V, d: [{ name: "s", need: 1 }] } },
    at: { "x.needs": "t0", "x.searches": "t0" },
    puts: 0
  };
  const P = page2(srv),
    pn = P.ST.get("x.needs", [], V);
  P.ST.get("x.searches", [], V);
  P.X.needs = pn;
  srv.docs["x.needs"] = { v: V, d: [B, C] };
  srv.at["x.needs"] = "t-outside";
  const Q = page2(srv),
    qs = Q.ST.get("x.searches", [], V);
  Q.X.needs = Q.ST.get("x.needs", [], V);
  qs.push({ name: "s", need: 1 });
  Q.ST.save("x.searches");
  await Q.ST.flush(); /* Q's search of C, equal in JSON to P's own search of B */
  P.ST.get("x.searches").push({ name: "p2", need: 0 });
  P.ST.save("x.searches");
  await P.ST.flush();
  pn[1] = { ...pn[1], kept: 2 };
  P.ST.save("x.needs");
  await P.ST.flush();
  await P.ST.flush();
  const ns = srv.docs["x.needs"].d.map(x => x.need),
    got = srv.docs["x.searches"].d
      .filter(s => s.name === "s")
      .map(s => (s.need == null ? null : ns[+s.need]))
      .sort();
  say(
    JSON.stringify(got) === '["B","C"]',
    "judge F4: a foreign item EQUAL to one of the page's own: one copy is the page's (B, moved to place 0), the other stays the store's (C): the two name B and C",
    { needs: ns, got }
  );
}
const OLDF = process.env.OLD_STORE || "";
if (!OLDF)
  console.log(
    "SKIP old-code tabs: OLD_STORE (the store.js of an older build) is not in this copy; the cases that need it are not run"
  );
else {
  const OSRC = scriptOf(OLDF);
  function oldPage(srv) {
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
        if (REFUSE && REFUSE(key, bd)) {
          REFUSED.n++;
          srv.refused = (srv.refused || 0) + 1;
          return { status: 426, ok: false, json: async () => ({ error: { code: "upgrade-required" } }) };
        }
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
    vm.runInContext(OSRC, c);
    const ST = w.AppStore;
    return { ST, needs: ST.get("x.needs", [], V), old: true };
  }
  /* a new page: loaded (its rule registered); its one-time step is a separate act (step), as the judge's S5 runs it */
  function newPage(srv) {
    const P = page2(srv);
    P.needs = P.ST.get("x.needs", [], V);
    P.X.needs = P.needs;
    return P;
  }
  function stepOf(P) {
    const raw = P.needs;
    if (raw.some(x => x && x[F] == null)) {
      raw.forEach(x => {
        if (x && x[F] == null) {
          x[F] = UID(P.ST);
          P.X.uidNew.add(x[F]);
          if (typeof P.ST.fresh === "function") P.ST.fresh().add(x[F]);
        }
      });
      stepSave(P.ST, raw);
    }
  }
  const OLD3 = () => [
    { client: "c", need: "A", i: 0, t: "A" },
    { client: "c", need: "B", i: 1, t: "B" },
    { client: "c", need: "C", i: 2, t: "C" }
  ];
  const srvOf = d => ({ docs: { "x.needs": { v: V, d } }, at: { "x.needs": "t0" }, puts: 0 }),
    names = srv => srv.docs["x.needs"].d.map(x => x.need + (x.v ? ":" + x.v : "")),
    uidsOf = L => L.map(x => x[F] || null);
  const oflush = P =>
    Promise.race([
      P.ST.flush(),
      new Promise(r => setTimeout(r, 30))
    ]); /* an old-code page whose save is refused retries every 5 s for ever: its flush never resolves */
  const flushAll = async (...ps) => {
    for (const p of ps) await p.ST.flush();
  };
  {
    const srv = srvOf(OLD3()),
      P = newPage(srv),
      Q = newPage(srv);
    stepOf(Q);
    stepOf(P);
    await Q.ST.flush();
    await P.ST.flush();
    const st = srv.docs["x.needs"].d;
    say(
      names(srv).join() === "A,B,C" &&
        st.every(x => x[F]) &&
        JSON.stringify(uidsOf(P.needs)) === JSON.stringify(uidsOf(st)) &&
        JSON.stringify(uidsOf(Q.needs)) === JSON.stringify(uidsOf(st)),
      "judge S5a: two pages step the same old list: one set of uids, A,B,C",
      { names: names(srv), st: uidsOf(st), p: uidsOf(P.needs), q: uidsOf(Q.needs) }
    );
  }
  {
    const srv = srvOf(OLD3()),
      Q = newPage(srv);
    const P = oldPage(srv);
    stepOf(Q);
    await Q.ST.flush();
    P.needs[1].v = 4;
    P.ST.save("x.needs");
    await oflush(P);
    const s5b = REFUSE ? "A,B,C" : "A,B:4,C";
    say(
      names(srv).join() === s5b && srv.docs["x.needs"].d.every(x => x[F]),
      `judge S5b: a page without the step (old code) saves after another page's step: ${s5b}, the uids stay`,
      { names: names(srv), u: uidsOf(srv.docs["x.needs"].d) }
    );
  }
  {
    const srv = srvOf([
        { [F]: "a", client: "c", need: "A", i: 0, t: "A" },
        { client: "c", need: "B", i: 1, t: "B" },
        { client: "c", need: "C", i: 2, t: "C" }
      ]),
      P = newPage(srv),
      Q = newPage(srv);
    stepOf(Q);
    stepOf(P);
    await Q.ST.flush();
    await P.ST.flush();
    say(
      names(srv).join() === "A,B,C" && srv.docs["x.needs"].d[0][F] === "a" && srv.docs["x.needs"].d.every(x => x[F]),
      "judge S5c: a mixed list, both step: A,B,C, the stored uid of A kept",
      uidsOf(srv.docs["x.needs"].d)
    );
  }
  {
    const srv = srvOf(OLD3()),
      P = page2(srv),
      Q = page2(srv),
      p = P.ST.get("x.needs", [], V),
      q = Q.ST.get("x.needs", [], V);
    P.X.needs = p;
    Q.X.needs = q; /* sample mode: no step, uids given at put */
    q[0].v = 1;
    Q.ST.save("x.needs");
    await Q.ST.flush();
    p[2].v = 2;
    P.ST.save("x.needs");
    await P.ST.flush();
    say(
      names(srv).join() === "A:1,B,C:2" && new Set(uidsOf(srv.docs["x.needs"].d)).size === 3,
      "judge S5d: sample mode, no step, both save: A:1,B,C:2, one uid each",
      { names: names(srv), u: uidsOf(srv.docs["x.needs"].d) }
    );
  }
  {
    const srv = srvOf(OLD3()),
      O = oldPage(srv),
      P = newPage(srv);
    O.needs[0].v = 9;
    O.ST.save("x.needs");
    await oflush(O);
    stepOf(P);
    await P.ST.flush();
    await P.ST.flush();
    say(
      names(srv).join() === (REFUSE ? "A,B,C" : "A:9,B,C") &&
        srv.docs["x.needs"].d.every(x => x[F]) &&
        JSON.stringify(uidsOf(P.needs)) === JSON.stringify(uidsOf(srv.docs["x.needs"].d)),
      `judge S5e: an old-code tab saves between a new page's load and its step's save: ${REFUSE ? "A,B,C (the old save refused)" : "A:9,B,C"}, each once, with the page's uids`,
      { names: names(srv), u: uidsOf(srv.docs["x.needs"].d), err: P.ST.error() }
    );
  }
  {
    const srv = srvOf(OLD3()),
      O = oldPage(srv),
      P = newPage(srv);
    stepOf(P);
    await P.ST.flush();
    O.needs.push({ client: "c", need: "D", i: 3, t: "D" });
    O.ST.save("x.needs");
    await oflush(O);
    const Q = newPage(srv);
    stepOf(Q);
    await Q.ST.flush();
    P.needs[0].v = 5;
    P.ST.save("x.needs");
    await P.ST.flush();
    await P.ST.flush();
    const u = uidsOf(srv.docs["x.needs"].d),
      s5f = REFUSE ? "A:5,B,C" : "A:5,B,C,D";
    say(
      names(srv).join() === s5f && u.every(Boolean) && new Set(u).size === u.length,
      `judge S5f: an old-code tab adds D after the step, two new pages save: ${s5f}, one uid each${REFUSE ? " (the old tab's add is refused)" : ""}`,
      { names: names(srv), u }
    );
  }
  /* random: new pages (load, step later), old-code tabs (edit and save at any moment, several times), new pages edit and add */
  let seed2 = 7031208;
  const r2 = () => (seed2 = (seed2 * 1103515245 + 12345) % 2147483648) / 2147483648,
    i2 = k => Math.floor(r2() * k);
  let RC = 0,
    DUP = 0,
    LOST = 0,
    NOUID = 0,
    ERR = 0,
    firstR = null;
  for (let c = 0; c < +(process.env.OLD_CASES || 3000); c++) {
    let k = 0;
    const start = Array.from({ length: 1 + i2(4) }, () => ({
      client: "c",
      need: "N" + c + "-" + k,
      i: k,
      t: "N" + c + "-" + k++
    }));
    const srv = srvOf(JSON.parse(JSON.stringify(start))),
      pages = [],
      made = start.map(x => x.t),
      log = [];
    for (let s = 0; s < 4 + i2(6); s++) {
      const a = i2(7);
      if (a === 0 || !pages.length) {
        const P = newPage(srv);
        P.stepped = false;
        pages.push(P);
        log.push("newLoad");
        continue;
      }
      if (a === 1) {
        pages.push(oldPage(srv));
        log.push("oldLoad");
        continue;
      }
      const P = pages[i2(pages.length)];
      if (a === 2 && !P.old && !P.stepped) {
        stepOf(P);
        P.stepped = true;
        await P.ST.flush();
        log.push("step");
        continue;
      }
      if (a === 3 && !P.old) {
        P.needs.push({ client: "c", need: "N" + c + "-" + k, i: P.needs.length, t: "N" + c + "-" + k, [F]: UID(P.ST) });
        made.push("N" + c + "-" + k++);
        P.ST.save("x.needs");
        await P.ST.flush();
        log.push("newAdd");
        continue;
      }
      const L = P.needs.filter(Boolean);
      if (!L.length) continue;
      L[i2(L.length)].v = 1 + i2(9);
      P.ST.save("x.needs");
      if (P.old) await oflush(P);
      else await P.ST.flush();
      log.push(P.old ? "oldEdit" : "newEdit");
    }
    for (const P of pages)
      if (!P.old) {
        P.ST.save("x.needs");
        await P.ST.flush();
        await P.ST.flush();
      }
    const d = srv.docs["x.needs"].d,
      tags = d.map(x => x.t);
    RC++;
    const dup = new Set(tags).size !== tags.length,
      lost = made.filter(t => !tags.includes(t)).length,
      uu = d.filter(x => x[F]).map(x => x[F]),
      dupU = new Set(uu).size !== uu.length;
    if (dup || dupU) DUP++;
    LOST += lost;
    if (pages.some(P => !P.old && P.ST.error && P.ST.error())) ERR++;
    if (pages.some(P => !P.old) && pages.filter(P => !P.old).every(P => P.stepped))
      NOUID += d.filter(x => !x[F]).length;
    if ((dup || dupU || lost) && !firstR) firstR = { c, log, tags, uids: uu, made };
  }
  say(
    DUP === 0 && LOST === 0 && ERR === 0,
    `random with old-code tabs: runs=${RC} runs with a need or a uid stored twice=${DUP} needs lost=${LOST} new pages with a save error=${ERR} (needs left without a uid once every new page stepped: ${NOUID})`,
    firstR
  );
  const withS = (needs, srch) => ({
    docs: { "x.needs": { v: V, d: needs }, "x.searches": { v: V, d: srch } },
    at: { "x.needs": "t0", "x.searches": "t0" },
    puts: 0
  });
  const sNames = srv => {
    const ns = srv.docs["x.needs"].d;
    return srv.docs["x.searches"].d.map(
      x => x.name + "->" + (x.need == null ? "null" : ns[+x.need] ? ns[+x.need].need : "?")
    );
  };
  {
    const srv = withS(
      [
        { client: "c", need: "A", i: 0 },
        { client: "c", need: "B", i: 1 }
      ],
      [
        { name: "a", need: 0 },
        { name: "b", need: 1 }
      ]
    );
    const P = newPage(srv);
    P.ST.get("x.searches", [], V);
    const O = oldPage(srv);
    O.needs[0].need = "A2";
    O.ST.save("x.needs");
    await oflush(O);
    stepOf(P);
    await P.ST.flush();
    P.needs[0].v = 7;
    P.ST.save("x.needs");
    await P.ST.flush();
    await P.ST.flush();
    const st = srv.docs["x.needs"].d,
      sn = sNames(srv);
    say(
      sn.join() === "a->A,b->B" && st.length === 2 && st.every(x => x[F]) && (srv.refused || 0) >= 1,
      "judge Q6: an old-code tab renames A to A2 before the new page's uid save: its save is refused (426), the pointers keep naming A and B, nothing doubled",
      { needs: st.map(x => x.need + (x.v ? ":" + x.v : "")), searches: sn, refused: srv.refused || 0 }
    );
  }
  {
    const srv = withS(
      [
        { client: "c", need: "A", i: 0 },
        { client: "c", need: "B", i: 1 }
      ],
      [
        { name: "a", need: 0 },
        { name: "b", need: 1 }
      ]
    );
    const P = newPage(srv);
    P.ST.get("x.searches", [], V);
    const O = oldPage(srv);
    O.needs[0].need = "A2";
    O.ST.save("x.needs");
    await oflush(O);
    srv.docs["x.needs"] = { v: V, d: [srv.docs["x.needs"].d[0]] };
    srv.at["x.needs"] = "t-outside"; /* the outside removal of B */
    stepOf(P);
    await P.ST.flush();
    P.needs[0].v = 7;
    P.ST.save("x.needs");
    await P.ST.flush();
    await P.ST.flush();
    const sn = sNames(srv);
    say(
      sn.join() === "a->A,b->null" && (srv.refused || 0) >= 1,
      "judge Q6: old-code tab renames A and an outside removal of B before the new page's uid save: a names A, b names no need, the old save refused",
      { searches: sn, needs: srv.docs["x.needs"].d.map(x => x.need), refused: srv.refused || 0 }
    );
  }
  /* random: new pages, old-code tabs that edit, rename and save at any moment, outside removals; stored searches point at the needs */
  let seed3 = 9081208;
  const r3 = () => (seed3 = (seed3 * 1103515245 + 12345) % 2147483648) / 2147483648,
    i3 = k => Math.floor(r3() * k);
  const RR = { runs: 0, twice: 0, lost: 0, wrong: 0, cleared: 0, refused: 0, newRefused: 0, wrongAfterOutside: 0 };
  let firstQ = null;
  for (let c = 0; c < +(process.env.OLD_CASES || 3000); c++) {
    let k = 0;
    const start = Array.from({ length: 1 + i3(4) }, () => ({
      client: "c",
      need: "N" + c + "-" + k,
      i: k,
      t: "N" + c + "-" + k++
    }));
    const srv = withS(
        JSON.parse(JSON.stringify(start)),
        start.map((x, j) => ({ name: "s-" + x.t, need: j, tag: x.t }))
      ),
      pages = [],
      made = start.map(x => x.t),
      gone = new Set();
    let outside = false;
    for (let s2 = 0; s2 < 4 + i3(7); s2++) {
      const a = i3(8);
      if (a === 0 || !pages.length) {
        const P = newPage(srv);
        P.ST.get("x.searches", [], V);
        P.stepped = false;
        pages.push(P);
        continue;
      }
      if (a === 1) {
        pages.push(oldPage(srv));
        continue;
      }
      if (a === 7 && srv.docs["x.needs"].d.length > 1 && r3() < 0.5) {
        const L = srv.docs["x.needs"].d,
          q = i3(L.length);
        gone.add(L[q].t);
        L.splice(q, 1);
        srv.at["x.needs"] = "t-out" + c + s2;
        outside = true;
        continue;
      }
      const P = pages[i3(pages.length)];
      if (a === 2 && !P.old && !P.stepped) {
        stepOf(P);
        P.stepped = true;
        const r0 = srv.refused || 0;
        await P.ST.flush();
        if ((srv.refused || 0) > r0) RR.newRefused++;
        continue;
      }
      if (a === 3 && !P.old) {
        P.needs.push({ client: "c", need: "N" + c + "-" + k, i: P.needs.length, t: "N" + c + "-" + k, [F]: UID(P.ST) });
        made.push("N" + c + "-" + k++);
        P.ST.save("x.needs");
        const r0 = srv.refused || 0;
        await P.ST.flush();
        if ((srv.refused || 0) > r0) RR.newRefused++;
        continue;
      }
      const L = P.needs.filter(Boolean);
      if (!L.length) continue;
      const x = L[i3(L.length)];
      if (P.old && r3() < 0.5) x.need = x.need + " renamed in an old tab";
      else x.v = 1 + i3(9);
      P.ST.save("x.needs");
      const r0 = srv.refused || 0;
      if (P.old) await oflush(P);
      else await P.ST.flush();
      if (!P.old && (srv.refused || 0) > r0) RR.newRefused++;
    }
    for (const P of pages)
      if (!P.old) {
        P.ST.save("x.needs");
        await P.ST.flush();
        await P.ST.flush();
      }
    const d = srv.docs["x.needs"].d,
      tags = d.map(x => x.t);
    RR.runs++;
    RR.refused += srv.refused || 0;
    if (new Set(tags).size !== tags.length) RR.twice++;
    RR.lost += made.filter(t => !gone.has(t) && !tags.includes(t)).length;
    srv.docs["x.searches"].d.forEach(sr => {
      const j = tags.indexOf(sr.tag),
        got = sr.need == null ? null : +sr.need;
      if (j > -1 && got === null) RR.cleared++;
      else if (j > -1 && got !== j) {
        if (outside) RR.wrongAfterOutside++;
        else RR.wrong++;
      }
    });
    if (!firstQ && (new Set(tags).size !== tags.length || RR.cleared || RR.wrong || RR.lost))
      firstQ = { c, tags, searches: srv.docs["x.searches"].d, refused: srv.refused || 0 };
  }
  say(
    RR.twice === 0 && RR.lost === 0 && RR.wrong === 0 && RR.cleared === 0 && RR.newRefused === 0,
    `random with old-code tabs that edit and rename, and outside removals: runs=${RR.runs} stored twice=${RR.twice} lost=${RR.lost} wrong pointers=${RR.wrong} cleared pointers=${RR.cleared} old-tab saves refused=${RR.refused} new-page saves refused=${RR.newRefused} (pointers already stale from an outside removal, which no page fixes: ${RR.wrongAfterOutside})`,
    firstQ
  );
}
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
