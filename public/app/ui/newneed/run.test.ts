/* The first run of a new need is read a page at a time (run.ts). Invented people only.
   Run: node --test public/app/ui/newneed/run.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";

const plain = { addEventListener() {}, body: { dataset: {} } };
const answers: object[] = [],
  asked: string[] = [];
for (const [name, value] of Object.entries({
  window: plain,
  document: plain,
  location: { search: "?nostore=1" },
  fetch: async (_url: string, init: { body: string }) => {
    asked.push(init.body);
    return Response.json(answers.shift() ?? {});
  }
}))
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const { pages } = await import("./run.ts");

const page = (n: number, status: string, more: object = {}) => ({
  ...{ runId: "run-invented", status, at: `2026-12-01T09:00:0${n}.000Z` },
  people: [{ id: `inv-${n}`, name: `Invented Person ${n}` }],
  ...more
});
/** the people each answer brought, in the order the need gets them */
async function read(first: Parameters<typeof pages>[0], ...rest: object[]) {
  answers.splice(0, answers.length, ...rest);
  asked.length = 0;
  const got: (string | undefined)[] = [];
  for await (const a of pages(first)) got.push(...(a.people ?? []).map(p => p.name));
  return got;
}

test("a run is read to its end, one page a request, each page handed on before the next is asked", async () => {
  const names = await read(page(1, "running"), page(2, "running"), page(3, "done"));
  assert.deepEqual(names, ["Invented Person 1", "Invented Person 2", "Invented Person 3"]);
  assert.deepEqual(asked, [JSON.stringify({ runId: "run-invented" }), JSON.stringify({ runId: "run-invented" })]);
});

test("a run that waits, or that another request reads, is left to the server", async () => {
  assert.equal((await read(page(1, "running", { waiting: true }))).length, 1);
  assert.equal(asked.length, 0);
  assert.equal((await read(page(1, "running"), page(1, "running", { people: [] }))).length, 1);
  assert.equal(asked.length, 1);
});
