/* The marks of companies with no logo and people with no photo. Invented names only. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HUES, SHAPES, TURNS, hueOf, markOf, shapeOf, turnOf } from "./mark.ts";

test("a name has one mark, however it is typed", () => {
  for (const other of ["LUMENHAL SAS", " lumenhal sas ", "Lümenhal Sas"]) {
    assert.equal(hueOf(other), hueOf("Lumenhal SAS"));
    assert.equal(markOf(other), markOf("Lumenhal SAS"));
  }
  assert.ok(markOf(undefined), "no name draws one too");
});

test("the marks spread over every colour and shape, look-alike names with them", () => {
  const seen = new Map<string, number>(),
    pairs = HUES * SHAPES.length * TURNS;
  for (let i = 0; i < pairs * 20; i++) {
    const n = `Client ${i}`,
      mark = [hueOf(n), shapeOf(n), turnOf(n)].join("-");
    seen.set(mark, (seen.get(mark) ?? 0) + 1);
  }
  assert.equal(seen.size, pairs, "every mark is drawn");
  assert.ok(Math.max(...seen.values()) <= 50, "none is drawn far past its share");
  const sample = ["Brivane Group", "Kadenwyck", "Lumenhal SAS", "Ostrelle SA", "Talmerei"];
  assert.equal(new Set(sample.map(hueOf)).size, sample.length, "the clients of the sample differ at a glance");
});

test("each colour is in the stylesheet, and is dark enough to read a mark and initials on", () => {
  const css = readFileSync(new URL("./base.css", import.meta.url), "utf8"),
    rgb = (hex: string) => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)),
    light = (c: number[]) =>
      c
        .map(v => v / 255)
        .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0),
    contrast = (a: number[], b: number[]) => {
      const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
      return (x + 0.05) / (y + 0.05);
    },
    mix = (a: number[], part: number, b: number) => a.map(v => v * part + b * (1 - part));
  const hues = [...css.matchAll(/\[data-hue="(\d)"\] \{\s*--hue: (#[0-9a-f]{6})/g)];
  assert.deepEqual(
    hues.map(h => Number(h[1])),
    Array.from({ length: HUES }, (_, i) => i)
  );
  for (const [, , hex] of hues) {
    assert.ok(contrast(rgb(hex), rgb("#fbf4e6")) >= 4.5, `${hex}: the mark`);
    assert.ok(contrast(mix(rgb(hex), 0.88, 0), mix(rgb(hex), 0.2, 255)) >= 4.5, `${hex}: the initials`);
  }
});
