/* Checks of levels.mjs (the similar search by levels, R53) with a FAKE vendor: no call leaves this machine, no database, invented
   people only.
   node --test server/app/similar/ */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { runSimilar, estimate, SimilarInputError, ceilingOf, DEPTH_MAX } from "./levels.mjs";

const NOW = new Date("2026-12-06T10:00:00Z");
const clock = () => NOW;
const FIRST = [
  "Anouk",
  "Bram",
  "Cyriel",
  "Dorien",
  "Elke",
  "Femke",
  "Gaspard",
  "Hanne",
  "Ilse",
  "Jorre",
  "Katoo",
  "Lowie",
  "Mirthe",
  "Nand",
  "Oona"
];
const LAST = ["Vermeersch-Testa", "Dewaele-Fict", "Verbrugghe-Nep", "Claeys-Proef"];
const BRUSSELS = {
  city: "Brussels",
  country: "Belgium",
  countryCode: "BE",
  full: "Brussels, Brussels Region, Belgium"
};

/** An invented enriched record: Brussels, French, a picture address, and fields Moonshine must never keep. */
function rec(id, over = {}) {
  const k = [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return {
    entityId: id,
    handle: `invented-${String(id)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")}`,
    firstName: FIRST[k % FIRST.length],
    lastName: LAST[k % LAST.length],
    headline: "Invented project lead",
    summary: "Invented summary.",
    geo: BRUSSELS,
    languages: ["French"],
    skills: ["Planning"],
    fullPositions: [
      { title: "Project lead", organizationName: "Invented Works", start: { year: 2019, month: 3 }, end: null }
    ],
    education: [],
    industry: { name: "Invented services" },
    isOpenToWork: false,
    connectionsCount: 10,
    followerCount: 12,
    profilePicture: `https://pictures.invalid/${id}.jpg`,
    profilePictures: [{ url: `https://pictures.invalid/${id}-big.jpg` }],
    gender: "invented-gender",
    dateOfBirth: { year: 1990, month: 1, day: 1 },
    age: 36,
    ...over
  };
}

/** The fake vendor: counts its own calls by kind; `graph[id]` (or `auto(id)`) are the similar people of id; `records[id]` (or rec(id))
    the enriched record; `fail[kind](arg, nthCallOfThisArg)` returns an error to throw, or nothing. */
/** @typedef {{ similar: number, enrich: number, resolve: number, total: number }} Counts */
/** @typedef {ReturnType<typeof rec>} VendorRecord */
/** @param {{ graph?: { [id: string]: string[] }, auto?: ((id: string) => string[]) | null, records?: { [id: string]: VendorRecord }, gen?: (id: string) => VendorRecord,
    resolveMap?: { [address: string]: string }, fail?: { [kind: string]: (arg: string, nth: number, count: Counts) => Error | { code: string } | null } }} [options] */
function fakeVendor({ graph = {}, auto = null, records = {}, gen = rec, resolveMap = {}, fail = {} } = {}) {
  const count = { similar: 0, enrich: 0, resolve: 0, total: 0 };
  /** @type {{ similar: string[], enrich: string[], resolve: string[] }} */
  const calls = { similar: [], enrich: [], resolve: [] };
  const hit = (/** @type {"similar" | "enrich" | "resolve"} */ kind, /** @type {string} */ arg) => {
    count[kind]++;
    count.total++;
    calls[kind].push(arg);
    const e = fail[kind] ? fail[kind](arg, calls[kind].filter(x => x === arg).length, count) : null;
    if (e) throw e;
  };
  return {
    count,
    calls,
    similar: async (/** @type {string} */ id) => {
      hit("similar", id);
      const ids = graph[id] ?? (auto ? auto(id) : []);
      return {
        people: ids.map(pid => {
          const r = records[pid] ?? gen(pid);
          return {
            entityId: pid,
            handle: r.handle,
            firstName: r.firstName,
            lastName: r.lastName,
            headline: r.headline
          };
        })
      };
    },
    enrich: async (/** @type {string} */ id) => {
      hit("enrich", id);
      return records[id] ?? gen(id);
    },
    resolve: async (/** @type {string} */ a) => {
      hit("resolve", a);
      return { entityId: resolveMap[a] };
    }
  };
}
const depsOf = (v, over = {}) => ({
  similar: v.similar,
  enrich: v.enrich,
  resolve: v.resolve,
  allowed: () => true,
  known: [],
  clock,
  ...over
});
/** Every candidate makes `per` new people: id "<parent>.<k>" */
const tree = per => id => Array.from({ length: per }, (_, k) => `${id}.${k}`);

test("L1 levels: seeds are level 0; level N+1 is asked only from the people kept at level N; a person met twice is taken once, at its first level; a seed, a known person and a refused person never come back and never start a level", async () => {
  const records = {
    C: rec("C", { geo: { city: "Lyon", country: "France", countryCode: "FR", full: "Lyon, France" } })
  };
  const v = fakeVendor({
    records,
    graph: {
      S1: ["A", "B", "C", "S1", "K", "R", "A"],
      A: ["D", "B", "E", "S1"],
      B: ["F", "K", "A"],
      D: [],
      E: [],
      F: []
    }
  });
  const out = await runSimilar(
    { seeds: [{ entityId: "S1" }], depth: 2, max: 100, filter: { countries: ["Belgium"] } },
    depsOf(v, { known: ["K"], allowed: p => p.id !== "R" })
  );
  assert.deepEqual(
    out.people.map(p => [p.id, p.level, p.from, p.seed]),
    [
      ["A", 1, "S1", "S1"],
      ["B", 1, "S1", "S1"],
      ["D", 2, "A", "S1"],
      ["E", 2, "A", "S1"],
      ["F", 2, "B", "S1"]
    ]
  );
  assert.deepEqual(
    v.calls.similar,
    ["S1", "A", "B"],
    "level 2 is asked from A and B only: C (dropped), R (refused), K (known) and S1 (seed) start nothing"
  );
  assert.deepEqual(
    v.calls.enrich,
    ["A", "B", "C", "R", "D", "E", "F"],
    "each candidate enriched once; the seed and the known person never"
  );
  assert.equal(out.stopped, "depth");
  assert.deepEqual(
    out.levels.map(l => [l.level, l.asked, l.candidates, l.kept, l.dropped.place, l.dropped.rule]),
    [
      [1, 1, 4, 2, 1, 1],
      [2, 2, 3, 3, 0, 0]
    ]
  );
  /* two seeds: each person carries the seed at the top of its own chain; a seed met as a candidate is never taken */
  const v2 = fakeVendor({ graph: { S1: ["A", "S2"], S2: ["B", "S1", "A"], A: [], B: [] } });
  const out2 = await runSimilar({ seeds: [{ entityId: "S1" }, { entityId: "S2" }], depth: 3, max: 100 }, depsOf(v2));
  assert.deepEqual(
    out2.people.map(p => [p.id, p.seed]),
    [
      ["A", "S1"],
      ["B", "S2"]
    ]
  );
});

test("L2 filter: enriched once, kept on asked country (name or code) and town; no place dropped and counted noPlace; no language given kept with languageUnknown; languages given without an asked one dropped; the caller's rule drops", async () => {
  const BE = city => ({ city, country: "Belgium", countryCode: "BE", full: `${city}, Belgium` });
  const records = {
    P1: rec("P1", { geo: BE("Brussels"), languages: ["French (native)"] }),
    P2: rec("P2", { geo: undefined }),
    P3: rec("P3", { geo: { city: "Brussels", country: "France", countryCode: "FR", full: "x" } }),
    P4: rec("P4", { geo: BE("Brussels"), languages: [] }),
    P5: rec("P5", { geo: BE("Brussels"), languages: ["Dutch"] }),
    P6: rec("P6", { geo: BE("Brussels Capital"), languages: [{ name: "English" }] }),
    P7: rec("P7", { geo: BE("Antwerp") }),
    P8: rec("P8", { geo: BE("Brussels") })
  };
  const v = fakeVendor({ records, graph: { S: ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P1"] } });
  const out = await runSimilar(
    {
      seeds: [{ entityId: "S" }],
      depth: 1,
      max: 100,
      filter: { countries: ["be"], towns: ["Brussels"], languages: ["French", "English"] }
    },
    depsOf(v, { allowed: p => p.id !== "P8" })
  );
  assert.deepEqual(
    out.people.map(p => [p.id, p.languageUnknown]),
    [
      ["P1", false],
      ["P4", true],
      ["P6", false]
    ]
  );
  assert.deepEqual(out.levels[0].dropped, { place: 3, noPlace: 1, language: 1, rule: 1, failed: 0 });
  assert.deepEqual(
    v.calls.enrich,
    ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"],
    "every candidate enriched exactly once"
  );
  /* the country by its name as well as its code; no country asked = no place check */
  const v2 = fakeVendor({ records, graph: { S: ["P2", "P3"] } });
  const free = await runSimilar({ seeds: [{ entityId: "S" }], depth: 1, max: 100 }, depsOf(v2));
  assert.deepEqual(
    free.people.map(p => p.id),
    ["P2", "P3"]
  );
  const v3 = fakeVendor({ records, graph: { S: ["P1", "P3"] } });
  const byName = await runSimilar(
    { seeds: [{ entityId: "S" }], depth: 1, max: 100, filter: { countries: ["FRANCE"] } },
    depsOf(v3)
  );
  assert.deepEqual(
    byName.people.map(p => p.id),
    ["P3"]
  );
});

test("L3 stops: depth 1 to 10 (outside refused), max (no enrich after the last kept), empty, ceiling (never one credit over), payment, busy", async t => {
  await t.test("depth outside 1 to 10 is refused before any call; 10 runs", async () => {
    for (const depth of [0, 11, 1.5, "3", null]) {
      const v = fakeVendor({ auto: tree(2) });
      await assert.rejects(
        runSimilar({ seeds: [{ entityId: "S" }], depth, max: 5 }, depsOf(v)),
        e => e instanceof SimilarInputError && e.field === "depth"
      );
      assert.equal(v.count.total, 0);
    }
    const v = fakeVendor({ auto: id => (id.split(".").length <= DEPTH_MAX ? [`${id}.0`] : []) });
    const out = await runSimilar({ seeds: [{ entityId: "S" }], depth: DEPTH_MAX, max: 1000 }, depsOf(v));
    assert.equal(out.stopped, "depth");
    assert.equal(out.levels.length, 10);
    assert.equal(out.people.length, 10);
  });
  await t.test("depth: the run ends after the asked level", async () => {
    const v = fakeVendor({ auto: tree(2) });
    const out = await runSimilar({ seeds: [{ entityId: "S" }], depth: 3, max: 1000 }, depsOf(v));
    assert.equal(out.stopped, "depth");
    assert.deepEqual(
      out.levels.map(l => l.kept),
      [2, 4, 8]
    );
  });
  await t.test("max: the run enriches no candidate after the last kept one", async () => {
    const FR = { city: "Paris", country: "France", countryCode: "FR", full: "Paris, France" };
    const records = { X1: rec("X1", { geo: FR }), X3: rec("X3", { geo: FR }) };
    const v = fakeVendor({ records, graph: { S: ["X0", "X1", "X2", "X3", "X4", "X5", "X6"] } });
    const out = await runSimilar(
      { seeds: [{ entityId: "S" }], depth: 5, max: 3, filter: { countries: ["BE"] } },
      depsOf(v)
    );
    assert.equal(out.stopped, "max");
    assert.deepEqual(
      out.people.map(p => p.id),
      ["X0", "X2", "X4"]
    );
    assert.deepEqual(v.calls.enrich, ["X0", "X1", "X2", "X3", "X4"]);
  });
  await t.test("empty: a level that keeps nobody ends the run", async () => {
    const v = fakeVendor({ graph: { S: ["E1"], E1: ["S"] } });
    const out = await runSimilar({ seeds: [{ entityId: "S" }], depth: 5, max: 100 }, depsOf(v));
    assert.equal(out.stopped, "empty");
    assert.equal(out.levels.length, 2);
    assert.deepEqual(
      out.people.map(p => p.id),
      ["E1"]
    );
  });
  await t.test("ceiling: 2 x max + 10, and a smaller ceiling of the caller; never one credit over", async () => {
    const FR = { city: "Paris", country: "France", countryCode: "FR", full: "Paris, France" };
    const v = fakeVendor({ auto: tree(21), gen: id => rec(id, { geo: FR }) });
    const out = await runSimilar(
      { seeds: [{ entityId: "S" }], depth: 10, max: 5, filter: { countries: ["BE"] } },
      depsOf(v)
    );
    assert.equal(out.stopped, "ceiling");
    assert.equal(out.ceiling, ceilingOf(5));
    assert.equal(out.credits.total, 20);
    assert.equal(v.count.total, 20);
    const v2 = fakeVendor({ auto: tree(21), gen: id => rec(id, { geo: FR }) });
    const out2 = await runSimilar(
      { seeds: [{ entityId: "S" }], depth: 10, max: 5, ceiling: 7, filter: { countries: ["BE"] } },
      depsOf(v2)
    );
    assert.equal(out2.stopped, "ceiling");
    assert.equal(v2.count.total, 7);
  });
  await t.test("payment: the run stops with the people it has", async () => {
    const v = fakeVendor({
      auto: tree(5),
      fail: { enrich: (id, _n, count) => (count.enrich === 3 ? { code: "payment" } : null) }
    });
    const out = await runSimilar({ seeds: [{ entityId: "S" }], depth: 3, max: 100 }, depsOf(v));
    assert.equal(out.stopped, "payment");
    assert.deepEqual(
      out.people.map(p => p.id),
      ["S.0", "S.1"]
    );
    assert.equal(v.count.enrich, 3);
    assert.equal(v.count.similar, 1);
  });
  await t.test("busy: asked again once; busy twice stops the run with what it has", async () => {
    const once = fakeVendor({
      auto: tree(2),
      fail: { similar: (id, n) => (id === "S" && n === 1 ? { code: "busy" } : null) }
    });
    const ok = await runSimilar({ seeds: [{ entityId: "S" }], depth: 1, max: 100 }, depsOf(once));
    assert.equal(ok.stopped, "depth");
    assert.deepEqual(once.calls.similar, ["S", "S"]);
    assert.equal(ok.people.length, 2);
    const twice = fakeVendor({ auto: tree(2), fail: { similar: id => (id === "S.0" ? { code: "busy" } : null) } });
    const stop = await runSimilar({ seeds: [{ entityId: "S" }], depth: 3, max: 100 }, depsOf(twice));
    assert.equal(stop.stopped, "busy");
    assert.deepEqual(
      stop.people.map(p => p.id),
      ["S.0", "S.1"]
    );
    assert.deepEqual(twice.calls.similar, ["S", "S.0", "S.0"]);
  });
});

test("L4 credits: every vendor call counted by kind; the answer's total equals the fake's own count", async () => {
  const BE = { city: "Ghent", country: "Belgium", countryCode: "BE", full: "Ghent, Belgium" };
  const v = fakeVendor({
    auto: tree(4),
    gen: id => rec(id, { geo: id.endsWith(".3") ? { city: "Lille", country: "France", countryCode: "FR" } : BE }),
    resolveMap: { "https://www.linkedin.com/in/invented-seed-two": "T" },
    fail: {
      enrich: id => (id === "S.1" ? new Error("invented outage") : null),
      similar: (id, n) =>
        id === "T" && n === 1 ? { code: "busy" } : id === "S.0" ? new Error("invented outage") : null,
      resolve: a => (a === "unknown-handle" ? new Error("not found") : null)
    }
  });
  const out = await runSimilar(
    {
      seeds: [
        { entityId: "S" },
        { address: "https://www.linkedin.com/in/invented-seed-two" },
        { address: "unknown-handle" }
      ],
      depth: 2,
      max: 40,
      filter: { countries: ["BE"] }
    },
    depsOf(v)
  );
  assert.deepEqual(out.credits, v.count);
  assert.ok(out.credits.similar > 0 && out.credits.enrich > 0 && out.credits.resolve === 2);
  assert.equal(out.seedsFailed, 1);
  assert.equal(out.levels[0].dropped.failed, 1);
  assert.equal(out.levels[1].askFailed, 1);
});

test("L5 estimate: { likely, ceiling } before any call; likely = max + similar calls at 20 a call + seeds to resolve; ceiling = 2 x max + 10; a run given that ceiling never passes it", async t => {
  assert.deepEqual(estimate({ seeds: [{ entityId: "S" }, { address: "invented-handle" }], depth: 2, max: 50 }), {
    likely: 50 + 3 + 1,
    ceiling: 110
  });
  assert.deepEqual(estimate({ seeds: [{ entityId: "S" }], depth: 4, max: 150 }), { likely: 150 + 8, ceiling: 310 });
  assert.deepEqual(
    estimate({ seeds: [{ entityId: "S" }], depth: 1, max: 50 }),
    { likely: 20 + 1, ceiling: 110 },
    "one seed at depth 1 reaches 20 people only"
  );
  assert.throws(
    () => estimate({ seeds: [{ entityId: "S" }], depth: 11, max: 5 }),
    e => e instanceof SimilarInputError && e.field === "depth"
  );
  assert.equal(estimate.length, 1, "estimate takes the input only: no vendor function, so it can make no call");
  /* the credits table of the handoff: a fake with 21 people a call, drops and repeats on a fixed pattern */
  const MIX = id => {
    const k = Number(id.split(".").pop()) || 0;
    if (k % 7 === 6)
      return rec(id, { geo: { city: "Lille", country: "France", countryCode: "FR", full: "Lille, France" } });
    if (k % 10 === 3) return rec(id, { geo: null });
    if (k % 9 === 4) return rec(id, { languages: ["German"] });
    if (k % 3 === 0) return rec(id, { languages: [] });
    return rec(id);
  };
  const auto = id => [...tree(20)(id), "S"];
  for (const [depth, max] of [
    [2, 50],
    [4, 150]
  ]) {
    const v = fakeVendor({ auto, gen: MIX });
    const e = estimate({ seeds: [{ entityId: "S" }], depth, max });
    const out = await runSimilar(
      {
        seeds: [{ entityId: "S" }],
        depth,
        max,
        ceiling: e.ceiling,
        filter: { countries: ["BE"], languages: ["French", "Dutch", "English"] }
      },
      depsOf(v)
    );
    assert.ok(out.credits.total <= e.ceiling);
    assert.deepEqual(out.credits, v.count);
    t.diagnostic(
      `TABLE depth=${depth} max=${max} likely=${e.likely} ceiling=${e.ceiling} kept=${out.people.length} similar=${out.credits.similar} enrich=${out.credits.enrich} resolve=${out.credits.resolve} total=${out.credits.total} stopped=${out.stopped}`
    );
  }
  /* everything dropped: the run given the estimate's ceiling stops at it */
  const FR = { city: "Paris", country: "France", countryCode: "FR", full: "Paris, France" };
  const v = fakeVendor({
    auto: tree(21),
    gen: id => (Number(id.split(".").pop()) % 10 === 0 ? rec(id) : rec(id, { geo: FR }))
  });
  const e = estimate({ seeds: [{ entityId: "S" }], depth: 4, max: 30 });
  const out = await runSimilar(
    { seeds: [{ entityId: "S" }], depth: 4, max: 30, ceiling: e.ceiling, filter: { countries: ["BE"] } },
    depsOf(v)
  );
  assert.equal(out.stopped, "ceiling");
  assert.equal(out.credits.total, e.ceiling);
});

test("L7 no network, no database, no person's name in a log line", async () => {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  for (const f of ["levels.mjs", "map-renidly.mjs"]) {
    const src = readFileSync(path.join(dir, f), "utf8");
    const imports = [...src.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm)].map(m => m[1]);
    assert.deepEqual(
      imports.filter(x => x !== "./map-renidly.mjs"),
      [],
      `${f} imports only its sibling`
    );
    assert.doesNotMatch(
      src,
      /\brequire\(|\bimport\(|\bfetch\(|\bprocess\.env\b|\bconsole\./,
      `${f} reaches nothing by itself`
    );
  }
  const realFetch = globalThis.fetch,
    out = [];
  let fetched = 0;
  globalThis.fetch = async () => {
    fetched++;
    throw new Error("no network in this test");
  };
  const realLog = console.log,
    realErr = console.error,
    realWarn = console.warn;
  console.log = console.error = console.warn = (...a) => out.push(a.join(" "));
  const lines = [];
  try {
    const v = fakeVendor({
      auto: tree(3),
      fail: {
        enrich: id => (id === "S.1" ? new Error(`invented outage for ${rec(id).firstName} ${rec(id).lastName}`) : null)
      }
    });
    await runSimilar(
      { seeds: [{ entityId: "S" }], depth: 2, max: 6 },
      depsOf(v, {
        log: l => lines.push(l),
        allowed: p => {
          if (p.id === "S.2") throw Object.assign(new Error(`rule broke on ${p.name}`), { code: "rule_store" });
          return true;
        }
      })
    );
  } finally {
    globalThis.fetch = realFetch;
    console.log = realLog;
    console.error = realErr;
    console.warn = realWarn;
  }
  assert.equal(fetched, 0);
  assert.deepEqual(out, [], "the engine writes nothing to the console");
  assert.ok(lines.length >= 2);
  for (const l of lines) {
    for (const w of [...FIRST, ...LAST, "Invented", "outage", "rule broke"])
      assert.ok(!l.includes(w), `log line holds "${w}": ${l}`);
    assert.match(l, /^\[app:similar\]( [a-zA-Z]+(=[\w-]+)?)+$/);
  }
});
