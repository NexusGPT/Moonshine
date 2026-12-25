/* Reading a CSV file (csv.ts). Pure, invented data only.
   Run: node --test server/app/usecases/import/tests/csv.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { csvOf } from "../../../../../public/app/ui/table/rules.ts";
import { readCsv } from "../csv.ts";

const read = (text: string) => readCsv(text, 100);
const cells = (text: string) => {
  const { headings, lines } = read(text);
  return [headings, ...lines.map(l => (l.broken ? "broken" : l.cells))];
};

test("a comma, a semicolon, a tab, and the separator a spreadsheet says", () => {
  const same = [
    ["Name", "Town"],
    ["Ann Oru", "Ghent"]
  ];
  assert.deepEqual(cells("Name,Town\nAnn Oru,Ghent\n"), same);
  assert.deepEqual(cells("Name;Town\r\nAnn Oru;Ghent\r\n"), same);
  assert.deepEqual(cells("Name\tTown\rAnn Oru\tGhent\r"), same);
  assert.deepEqual(cells("\uFEFFName;Town\nAnn Oru;Ghent"), same, "with the mark of its encoding");
  assert.deepEqual(cells("sep=;\nName;Town, land\nAnn, Oru;Ghent, BE\n"), [
    ["Name", "Town, land"],
    ["Ann, Oru", "Ghent, BE"]
  ]);
  assert.equal(read("sep=;\nName;Town\nAnn Oru;Ghent\n").lines[0].line, 3, "the number of the line in the file");
  assert.deepEqual(
    cells("Name;Skills\nAnn Oru;a,b\nBo Lim;c,d,e\n"),
    [
      ["Name", "Skills"],
      ["Ann Oru", "a,b"],
      ["Bo Lim", "c,d,e"]
    ],
    "a comma inside the values does not win"
  );
});

test("one column needs no separator, and a line with nothing in it is no line", () => {
  assert.deepEqual(cells("Name\nAnn Oru\n\n  \nBo Lim\n"), [["Name"], ["Ann Oru"], ["Bo Lim"]]);
  assert.deepEqual(cells("Name\nOru, Ann\nLim, Bo\n"), [["Name"], ["Oru, Ann"], ["Lim, Bo"]]);
  assert.deepEqual(cells("Name,Town\n,\n,,,\n"), [["Name", "Town"]]);
  assert.deepEqual(read(""), { headings: [], lines: [] });
});

test("quotes hold separators, quotes and line breaks, and a line keeps the number it starts on", () => {
  const { lines } = read('Name,Note\n"Oru, Ann","said ""yes""\r\nthen left"\nBo Lim,\n');
  assert.deepEqual(lines, [
    { line: 2, cells: ["Oru, Ann", 'said "yes"\r\nthen left'], broken: false },
    { line: 4, cells: ["Bo Lim", ""], broken: false }
  ]);
  assert.deepEqual(cells('Name,Note\n"Ann" Oru,5" pipe\n'), [
    ["Name", "Note"],
    ["Ann Oru", '5" pipe']
  ]);
});

test("a quote never closed spoils its own line only", () => {
  const { lines } = read('Name,Town\n"Ann Oru,Ghent\nBo Lim,Lyon\n"Cy ""Dee"" Vo",Bonn\n"Di Fa","Rome"\n');
  assert.deepEqual(
    lines.map(l => [l.line, l.broken ? "broken" : l.cells[0]]),
    [
      [2, "broken"],
      [3, "Bo Lim"],
      [4, 'Cy "Dee" Vo'],
      [5, "Di Fa"]
    ]
  );
});

test("more filled cells than headings is broken, fewer are empty ones, and a cut last line is broken", () => {
  assert.deepEqual(cells("Name,Town\nAnn Oru,Ghent,BE\nBo Lim\nCy Vo,Bonn,,\n"), [
    ["Name", "Town"],
    "broken",
    ["Bo Lim"],
    ["Cy Vo", "Bonn", "", ""]
  ]);
  assert.deepEqual(cells("Name,Town\nAnn Oru,Ghent\nBo L"), [["Name", "Town"], ["Ann Oru", "Ghent"], "broken"]);
  assert.deepEqual(cells("Name,Town\nAnn Oru,Ghent"), [
    ["Name", "Town"],
    ["Ann Oru", "Ghent"]
  ]);
});

test("a file the app wrote comes back as it was", () => {
  const lines = [
    ["Name", "Skills", "Note"],
    ['Ann "Ace" Oru', "a, b; c", "two\nlines"],
    ["Bo Lim", "", " "]
  ];
  assert.deepEqual(cells(csvOf(lines)), lines);
});

test("a file made to be slow is read in one pass", () => {
  const max = 1_000_000;
  for (const text of [
    '"a\n'.repeat(500_000),
    `${'"a""\n'.repeat(300_000)}`,
    '"'.repeat(1_500_000),
    ",".repeat(1_500_000)
  ]) {
    const t = performance.now();
    readCsv(text, max);
    assert.ok(performance.now() - t < 3000, `${Math.round(performance.now() - t)} ms`);
  }
});
