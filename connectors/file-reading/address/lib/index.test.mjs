// A FAKE service started here
// (tests/fake-parser.mjs) receives every request; each case asserts what the caller gets AND what the fake received. Invented files and an
// invented token only; nothing reaches a network but the loopback.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as FP from "./index.mjs";
import { startFakeParser, deadAddress, FAKE_TOKEN, SERVICE_ERRORS, resultOf } from "./tests/fake-parser.mjs";

let fake;
const lines = [];
const origLog = console.log;
const BYTES = Buffer.concat([
  Buffer.from("%PDF-1.4\n"),
  Buffer.from("invented bytes of an invented file \x00\x01\x02\xff")
]);
const NAME = "cv_invented_9301 Élodie.pdf";
const env = (extra = {}) => ({ [FP.URL_VAR]: fake.url, [FP.TOKEN_VAR]: FAKE_TOKEN, ...extra });

before(async () => {
  fake = await startFakeParser();
  console.log = (...a) => {
    lines.push(a.join(" "));
  };
});
after(async () => {
  console.log = origLog;
  await fake.close();
});
beforeEach(() => {
  fake.requests.length = 0;
  lines.length = 0;
  fake.setReply(() => ({ status: 200, json: resultOf("# Invented CV\n\nTen years of invented work.") }));
});

/* ---------------- P1 ---------------- */
test("P1 the request: POST /v1/parse, the raw bytes, name and ocr=off in the query, the token header; a good answer is mapped", async () => {
  const r = await FP.parseFile({ bytes: BYTES, name: NAME, ocr: "off" }, { env: env() });
  assert.deepEqual(r, {
    ok: true,
    text: "# Invented CV\n\nTen years of invented work.",
    format: "pdf",
    characters: 42,
    ocr: false
  });
  assert.equal(fake.requests.length, 1);
  const q = fake.requests[0];
  assert.equal(q.method, "POST");
  assert.equal(q.path, "/v1/parse");
  assert.deepEqual(
    q.query,
    [
      ["name", "file.pdf"],
      ["ocr", "off"]
    ],
    "only the two names the service knows: name (the extension only), then ocr=off"
  );
  assert.equal(q.headers["x-vibe-app-token"], FAKE_TOKEN);
  assert.equal(q.headers["content-type"], "application/octet-stream", "the raw-bytes form");
  assert.ok(q.body.equals(BYTES), "the bytes arrive as they are");
  assert.equal(FP.TIMEOUT_MS, 35000);

  await FP.parseFile({ bytes: BYTES, name: NAME, ocr: "on" }, { env: env({ [FP.URL_VAR]: fake.url + "//" }) });
  assert.deepEqual(
    fake.requests[1].query,
    [
      ["name", "file.pdf"],
      ["ocr", "off"]
    ],
    "ocr stays off in this round whatever the caller passes"
  );
  assert.equal(fake.requests[1].path, "/v1/parse", "an address ending with slashes");
  await FP.parseFile({ bytes: BYTES }, { env: env() });
  assert.deepEqual(fake.requests[2].query, [["ocr", "off"]], "no name: no name in the query");
});

/* ---------------- P2 ---------------- */
test("P2 every service code, a late answer, an unreachable address, malformed answers: { ok: false, code }; missing settings: not-set and no request", async () => {
  for (const [code, status] of Object.entries(SERVICE_ERRORS)) {
    fake.setReply(() => ({ status, json: { error: { code, message: "invented" } } }));
    assert.deepEqual(
      await FP.parseFile({ bytes: BYTES, name: NAME, ocr: "off" }, { env: env() }),
      { ok: false, code },
      code
    );
  }
  assert.equal(fake.requests.length, 11);
  assert.deepEqual(
    [...FP.SERVICE_CODES].sort(),
    Object.keys(SERVICE_ERRORS).sort(),
    "the door knows the service's 11 codes"
  );

  fake.setReply(() => ({ status: 200, delayMs: 400, json: resultOf("late text") }));
  const t = performance.now();
  assert.deepEqual(await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env(), timeoutMs: 120 }), {
    ok: false,
    code: "late"
  });
  assert.ok(performance.now() - t < 380, "the limit cuts the wait");

  assert.deepEqual(
    await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env({ [FP.URL_VAR]: await deadAddress() }) }),
    { ok: false, code: "unreachable" }
  );

  /** @type {[{ status: number, raw?: string, type?: string, json?: unknown }, string][]} */
  const malformed = [
    [{ status: 200, raw: "<html>not json</html>", type: "text/html" }, "a 200 that is not JSON"],
    [{ status: 200, json: { markdown: "x", format: "pdf", characters: 1 } }, "a 200 without ocr"],
    [
      { status: 200, json: { markdown: 5, format: "pdf", characters: 1, ocr: false } },
      "a 200 whose markdown is not text"
    ],
    [{ status: 200, json: { markdown: "x", format: "pdf", characters: -1, ocr: false } }, "a negative count"],
    [{ status: 422, json: { error: { code: "invented-code", message: "x" } } }, "a code the service does not have"],
    [{ status: 503, raw: "Service Unavailable" }, "a refusal that is not the envelope"]
  ];
  for (const [reply, why] of malformed) {
    fake.setReply(() => reply);
    assert.deepEqual(
      await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env() }),
      { ok: false, code: "malformed" },
      why
    );
  }
  assert.deepEqual(
    await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env({ [FP.TOKEN_VAR]: "invented-wrong-token" }) }),
    { ok: false, code: "refused" },
    "the edge's own 401 (round 2: refused)"
  );
  assert.ok(
    lines.some(l => /parse: refused status=401 /.test(l)),
    "the status of the edge's refusal is in the log line"
  );

  const sent = fake.requests.length;
  for (const e of [
    { [FP.TOKEN_VAR]: FAKE_TOKEN },
    { [FP.URL_VAR]: fake.url },
    { [FP.URL_VAR]: " ", [FP.TOKEN_VAR]: FAKE_TOKEN },
    { [FP.URL_VAR]: fake.url, [FP.TOKEN_VAR]: "" },
    { [FP.URL_VAR]: "ftp://127.0.0.1/x", [FP.TOKEN_VAR]: FAKE_TOKEN },
    { [FP.URL_VAR]: "not an address", [FP.TOKEN_VAR]: FAKE_TOKEN },
    {}
  ]) {
    assert.deepEqual(
      await FP.parseFile({ bytes: BYTES, name: NAME }, { env: e }),
      { ok: false, code: "not-set" },
      JSON.stringify(Object.keys(e))
    );
    assert.equal(FP.parserReady(e), false);
  }
  assert.equal(fake.requests.length, sent, "not-set: no request leaves");
  assert.equal(FP.parserReady(env()), true);
  assert.deepEqual(await FP.parseFile({ bytes: Buffer.alloc(0), name: NAME }, { env: env() }), {
    ok: false,
    code: "empty"
  });
  assert.equal(fake.requests.length, sent, "no bytes: no request leaves");
});

