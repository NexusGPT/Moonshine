/* The rules and the state of a big table (rules.ts, model.ts), without a page: what is filtered, sorted, grouped, kept and exported. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { tableModel, type Spec } from "./model.ts";
import { csvCell, csvOf } from "./rules.ts";

type P = { id: number; name: string; step: string; score: number | null; skills: string[]; skipped?: boolean };
const PEOPLE: P[] = [
  { id: 1, name: "Ada", step: "Sourced", score: 91, skills: ["Python", "SQL"] },
  { id: 2, name: "Bo", step: "Contacted", score: 47, skills: ["Go"] },
  { id: 3, name: "Cy", step: "Selected", score: 65, skills: [] },
  { id: 4, name: "Di", step: "Sourced", score: null, skills: ["python"], skipped: true }
];
let drawn = 0;
const model = (more: Partial<Spec<P>> = {}) =>
  tableModel<P>({
    id: "t",
    title: "People",
    file: "people",
    noun: ["person", "people"],
    cols: () => [
      {
        id: "step",
        g: "Pipeline",
        l: "Status",
        w: 100,
        t: "enum",
        opts: ["Sourced", "Selected", "Contacted"],
        group: true,
        v: p => p.step
      },
      { id: "score", g: "Match", l: "Score", w: 60, t: "num", v: p => p.score },
      { id: "skills", g: "Background", l: "Skills", w: 200, t: "list", v: p => p.skills },
      { id: "more", g: "Background", l: "More", w: 200, v: () => "" }
    ],
    name: { l: "Name", g: "Person", w: 200, v: p => p.name },
    rows: () => PEOPLE,
    key: p => p.id,
    always: p => !!p.skipped,
    views: [
      { id: "all", name: "All", st: { f: [], sort: [{ k: "score", d: -1 }], group: null, hide: [] } },
      { id: "best", name: "Best", st: { f: [{ c: "score", op: "gte", v: "60" }], sort: [], group: null, hide: [] } }
    ],
    edits: "step",
    open: () => {},
    redraw: () => void drawn++,
    ...more
  });
const names = (t: ReturnType<typeof model>) => t.look().rows.map(p => p.name);

test("the first view sorts, and a line that always goes last does so in every sort", () => {
  const t = model();
  assert.deepEqual(names(t), ["Ada", "Cy", "Bo", "Di"]);
  t.sortBy("score", false);
  assert.deepEqual(names(t), ["Bo", "Cy", "Ada", "Di"]);
  t.sortBy("name", false);
  assert.deepEqual(names(t), ["Ada", "Bo", "Cy", "Di"]);
});

test("a column nobody has anything in leaves its room to another one, and comes back with its first value", () => {
  const people = PEOPLE.map(p => ({ ...p, owner: "" })),
    col = (id: string, w: number) => ({ id, g: "Background", l: id, w, t: "text" as const });
  const t = tableModel<P & { owner: string }>({
    id: "t",
    title: "People",
    file: "people",
    noun: ["person", "people"],
    cols: () => [
      { ...col("owner", 90), v: p => p.owner, full: p => !!p.owner },
      { ...col("skills", 100), t: "list", v: p => p.skills, full: p => !!p.skills.length, grow: true }
    ],
    name: { l: "Name", g: "Person", w: 200, v: p => p.name },
    rows: () => people,
    key: p => p.id,
    views: [{ id: "all", name: "All", st: { f: [], sort: [], group: null, hide: [] } }],
    open: () => {},
    redraw: () => {}
  });
  const vis = () => t.look().vis.map(c => [c.id, c.w]);
  assert.deepEqual(vis(), [["skills", 190]]);
  assert.deepEqual([...t.look().bare], ["owner"], "the menu of columns says so");
  t.sortBy("owner", false);
  assert.equal(vis().length, 2, "a column that sorts is on screen");
  t.sortBy("name", false);
  people[0].owner = "Ada";
  assert.deepEqual(vis(), [
    ["owner", 90],
    ["skills", 100]
  ]);
  people[0].owner = "";
  assert.equal(vis().length, 2, "once drawn it stays: a search does not move the columns");
});

test("a sort by a list of steps follows the steps, and a second level is added with shift", () => {
  const t = model();
  t.sortBy("step", false);
  t.sortBy("score", true);
  assert.deepEqual(t.state.sort, [
    { k: "step", d: 1 },
    { k: "score", d: -1 }
  ]);
  assert.deepEqual(names(t), ["Ada", "Cy", "Bo", "Di"]);
});

test("filters: a number held back stays, one of a few, words in a list whatever their case", () => {
  const t = model();
  t.view("best");
  assert.deepEqual(names(t).sort(), ["Ada", "Cy", "Di"]);
  t.view("all");
  t.pick("step", ["Sourced", "Contacted"]);
  assert.deepEqual(names(t), ["Ada", "Bo", "Di"]);
  t.pick("step", []);
  t.find("PYTHON");
  assert.deepEqual(names(t), ["Ada", "Di"]);
  assert.deepEqual(
    t.suggest(t.look().C, PEOPLE).map(s => [s.c, s.op, s.n]),
    [["skills", "has", 2]]
  );
  t.clear();
  assert.equal(names(t).length, 4);
});

test("a new filter starts with nothing picked and hides nobody, and changing its column starts it again", () => {
  const t = model();
  t.addFilter();
  assert.deepEqual(t.state.f, [{ c: "step", op: "in", v: [] }]);
  assert.equal(names(t).length, 4);
  t.setFilter(0, { c: "score" });
  assert.deepEqual(t.state.f, [{ c: "score", op: "gte", v: "" }]);
  assert.equal(names(t).length, 4, "a filter with no value yet hides nobody");
});

test("groups stand in the order of the steps; a folded group keeps its count and its lines leave the keys", () => {
  const t = model();
  t.group("step");
  assert.deepEqual([...t.look().groups.keys()], ["Sourced", "Selected", "Contacted"]);
  t.fold("Sourced");
  const { groups, shown } = t.look();
  assert.equal(groups.get("Sourced")?.length, 2);
  assert.deepEqual(
    shown.map(p => p.name),
    ["Cy", "Bo"]
  );
});

test("a column moves inside its category only", () => {
  const t = model(),
    ids = () => t.look().C.map(c => c.id);
  t.move("more", "skills");
  assert.deepEqual(ids(), ["step", "score", "more", "skills"]);
  t.move("more", "score");
  assert.deepEqual(ids(), ["step", "score", "more", "skills"]);
  t.resetColumns();
  assert.deepEqual(ids(), ["step", "score", "skills", "more"]);
});

test("a view is changed once its filters, sort, groups or columns differ, and can be saved and deleted", () => {
  const t = model();
  assert.equal(t.look().changed, false);
  t.show("skills", false);
  assert.equal(t.look().changed, true);
  t.saveView("Mine");
  assert.equal(t.look().changed, false);
  assert.equal(t.state.saved.length, 3);
  t.view("all");
  assert.equal(t.state.hide.size, 0);
  t.deleteView("v3");
  t.deleteView("all");
  assert.deepEqual(
    t.state.saved.map(v => v.id),
    ["all", "best"],
    "only a view a person saved can go"
  );
});

test("the file holds the shown columns, and quotes stay whole", async () => {
  const t = model({ rows: () => [{ ...PEOPLE[0], name: 'Ada "A" Lo' }, PEOPLE[1]] });
  t.show("more", false);
  const { head, lines } = await t.sheet("view");
  assert.equal(
    csvOf([head, ...lines]),
    '"Name","Status","Score","Skills"\n"Ada ""A"" Lo","Sourced","91","Python; SQL"\n"Bo","Contacted","47","Go"'
  );
  assert.equal(csvCell("=HYPERLINK(1)"), `"'=HYPERLINK(1)"`, "a name is never run as a formula");
  assert.equal(csvCell(-3), '"-3"');
  t.tick([2], true);
  assert.equal((await t.sheet("ticked")).lines.length, 1);
});

test("a change waits for the page: no changes nothing, yes clears the ticks", async () => {
  const done: unknown[] = [];
  let yes = false;
  const t = model({
    beforeEdit: () => Promise.resolve(yes),
    edit: (ids, v, bulk) => void done.push([ids, v, bulk])
  });
  t.tick([1, 2], true);
  assert.equal(await t.edit([1, 2], "Selected", true), null);
  assert.deepEqual([done.length, t.state.tick.size], [0, 2]);
  yes = true;
  assert.equal(await t.edit([1, 2], "Selected", true), "2 people moved to Selected");
  assert.deepEqual([done, t.state.tick.size], [[[[1, 2], "Selected", true]], 0]);
});

test("the keys move the line in focus, tick it and stop at both ends", () => {
  const t = model(),
    e = { preventDefault() {} };
  t.look();
  t.key("j", e);
  t.key("j", e);
  assert.equal(t.state.foc, 3);
  t.key("x", e);
  assert.deepEqual([...t.state.tick], [3]);
  for (let i = 0; i < 9; i++) t.key("k", e);
  assert.equal(t.state.foc, 1);
  t.key("f", e);
  assert.equal(t.state.menu, "filter");
  assert.ok(t.esc() && t.esc() && t.esc());
  assert.equal(t.esc(), false);
  assert.ok(drawn);
});

test("a table read from a server asks each question once, and shows the answer as it came", () => {
  const asked: string[] = [];
  let ready = false;
  const t = model({
    remote: {
      rows: () => (ready ? PEOPLE.slice(1, 3) : []),
      found: () => (ready ? 2 : null),
      all: () => 40,
      viewCount: () => 7,
      failed: () => "",
      ask: s => void asked.push(JSON.stringify([s.q, s.f, s.view])),
      more: () => {},
      values: async () => [],
      line: id => PEOPLE.find(p => p.id === id),
      every: async () => PEOPLE,
      filter: ["step"],
      sort: ["score"],
      parts: () => null
    }
  });
  assert.equal(t.look().wait, true);
  ready = true;
  const now = t.look();
  assert.deepEqual([now.wait, now.found, now.total], [false, 2, 40]);
  /* the order is the server's, not the one of the view */
  assert.deepEqual(names(t), ["Bo", "Cy"]);
  assert.deepEqual(
    t.filterable(now.C).map(c => c.id),
    ["step"]
  );
  const before = asked.length;
  t.pick("step", ["Sourced"]);
  assert.equal(asked.length, before + 1);
  assert.match(asked[before], /"Sourced"/);
});
