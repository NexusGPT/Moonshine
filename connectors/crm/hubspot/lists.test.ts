/* HubSpot's contact lists (lists.ts): every list with its size, and the contacts of one, a page at a time. Every name, number and
   key is invented; nothing is called. Run: node --test connectors/crm/hubspot/lists.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createHubspot } from "./index.ts";

const LISTS = "/crm/lists/2026-09";
const BATCH = "/crm/objects/2026-09/contacts/batch/read";
type Asked = { call: string; query: { [name: string]: string }; body: { [field: string]: unknown } | null };
type Answer = object | number;

/** The connector on an account that answers these: by method and path, a function given the question, or one answer. */
function on(answers: { [call: string]: Answer | ((asked: Asked) => Answer) }) {
  const asked: Asked[] = [];
  const c = createHubspot({
    key: "invented-key-5555",
    own: { page_size: 2 },
    fetch: async (address, init) => {
      const { pathname, searchParams } = new URL(address);
      const one: Asked = {
        call: `${init.method} ${pathname}`,
        query: Object.fromEntries(searchParams),
        body: typeof init.body === "string" ? JSON.parse(init.body) : null
      };
      asked.push(one);
      const given = answers[one.call];
      const answer = typeof given === "function" ? given(one) : given;
      return typeof answer === "number"
        ? Response.json({ category: "INVENTED" }, { status: answer })
        : Response.json(answer);
    }
  });
  return { c, asked, calls: () => asked.map(a => a.call) };
}
const list = (listId: string, name: string, size?: unknown) => ({
  listId,
  name,
  processingStatus: "COMPLETE",
  additionalProperties: { hs_list_size: size }
});
const contact = (id: string) => ({ id, properties: { firstname: "Maelis", lastname: `Drovanek-${id}` } });
const WHOLE = { list: { processingStatus: "COMPLETE" } };

test("every page of the lists, by name, with the size as a number, or null when HubSpot gives none", async () => {
  const { c, asked } = on({
    [`POST ${LISTS}/search`]: ({ body }) =>
      body?.offset === 0
        ? { lists: [list("12", "Newsletter", "40"), list("7", "Candidates", "180")], hasMore: true, offset: 2 }
        : {
            lists: [list("9", "Alumni", ""), { ...list("8", "Old"), deletedAt: "2026-12-01T00:00:00Z" }],
            hasMore: false
          }
  });
  assert.deepEqual(await c.groups(), [
    { id: "9", label: "Alumni", people: null },
    { id: "7", label: "Candidates", people: 180 },
    { id: "12", label: "Newsletter", people: 40 }
  ]);
  assert.deepEqual(asked[0].body, {
    objectTypeId: "0-1",
    listIds: [],
    processingTypes: [],
    additionalProperties: ["hs_list_size"],
    offset: 0,
    count: 500
  });
  assert.equal(asked[1].body?.offset, 2);
});

test("the people of a list: the list first, then a page of members and one read of their contacts", async () => {
  const { c, asked, calls } = on({
    [`GET ${LISTS}/7`]: WHOLE,
    [`GET ${LISTS}/7/memberships`]: ({ query }) =>
      query.after
        ? { results: [{ recordId: "51003" }] }
        : { results: [{ recordId: "51001" }, { recordId: "51002" }], paging: { next: { after: "NTEwMDI=" } } },
    [`POST ${BATCH}`]: ({ body }) => ({
      results: Array.isArray(body?.inputs) ? body.inputs.map(({ id }) => contact(id)) : []
    })
  });
  const first = await c.listPeople({ group: "7" });
  assert.deepEqual(
    [first.items.map(p => p.name), first.next],
    [["Maelis Drovanek-51001", "Maelis Drovanek-51002"], "NTEwMDI="]
  );
  const last = await c.listPeople({ group: "7", after: "NTEwMDI=" });
  assert.deepEqual([last.items.map(p => p.id), last.next], [["51003"], null]);
  const page = [`GET ${LISTS}/7/memberships`, `POST ${BATCH}`];
  assert.deepEqual(calls(), [`GET ${LISTS}/7`, ...page, ...page]);
  assert.deepEqual(asked[1].query, { limit: "2" });
  assert.deepEqual(asked[2].body?.inputs, [{ id: "51001" }, { id: "51002" }]);
  assert.ok(Array.isArray(asked[2].body?.properties) && asked[2].body.properties.includes("email"));
});

test("a list with nobody in it reads no contact", async () => {
  const { c, calls } = on({ [`GET ${LISTS}/7`]: WHOLE, [`GET ${LISTS}/7/memberships`]: { results: [] } });
  assert.deepEqual(await c.listPeople({ group: "7" }), { items: [], next: null });
  assert.equal(calls().length, 2);
});

test("a deleted list is not found, one still being built is not read, and a missing permission is named", async () => {
  const refusals: [Answer, object][] = [
    [404, { code: "not-found" }],
    [{ list: { processingStatus: "COMPLETE", deletedAt: "2026-12-01T00:00:00Z" } }, { code: "not-found" }],
    [{ list: { processingStatus: "PROCESSING" } }, { code: "unavailable" }],
    [403, { code: "refused", missing: ["crm.lists.read"] }],
    [{ results: [] }, { code: "invalid" }]
  ];
  for (const [answer, error] of refusals) {
    const { c, calls } = on({ [`GET ${LISTS}/7`]: answer });
    await assert.rejects(c.listPeople({ group: "7" }), error);
    assert.equal(calls().length, 1);
  }
  await assert.rejects(on({ [`POST ${LISTS}/search`]: 403 }).c.groups(), {
    code: "refused",
    missing: ["crm.lists.read"]
  });
});
