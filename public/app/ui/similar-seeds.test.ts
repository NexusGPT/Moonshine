/* Find similar from the Searches screen: the seeds and the people left out it sends (searches/similar-run.ts). The page marks a
   found person's id with "pdl-"; each connector knows only its own ids, so the route gets the id without that mark, and the people this
   search already holds are left out by those same ids. Invented people only.
   Run: node --test public/app/ui/similar-seeds.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { declarationsOf } from "../../../scripts/lib/source-text.ts";
import { start as data } from "./data.ts";
import { O01NEEDPPL, start as needs } from "./screen-need.ts";
import { svcId } from "./searches/base.ts";
import { simExclude, simFilter, simHeld, simSeeds } from "./searches/similar-run.ts";
import { shared } from "./shared.ts";
import { start as words } from "./words.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the few parts of a page's object that a test needs */
const part = v => v;
const found = (id, handle) => ({
  pdl: true,
  id: `pdl-${id}`,
  name: "Invented Person",
  linkedin: `https://www.linkedin.com/in/${handle}`
});

test("a found person seeds Find similar with the people search's own id, never the page's pdl- mark", () => {
  const K = { P: [found("per_0123456789abcdef01234567", "ines-vandaal-invented")] };
  assert.deepEqual(JSON.parse(JSON.stringify(simSeeds(part(K), { seeds: [{ t: "p", id: K.P[0].id }] }))), [
    { id: "per_0123456789abcdef01234567", address: "https://www.linkedin.com/in/ines-vandaal-invented" }
  ]);
});

test("the people this search already holds are left out, by the same ids", () => {
  const S = {
    people: [
      found("per_aaaaaaaaaaaaaaaaaaaaaaaa", "a-invented"),
      found("per_bbbbbbbbbbbbbbbbbbbbbbbb", "b-invented"),
      { pdl: false, id: "crm-7" },
      found("per_aaaaaaaaaaaaaaaaaaaaaaaa", "a-invented")
    ]
  };
  assert.deepEqual(JSON.parse(JSON.stringify(simExclude(part(S), undefined, []))), [
    "per_aaaaaaaaaaaaaaaaaaaaaaaa",
    "per_bbbbbbbbbbbbbbbbbbbbbbbb"
  ]);
});

test("the places go as they were written, any one of them, whatever the country: none is cut to its first part", () => {
  const of = (inc: string[]) => JSON.parse(JSON.stringify(simFilter(part({ parts: { loc: { inc } } }))));
  assert.deepEqual(of(["United States"]), { towns: ["United States"] });
  assert.deepEqual(of(["Austria", "Birmingham, United Kingdom"]), { towns: ["Austria", "Birmingham, United Kingdom"] });
});

test("the cost estimate is asked with the run's own filter, so it refuses what the run refuses", () => {
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(simFilter(part({ parts: { loc: { inc: ["Ghent", "Belgium"] }, lang: { inc: ["Dutch"] } } })))
    ),
    { towns: ["Ghent", "Belgium"], languages: ["Dutch"] }
  );
  const src = fs.readFileSync(path.join(HERE, "search/similar.ts"), "utf8"),
    cost = declarationsOf(src, "spCost")[0];
  assert.ok(cost && cost.includes("simFilter(spSnap(K, s))"), "the estimate's body holds the filter");
});

test("Find similar leaves out everyone the need already holds: every search under it and the need's own list, by their own ids, the newest last so the service's 1,000 are the newest", () => {
  const js = v => JSON.parse(JSON.stringify(v));
  const S = { people: [] }; /* the similar search's first run: it holds nobody yet */
  const earlier = {
    people: [found("per_eeeeeeeeeeeeeeeeeeeeeee1", "e1-invented"), found("per_eeeeeeeeeeeeeeeeeeeeeee2", "e2-invented")]
  };
  const kept = [{ pdl: true, xf: 1, id: "pdl-per_kkkkkkkkkkkkkkkkkkkkkkk1" }, { id: "crm-person-7" }];
  const out = js(simExclude(part(S), [part(earlier)], part(kept)));
  for (const id of ["per_eeeeeeeeeeeeeeeeeeeeeee1", "per_eeeeeeeeeeeeeeeeeeeeeee2", "per_kkkkkkkkkkkkkkkkkkkkkkk1"])
    assert.ok(out.includes(id), `${id} is left out`);
  assert.ok(!out.some(x => x.startsWith("pdl-")), "never the page's mark");
  const many = {
    people: Array.from({ length: 1200 }, (_, i) => found(`per_${String(i).padStart(24, "0")}`, `m${i}-invented`))
  };
  const all = js(simExclude(part(S), [part(many)], [])),
    svc = all.slice(-1000); /* the connector sends the service the end of the run's list */
  assert.equal(all.length, 1200, "every one goes to the run, whose own check drops one that comes back");
  assert.equal(
    svc.at(-1),
    `per_${String(1199).padStart(24, "0")}`,
    "the newest last: the service's 1,000 are the newest"
  );
  assert.ok(
    !svc.includes(`per_${String(199).padStart(24, "0")}`) && svc.includes(`per_${String(200).padStart(24, "0")}`),
    "the oldest are the ones past the service's 1,000"
  );
  const late = { ...found("per_llllllllllllllllllllllll", "late-invented"), foundAt: "2026-12-20T09:00:00Z" },
    early = many.people.map(p => ({ ...p, foundAt: "2026-12-01T09:00:00Z" }));
  assert.equal(
    js(simExclude(part(S), [part({ people: [late] }), part({ people: early })], [])).at(-1),
    "per_llllllllllllllllllllllll",
    "the most recently found is kept, whichever search found it"
  );
});