test("P2 no log line holds the token, the address, the file name or the text", async () => {
  await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env() });
  fake.setReply(() => ({ status: 422, json: { error: { code: "needs-ocr", message: "x" } } }));
  await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env() });
  await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env({ [FP.TOKEN_VAR]: "invented-wrong-token" }) });
  const text = lines.join("\n");
  assert.equal(lines.length, 3);
  for (const l of lines) assert.match(l, /^\[file-parser-client\] parse: [a-z-]+( [a-zA-Z]+=\d+)*$/, l);
  for (const n of [
    FAKE_TOKEN,
    "invented-wrong-token",
    fake.url,
    "127.0.0.1",
    "cv_invented",
    "Élodie",
    ".pdf",
    "Invented CV",
    "invented work"
  ])
    assert.ok(!text.includes(n), `a log line holds "${n}"`);
});

test("R4 the request carries name=file.<extension> only: no part of a stored name that holds an invented person's name reaches the service", async () => {
  const cases = [
    ["CV Wendeline Ostrakova-Pell 2026.PDF", "file.pdf"],
    ["cf_88_Casimir Thornbury.docx", "file.docx"],
    ["Lebenslauf Quillon.pptx", "file.pptx"],
    ["notes of Quillon Varga.doc", "file.doc"],
    ["sheet&ocr=on.csv", "file.csv"]
  ];
  for (const [stored, want] of cases) {
    fake.requests.length = 0;
    assert.equal((await FP.parseFile({ bytes: BYTES, name: stored, ocr: "off" }, { env: env() })).ok, true, stored);
    const q = fake.requests[0];
    assert.deepEqual(
      q.query,
      [
        ["name", want],
        ["ocr", "off"]
      ],
      stored
    );
    const seen = JSON.stringify({ path: q.path, query: q.query, headers: q.headers });
    for (const part of [
      "Wendeline",
      "Ostrakova",
      "Casimir",
      "Thornbury",
      "Quillon",
      "Varga",
      "Lebenslauf",
      "cf_88",
      "2026",
      "notes",
      "sheet",
      "ocr=on"
    ]) {
      assert.ok(!seen.includes(part), `the request holds "${part}" of the stored name ${JSON.stringify(stored)}`);
    }
  }
  for (const stored of ["no extension at all", "x.toolong", "", null, "ends with a dot."]) {
    fake.requests.length = 0;
    await FP.parseFile({ bytes: BYTES, name: stored }, { env: env() });
    assert.deepEqual(fake.requests[0].query, [["ocr", "off"]], `no extension: no name (${JSON.stringify(stored)})`);
  }
  assert.deepEqual(
    [FP.extensionName("A.PDF"), FP.extensionName("a.b.Docx"), FP.extensionName("none")],
    ["file.pdf", "file.docx", null]
  );
});

test("R5 the edge's own 401 or 403 (a wrong token) answers { ok: false, code: refused }, whatever its body; the service's own codes are unchanged", async () => {
  assert.deepEqual(
    await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env({ [FP.TOKEN_VAR]: "invented-wrong-token" }) }),
    { ok: false, code: "refused" },
    "401 from the edge"
  );
  for (const reply of [
    { status: 403, raw: "<html>forbidden</html>", type: "text/html" },
    { status: 403, json: { error: { code: "busy", message: "x" } } },
    { status: 401, json: {} }
  ]) {
    fake.setReply(() => reply);
    assert.deepEqual(
      await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env() }),
      { ok: false, code: "refused" },
      JSON.stringify(reply)
    );
  }
  fake.setReply(() => ({ status: 429, json: { error: { code: "busy", message: "x" } } }));
  assert.deepEqual(await FP.parseFile({ bytes: BYTES, name: NAME }, { env: env() }), { ok: false, code: "busy" });
  assert.ok(FP.OWN_CODES.includes("refused"));
  for (const l of lines.filter(x => x.includes("refused")))
    assert.match(l, /^\[file-parser-client\] parse: refused status=40[13] /, l);
});
