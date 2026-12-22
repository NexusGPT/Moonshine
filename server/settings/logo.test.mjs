/* The product's logo in the settings: a picture file under brand/ or public/ (.svg, .png or .webp).
   The logo paths below are invented; no file is read (the schema only). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { settingsSchema } from "./schema.mjs";

const logo = settingsSchema.shape.product.shape.logo;
const ok = v => logo.safeParse(v).success;

test("a logo under brand/ or public/ is accepted", () => {
  for (const v of ["brand/test-logo.svg", "brand/marks/agency.png", "public/app/_data/my-logo.svg", "public/x.webp"])
    assert.equal(ok(v), true, v);
});

test("a logo elsewhere, outside the root or of another type is refused, with the sentence that names both folders", () => {
  for (const v of [
    "server/x.svg",
    "/brand/x.svg",
    "brand/../server/x.svg",
    "public/../../x.png",
    "brand/x.gif",
    "brand/.svg",
    "brand/"
  ])
    assert.equal(ok(v), false, v);
  assert.equal(
    logo.safeParse("server/x.svg").error?.issues[0].message,
    "a picture file under brand/ or public/ (.svg, .png or .webp)"
  );
});
