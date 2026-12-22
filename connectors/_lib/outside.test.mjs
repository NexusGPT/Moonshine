/* Reading an outside answer never refuses it. Run: node --test connectors/_lib/outside.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { bool, maybe, num, records, str } from "./outside.mjs";

const Row = z.object({ id: str, total: num, on: bool }).catch({});
const Page = z.object({ data: maybe(z.array(Row)) }).catch({});

test("a missing field, one of another type and an unknown one leave the rest of the answer readable", () => {
  const { data } = Page.parse({ data: [{ id: "a", total: "3", on: null, added: 1 }, null, "text", { total: 2 }] });
  assert.deepEqual(
    data?.map(x => [x.id, x.total, x.on]),
    [
      ["a", undefined, undefined],
      [undefined, undefined, undefined],
      [undefined, undefined, undefined],
      [undefined, 2, undefined]
    ]
  );
});

test("an answer that is not an object, or holds no list, reads as nothing", () => {
  for (const v of [null, undefined, "text", 5, [], { data: null }, { data: {} }])
    assert.equal(Page.parse(v).data, undefined);
  assert.deepEqual(records([{ a: 1 }, null, [], "x"]), [{ a: 1 }]);
  assert.deepEqual(records("x"), []);
});
