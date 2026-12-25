/* The open needs: both open states are read a page at a time, and every row read is answered. Invented rows, no call. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { listNeeds } from "../../connector/reads.ts";

const rows = (state: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: String(state * 1000 + i + 1),
    type: "opportunity",
    attributes: { title: `Invented need ${i}`, state, creationDate: "2026-12-01T10:00:00+0100" },
    relationships: {}
  }));

test("listNeeds open: 70 leads and 50 open needs come back as 120 needs, none twice", async () => {
  const held = new Map([
    [0, rows(0, 70)],
    [5, rows(5, 50)]
  ]);
  const execute = async (_action: string, input: { [name: string]: unknown }) => {
    const all = held.get(Number(input.opportunityStates)) ?? [];
    const from = (Number(input.page) - 1) * Number(input.maxResults);
    return {
      meta: { totals: { rows: all.length } },
      data: all.slice(from, from + Number(input.maxResults)),
      included: []
    };
  };
  const ids: string[] = [];
  let after: string | null = null;
  do {
    const page: Awaited<ReturnType<typeof listNeeds>> = await listNeeds(
      { execute, now: () => new Date("2026-12-10T12:00:00Z") },
      { state: "open", ...(after ? { after } : {}) }
    );
    ids.push(...page.items.map(n => n.id));
    after = page.next;
  } while (after);
  assert.equal(ids.length, 120);
  assert.equal(new Set(ids).size, 120);
});
