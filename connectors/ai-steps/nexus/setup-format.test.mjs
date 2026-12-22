/* The set-up's rewriting of a step's output format (setup.mjs writeOut, fieldMap, simplify): references written out, prefixItems,
   a circle refused, a long group of forms simplified. Invented schemas only; no call leaves this machine.
   Run: node --test connectors/ai-steps/nexus/setup-format.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { writeOut, fieldMap, simplify } from "./setup.mjs";

/** A value known to be an object of fields (not null, not a list). @param {import("../../../server/connectors/contracts/_shapes.mjs").Json | undefined} v @returns {import("../../../server/connectors/contracts/_shapes.mjs").JsonObject} */
const mapOf = v => {
  assert.ok(v !== null && typeof v === "object" && !Array.isArray(v));
  return v;
};

test("writeOut: every reference is written out in full at any depth, its own fields kept beside it", () => {
  const schema = {
    type: "object",
    properties: {
      a: { $ref: "#/$defs/outer", description: "invented" },
      b: { type: "array", items: { $ref: "#/definitions/leaf" } }
    },
    $defs: {
      outer: { type: "object", properties: { inner: { type: "array", items: { $ref: "#/$defs/leaf2" } } } },
      leaf2: { type: "string" }
    },
    definitions: { leaf: { type: "number" } }
  };
  const w = writeOut(schema, "fixture-echo");
  assert.equal(w.refs, 3);
  assert.equal(w.lists, 0);
  assert.deepEqual(fieldMap(w.schema), {
    a: { type: "object", properties: { inner: { type: "array", items: { type: "string" } } }, description: "invented" },
    b: { type: "array", items: { type: "number" } }
  });
  assert.ok(!JSON.stringify(w.schema).includes("$ref"));
  assert.ok("$ref" in schema.properties.a, "the step's own schema is not changed");
});

test("writeOut: a format that refers to itself in a circle stops the set-up in a plain sentence naming the step", () => {
  const schema = {
    type: "object",
    properties: { a: { $ref: "#/$defs/x" } },
    $defs: {
      x: { type: "object", properties: { y: { $ref: "#/$defs/y" } } },
      y: { type: "array", items: { $ref: "#/$defs/x" } }
    }
  };
  assert.throws(
    () => writeOut(schema, "invented-step"),
    e =>
      e instanceof Error &&
      "code" in e &&
      e.name === "ConnectorError" &&
      e.code === "invalid" &&
      /the step invented-step/.test(e.message) &&
      /circle/.test(e.message)
  );
  assert.throws(
    () => writeOut({ properties: { a: { $ref: "#/$defs/none" } } }, "invented-step"),
    /the step invented-step .*#\/\$defs\/none/
  );
});

test("writeOut: a list written with prefixItems becomes items with anyOf of its forms, minItems and maxItems the count when closed", () => {
  const closed = writeOut(
    {
      properties: {
        l: { type: "array", prefixItems: [{ type: "integer" }, { type: "string" }, { type: "integer" }], items: false }
      }
    },
    "fixture-echo"
  );
  assert.equal(closed.lists, 1);
  assert.ok(closed.schema != null);
  assert.deepEqual(mapOf(mapOf(closed.schema).properties).l, {
    type: "array",
    items: { anyOf: [{ type: "integer" }, { type: "string" }] },
    minItems: 3,
    maxItems: 3
  });
  const same = writeOut(
    {
      properties: { l: { type: "array", prefixItems: [{ $ref: "#/$defs/n" }, { $ref: "#/$defs/n" }] } },
      $defs: { n: { type: "number" } }
    },
    "fixture-echo"
  );
  assert.ok(same.schema != null);
  assert.deepEqual(mapOf(mapOf(same.schema).properties).l, { type: "array", items: { type: "number" } });
  assert.deepEqual([same.refs, same.lists], [2, 1]);
  const open = writeOut(
    { properties: { l: { type: "array", prefixItems: [{ type: "integer" }], items: { type: "string" } } } },
    "fixture-echo"
  );
  assert.ok(open.schema != null);
  assert.deepEqual(mapOf(mapOf(open.schema).properties).l, {
    type: "array",
    items: { anyOf: [{ type: "integer" }, { type: "string" }] }
  });
});

test("simplify: past the limit, a group of alternative object forms becomes one object form holding every property, nested groups the same; within it the format is kept", () => {
  /** @param {string} factor @returns {import("../../../server/connectors/contracts/_shapes.mjs").Json} */
  const mark = factor => ({
    oneOf: [
      {
        type: "object",
        additionalProperties: false,
        required: ["factor", "mark", "line"],
        properties: {
          factor: { const: factor },
          mark: { type: "integer", minimum: 0, maximum: 4 },
          line: { type: "string", minLength: 1 }
        }
      },
      {
        type: "object",
        additionalProperties: false,
        required: ["factor", "mark"],
        properties: { factor: { const: factor }, mark: { type: "null" }, note: { type: "string" } }
      }
    ]
  });
  const label = { anyOf: [{ type: "string" }, { type: "null" }] };
  const schema = {
    type: "object",
    properties: { marks: { type: "array", items: { anyOf: [mark("a"), mark("b"), mark("c"), mark("d")] } }, label }
  };
  const s = simplify(schema);
  assert.deepEqual(
    [s.before, s.after, s.simplified],
    [14, 2, true],
    "4 + 4 x 2 + 2 alternatives, then only the label's 2"
  );
  assert.ok(s.schema != null);
  assert.deepEqual(mapOf(mapOf(mapOf(s.schema).properties).marks).items, {
    type: "object",
    additionalProperties: false,
    required: ["factor", "mark"],
    properties: {
      factor: { type: "string", enum: ["a", "b", "c", "d"] },
      mark: { type: ["integer", "null"] },
      line: { type: "string", minLength: 1 },
      note: { type: "string" }
    }
  });
  assert.ok(s.schema != null);
  assert.deepEqual(mapOf(mapOf(s.schema).properties).label, label, "a group of forms that are not objects is kept");
  assert.equal(schema.properties.marks.items.anyOf.length, 4, "the step's own schema is not changed");
  const small = simplify({ properties: { marks: { type: "array", items: mark("a") }, label } });
  assert.deepEqual([small.before, small.after, small.simplified], [4, 4, false]);
  assert.ok(small.schema != null);
  assert.deepEqual(mapOf(mapOf(mapOf(small.schema).properties).marks).items, mark("a"));
});
