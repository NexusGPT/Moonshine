// A person's file read through the file-reading connector (server/connectors/contracts/file-reading.ts): the contracts' fixture
// connector (server/connectors/fixtures/file-reading, invented data), invented people and invented files kept through
// person-files.ts savePersonFile, a scratch database made and dropped by the test (./scratch-db.ts).
// node --test server/app/files/file-reading.test.ts
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeScratch, captureConsole } from "./scratch-db.ts";
import { ensureCrmCopy, ensureState } from "../crm-copy/schema.ts";
import * as PF from "./person-files.ts";
import * as PT from "./person-file-text.ts";
import fixtureReader from "../../connectors/fixtures/file-reading/index.mjs";
import contract from "../../connectors/contracts/file-reading.ts";
import { ConnectorError } from "../../connectors/errors.ts";
import { forgetSettings } from "../../settings/load.ts";
import { forgetConnectors } from "../../connectors/registry.ts";

const cap = captureConsole();
let scratch, db;
const PEOPLE = [
  ["candidate:9501", "Wendeline", "Ostrakova-Pell"],
  ["resource:9502", "Casimir", "Thornbury-Vale"]
];
const FIXTURE_TEXT = (await fixtureReader.read({ name: "x.pdf", type: "pdf", base64: "" })).text;
const pdf = seed =>
  Buffer.concat([
    Buffer.from("%PDF-1.4\n"),
    Buffer.from(`invented pdf body ${seed} `.repeat(40)),
    Buffer.from("\n%%EOF\n")
  ]);
const docx = seed =>
  Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(`invented word body ${seed} `.repeat(20))]);
const doc = () =>
  Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.from("invented old word body")]);
const keep = async (person, name, bytes) => {
  const r = await PF.savePersonFile(db, { person, name, bytes, at: "2026-12-08" });
  assert.equal(r.ok, true);
  assert.ok(r.id);
  return r.id;
};
const textRows = async () =>
  (await db.query("select key, value from app_state where left(key, 25) = '@server/person-file-text.' order by key"))
    .rows;
/** The fixture connector, with each call's input kept. */
const watched = (c = fixtureReader) => {
  const inputs: { name: string; type: string; base64: string }[] = [];
  return {
    inputs,
    connector: {
      label: c.label,
      read: async input => {
        inputs.push(input);
        return c.read(input);
      }
    }
  };
};

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await ensureState(db);
});
after(async () => {
  cap.restore();
  if (scratch) await scratch.drop();
});
beforeEach(async () => {
  await scratch.empty();
  await db.query("delete from app_state");
  for (const [id, first, last] of PEOPLE) {
    const [kind, n] = id.split(":");
    await db.query("insert into crm_person (id, kind, crm_id, first_name, last_name) values ($1, $2, $3, $4, $5)", [
      id,
      kind,
      n,
      first,
      last
    ]);
  }
});