test("the cost estimate's seeds carry the people search's own ids, as the run's do", () => {
  assert.equal(svcId({ id: "pdl-per_0123456789abcdef01234567" }), "per_0123456789abcdef01234567");
  const src = fs.readFileSync(path.join(HERE, "search/similar.ts"), "utf8"),
    out = declarationsOf(src, "spOut")[0];
  assert.ok(
    out && out.includes("svcId(p)") && !out.includes("id: String(p.id)"),
    "the estimate's seed is the people search's own id"
  );
});

test("the run is asked to leave out the people an earlier search of the same need holds, even on the similar search's first run", () => {
  const need = { id: "need-invented-1", name: "Contract managers" },
    other = { id: "need-invented-2", name: "Site managers" };
  const line = id => ({ id: `pdl-${id}`, pdl: true, name: "Invented Person" });
  const earlier = {
    need: 0,
    name: "Contract managers in Ghent",
    src: "LinkedIn",
    pdlPeople: [
      line("per_olgaolgaolgaolgaolgaolga"),
      line("per_ineseinesinesinesinesine"),
      ...Array.from({ length: 70 }, (_, i) => line(`per_${String(i).padStart(24, "0")}`))
    ]
  };
  const elsewhere = {
      need: 1,
      name: "Site managers",
      src: "LinkedIn",
      pdlPeople: [line("per_elsewhereelsewhereelsew")]
    },
    sim = { need: 0, name: "Like Olga", sim: { seeds: [] } };
  const X = {
    real: true,
    needs: [need, other],
    searches: [earlier, elsewhere, sim],
    groups: [],
    count: l => l.length,
    scoreOf: () => 0,
    save() {}
  };
  const K = { P: [] };
  const off = { addEventListener() {}, querySelector: () => null };
  for (const [k, value] of Object.entries({
    window: { addEventListener() {} },
    document: off,
    location: { search: "" },
    addEventListener() {}
  }))
    Object.defineProperty(globalThis, k, { value, configurable: true });
  words();
  data();
  Object.assign(shared, { O01: () => X });
  needs();
  Object.assign(O01NEEDPPL, {
    of: n => ({ all: n === need ? [{ pdl: true, xf: 1, id: "pdl-per_keptkeptkeptkeptkeptkept" }] : [] }),
    who: () => null,
    step: () => 0
  });
  const held = JSON.parse(JSON.stringify(simHeld(part(K), part({ at: 2, people: [] }))));
  for (const id of [
    "per_olgaolgaolgaolgaolgaolga",
    "per_ineseinesinesinesinesine",
    "per_keptkeptkeptkeptkeptkept",
    `per_${String(69).padStart(24, "0")}`
  ])
    assert.ok(held.includes(id), `${id} is left out`);
  assert.ok(!held.includes("per_elsewhereelsewhereelsew"), "another need's people are not this need's");
  const src = fs.readFileSync(path.join(HERE, "searches/similar-run.ts"), "utf8"),
    ask = src.slice(src.indexOf("function askSim("), src.indexOf("function simRead("));
  assert.ok(
    ask.includes("const held = simHeld(K, S);") && ask.includes("exclude: held"),
    "the run's request leaves out what the need holds"
  );
  assert.ok(
    ask.includes("S.runKey ||= pressKey();") && ask.includes("key: S.runKey"),
    "the run's request carries the key of its press, kept until the server answers"
  );
});