test("F1 a PDF and a Word file are read through the fixture file-reading connector and their text kept once", async () => {
  const w = watched();
  const pdfBytes = pdf(1),
    docxBytes = docx(2);
  const a = await keep("candidate:9501", "cv_inv_9501_1.pdf", pdfBytes);
  const b = await keep("resource:9502", "cf_inv_9502_1.docx", docxBytes);
  const opts = PT.readerOptions(w.connector);
  const ra = await PT.fileText(db, a, opts),
    rb = await PT.fileText(db, b, opts);
  assert.equal(ra.code, "parsed");
  assert.equal(rb.code, "parsed");
  const read: [typeof ra, string][] = [
    [ra, "pdf"],
    [rb, "docx"]
  ];
  for (const [r, format] of read) {
    const { at, ...rest } = r.answer;
    assert.deepEqual(rest, {
      available: true,
      text: FIXTURE_TEXT,
      format,
      characters: [...FIXTURE_TEXT].length,
      ocr: false,
      cut: false
    });
  }
  assert.equal(w.inputs.length, 2);
  /* the bytes come through the server: the connector gets the kept file's own bytes, in the contract's input, and no address */
  const kept: [(typeof w.inputs)[number], Buffer, string][] = [
    [w.inputs[0], pdfBytes, "pdf"],
    [w.inputs[1], docxBytes, "docx"]
  ];
  for (const [input, bytes, type] of kept) {
    assert.equal(contract.functions.read.input.safeParse(input).success, true, JSON.stringify(Object.keys(input)));
    assert.deepEqual([input.name, input.type], [`file.${type}`, type], "the file's own name never leaves");
    assert.ok(Buffer.from(input.base64, "base64").equals(bytes));
    assert.ok(!/https?:|\/\//.test(JSON.stringify({ ...input, base64: "" })), "no address");
  }
  /* kept once: a second ask answers the kept text and calls nothing */
  const again = await PT.fileText(db, a, opts);
  assert.deepEqual([again.code, again.answer], ["kept", ra.answer]);
  assert.equal(w.inputs.length, 2, "no second call");
  const rows = await textRows();
  assert.deepEqual(
    rows.map(r => [r.key, r.value.text, r.value.format]),
    [
      [`@server/person-file-text.${a}`, FIXTURE_TEXT, "pdf"],
      [`@server/person-file-text.${b}`, FIXTURE_TEXT, "docx"]
    ].sort((x, y) => (x[0] < y[0] ? -1 : 1))
  );
});

test("F2 two callers of the same file at once share ONE call to the connector", async () => {
  const w = watched();
  const id = await keep("candidate:9501", "cv_inv_9501_2.pdf", pdf(3));
  const opts = PT.readerOptions(w.connector);
  const [x, y] = await Promise.all([PT.fileText(db, id, opts), PT.fileText(db, id, opts)]);
  assert.deepEqual(x, y);
  assert.equal(w.inputs.length, 1);
});

test("F3 a kept type the contract does not read (an old Word file) answers unsupported and calls nothing", async () => {
  const w = watched();
  const id = await keep("candidate:9501", "cv_inv_9501_3.doc", doc());
  const r = await PT.fileText(db, id, PT.readerOptions(w.connector));
  assert.deepEqual(r.answer, { available: false, reason: "unsupported" });
  assert.equal(w.inputs.length, 0);
  assert.deepEqual(await textRows(), []);
});

test("F4 a connector that throws answers its error word (else unavailable); an answer outside the contract answers malformed; nothing is kept and no text of it is logged", async () => {
  const id = await keep("candidate:9501", "cv_inv_9501_4.pdf", pdf(4));
  const cases: [() => Promise<{ text: string; pages: number }>, string][] = [
    [
      async () => {
        throw new ConnectorError("not-connected");
      },
      "not-connected"
    ],
    [
      async () => {
        throw new Error("far service text");
      },
      "unavailable"
    ],
    [async () => JSON.parse('{"text":5,"pages":1}'), "malformed"],
    [async () => JSON.parse('{"text":"x","pages":1,"extra":"far service text"}'), "malformed"]
  ];
  for (const [read, reason] of cases) {
    cap.lines.length = 0;
    const connector = { label: "x", read };
    const r = await PT.fileText(db, id, PT.readerOptions(connector));
    assert.deepEqual(r.answer, { available: false, reason });
    assert.ok(!cap.lines.join("\n").includes("far service"));
  }
  assert.deepEqual(await textRows(), []);
});

test("F5 with no reader set, the file-reading connector of the settings is used (the fixture settings)", async () => {
  const was = process.env.MOONSHINE_SETTINGS;
  process.env.MOONSHINE_SETTINGS = "server/connectors/fixtures/settings.yaml";
  forgetSettings();
  forgetConnectors();
  try {
    const id = await keep("resource:9502", "cf_inv_9502_5.docx", docx(5));
    const r = await PT.fileText(db, id, await PT.settingsReaderOptions());
    assert.equal(r.code, "parsed");
    assert.equal(r.answer.text, FIXTURE_TEXT);
  } finally {
    if (was === undefined) delete process.env.MOONSHINE_SETTINGS;
    else process.env.MOONSHINE_SETTINGS = was;
    forgetSettings();
    forgetConnectors();
  }
});

test("F6 the text of a Word file of a need (the need-file viewer's text view) goes through the file-reading connector; other types are refused", async () => {
  const w = watched();
  const bytes = docx(6);
  const r = await PT.wordText(w.connector, { name: "Invented need brief.docx", base64: bytes.toString("base64") });
  assert.deepEqual(r, { ok: true, text: FIXTURE_TEXT });
  assert.deepEqual([w.inputs[0].name, w.inputs[0].type], ["file.docx", "docx"]);
  assert.ok(Buffer.from(w.inputs[0].base64, "base64").equals(bytes));
  assert.deepEqual(await PT.wordText(w.connector, { name: "brief.pdf", base64: pdf(7).toString("base64") }), {
    ok: false,
    code: "unsupported"
  });
  assert.deepEqual(
    await PT.wordText(w.connector, { name: "brief.docx", base64: Buffer.from("not a zip").toString("base64") }),
    { ok: false, code: "unsupported" }
  );
  assert.equal(w.inputs.length, 1);
});
