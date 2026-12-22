// POST /api/v3/copy/person/file/text { id } (a POST since it may call the parser service and keep its answer: a GET that a foreign page
// could trigger does neither) through the real router over HTTP, a FAKE parser service started here (adapters/file-parser/
// tests/fake-parser.mjs), invented people and invented files written through person-files.mjs savePersonFile. A scratch database made and
// dropped by the test (tests/scratch-db.mjs). Each case asserts what the caller gets AND what the fake service received.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "./scratch-db.mjs";
import { ensureCrmCopy, ensureState } from "../crm-copy/schema.mjs";
import { createAppRouter } from "../router.mjs";
import * as PF from "./person-files.mjs";
import * as PT from "./person-file-text.mjs";
import { parseFile, URL_VAR, TOKEN_VAR } from "../../../connectors/file-reading/address/lib/index.mjs";
import {
  startFakeParser,
  deadAddress,
  FAKE_TOKEN,
  resultOf
} from "../../../connectors/file-reading/address/lib/tests/fake-parser.mjs";
import { SHAPES, assertShape } from "../crm-copy/read/tests/_call.mjs";
import { portOf } from "../../port-of.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, "..");
const SERVER = path.resolve(APP, "..");
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-file-text" };
/** @type {{ [name: string]: string }[]} */
const SIGNED_OUT = [{}, { "x-vibe-auth-via": "session" }];
const BASE = "/api/v3/copy";
const cap = captureConsole();
const saved = { mode: process.env.CRM_MODE, url: process.env[URL_VAR], token: process.env[TOKEN_VAR] };
let scratch, db, server, base, root, fake;

/* ---- invented people and files ---- */
const PEOPLE = [
  ["candidate:9401", "Wendeline", "Ostrakova-Pell"],
  ["resource:9402", "Casimir", "Thornbury-Vale"]
];
const NAMES = [
  "Wendeline",
  "Ostrakova",
  "Casimir",
  "Thornbury",
  "candidate:9401",
  "resource:9402",
  "cv_inv_9401",
  "cf_inv_9402"
];
const pdf = seed =>
  Buffer.concat([
    Buffer.from("%PDF-1.4\n"),
    Buffer.from(`invented pdf body ${seed} `.repeat(40)),
    Buffer.from("\n%%EOF\n")
  ]);
const sha16 = b => createHash("sha256").update(b).digest("hex").slice(0, 16);
const TEXT = "# Wendeline Ostrakova-Pell\n\nInvented consultant, twelve invented years in invented banking.";
const keep = async (person, name, bytes) => {
  const r = await PF.savePersonFile(db, { person, name, bytes, at: "2026-12-07" });
  assert.equal(r.ok, true);
  assert.ok(r.id);
  return r.id;
};
const textRows = async () =>
  (await db.query("select key, value from app_state where left(key, 25) = '@server/person-file-text.' order by key"))
    .rows;
/** @param {string} method @param {string} p @param {{ [name: string]: string }} [headers] @param {unknown} [json] */
const call = async (method, p, headers = PERSON, json) => {
  const r = await fetch(base + p, {
    method,
    headers: json === undefined ? headers : { ...headers, "content-type": "application/json" },
    body: json === undefined ? undefined : JSON.stringify(json)
  });
  const body = Buffer.from(await r.arrayBuffer());
  const type = r.headers.get("content-type") || "";
  return {
    status: r.status,
    sql: r.headers.get("x-app-sql"),
    body,
    json: type.startsWith("application/json") ? JSON.parse(body.toString("utf8")) : null
  };
};
/** @param {string} p @param {{ [name: string]: string }} [headers] */
const get = (p, headers = PERSON) => call("GET", p, headers);
/** @param {{ [name: string]: string }} [headers] */
const textOf = (id, headers = PERSON) => call("POST", `${BASE}/person/file/text`, headers, { id });
const setEnv = (k, v) => {
  if (v === undefined) delete process.env[k];
  else process.env[k] = v;
};
const settings = (...given) => {
  const [url, token] = given.length ? given : [fake.url, FAKE_TOKEN];
  setEnv(URL_VAR, url);
  setEnv(TOKEN_VAR, token);
}; /* settings(): both; settings(x, undefined): that one missing */
const errOf = r => [r.status, r.json && r.json.error.code, r.json && r.json.error.field];
const sqlLines = () => cap.lines.filter(l => l.startsWith("[sql]"));

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await ensureState(db);
  root = fs.mkdtempSync(path.join(os.tmpdir(), "person-file-text-root-"));
  fs.symlinkSync(path.join(APP, "routes/v3/crm-copy.mjs"), path.join(root, "crm-copy.mjs"));
  const router = await createAppRouter({ db, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "crm-copy.mjs loads");
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
  fake = await startFakeParser();
});
after(async () => {
  cap.restore();
  setEnv("CRM_MODE", saved.mode);
  setEnv(URL_VAR, saved.url);
  setEnv(TOKEN_VAR, saved.token);
  if (server)
    await new Promise(r => {
      server.closeAllConnections();
      server.close(() => r(undefined));
    });
  if (fake) await fake.close();
  if (root) fs.rmSync(root, { recursive: true, force: true });
  if (scratch) await scratch.drop();
});
beforeEach(async () => {
  setEnv("CRM_MODE", "real");
  settings();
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
  fake.requests.length = 0;
  fake.setReply(() => ({ status: 200, json: resultOf(TEXT) }));
  cap.lines.length = 0;
});

/* ---------------- P3 ---------------- */
test("P3 the route answers the text of a stored file and keeps it; a second call answers the kept text with no call to the service", async () => {
  const bytes = pdf(1),
    id = await keep("candidate:9401", "cv_inv_9401_1.pdf", bytes);
  const a = await textOf(id);
  assert.equal(a.status, 200);
  const { at, ...rest } = a.json;
  assert.deepEqual(rest, {
    available: true,
    text: TEXT,
    format: "pdf",
    characters: [...TEXT].length,
    ocr: false,
    cut: false
  });
  assert.ok(!Number.isNaN(Date.parse(at)) && at.endsWith("Z"), `at is an ISO time: ${at}`);
  assertShape(assert, a.json, "fileTextAnswer");
  assert.deepEqual(Object.keys(a.json), SHAPES.fileTextAnswer, "the keys in the shapes file's order");
  assert.equal(a.sql, "3", "the state, the bytes, the save");
  assert.equal(fake.requests.length, 1);
  const q = fake.requests[0];
  assert.deepEqual(
    [q.method, q.path, q.query, q.headers["x-vibe-app-token"], q.headers["content-type"]],
    [
      "POST",
      "/v1/parse",
      [
        ["name", "file.pdf"],
        ["ocr", "off"]
      ],
      FAKE_TOKEN,
      "application/octet-stream"
    ]
  );
  assert.ok(q.body.equals(bytes), "the stored file's bytes reach the service");
  assert.deepEqual(await textRows(), [
    {
      key: `@server/person-file-text.${id}`,
      value: {
        file: id,
        person: "candidate:9401",
        at,
        format: "pdf",
        characters: [...TEXT].length,
        ocr: false,
        cut: false,
        text: TEXT
      }
    }
  ]);

  const b = await textOf(id);
  assert.deepEqual([b.status, b.json, b.sql], [200, a.json, "1"], "the kept text, ONE statement");
  assert.equal(fake.requests.length, 1, "no second call to the service");
  settings(undefined, undefined);
  assert.deepEqual(
    (await textOf(id)).json,
    a.json,
    "a kept text is answered even with the settings missing: nothing is called"
  );
  assert.equal((await textOf(id, { "x-vibe-auth-via": "app-token" })).status, 200, "the app's own token reads");
});

/* ---------------- P4 ---------------- */
test("P4 a text over 200,000 characters is kept cut, cut true, never splitting a character; a text of exactly 200,000 is whole", async () => {
  assert.equal(PT.MAX_CHARS, 200000);
  const long =
    "a".repeat(199999) + "😀" + "tail of the invented text"; /* the emoji is character 200,000 (two UTF-16 halves) */
  fake.setReply(() => ({ status: 200, json: resultOf(long) }));
  const id = await keep("candidate:9401", "cv_inv_9401_2.pdf", pdf(2));
  const a = (await textOf(id)).json;
  assert.deepEqual(
    [a.available, a.cut, a.characters, [...a.text].length, a.text.endsWith("😀")],
    [true, true, [...long].length, 200000, true]
  );
  const row = (await textRows())[0].value;
  assert.deepEqual([row.cut, [...row.text].length, row.characters], [true, 200000, 200025]);
  const exact = "b".repeat(199999) + "😀";
  fake.setReply(() => ({ status: 200, json: resultOf(exact) }));
  const id2 = await keep("candidate:9401", "cv_inv_9401_3.pdf", pdf(3));
  const e = (await textOf(id2)).json;
  assert.deepEqual([e.cut, e.text === exact], [false, true], "exactly the limit: kept whole");
  assert.deepEqual(PT.cutText("abc", 2), { text: "ab", cut: true });
  assert.deepEqual(PT.cutText("a😀b", 2), { text: "a😀", cut: true });
});

/* ---------------- P5 ---------------- */
test("P5 the refusals as the file route answers them: no sign-in, a bad id, an unknown file; a hidden file as an unknown one; a broken file; sample mode; the service is never called", async () => {
  const bytes = pdf(4),
    id = await keep("candidate:9401", "cv_inv_9401_4.pdf", bytes);
  for (const h of SIGNED_OUT) {
    const t = await textOf(id, h),
      f = await get(`${BASE}/person/file?id=${id}`, h);
    assert.deepEqual(errOf(t), [401, "unauthenticated", null], JSON.stringify(h));
    assert.deepEqual(errOf(t), errOf(f), "as the file route");
  }
  for (const bad of ["", "XYZ", "0123456789ABCDEF", "0123456789abcde", `${id}.p0`]) {
    const t = await textOf(bad),
      f = await get(`${BASE}/person/file?id=${encodeURIComponent(bad)}`);
    assert.deepEqual(errOf(t), [400, "invalid", "id"], `id ${JSON.stringify(bad)}`);
    assert.deepEqual(errOf(t), errOf(f), `id ${JSON.stringify(bad)}: as the file route`);
  }
  const unknown = await textOf("0123456789abcdef");
  assert.deepEqual(errOf(unknown), [404, "not-found", "id"]);
  assert.deepEqual(errOf(unknown), errOf(await get(`${BASE}/person/file?id=0123456789abcdef`)), "as the file route");
  assert.deepEqual(
    errOf(await textOf(`${id}`.replace(/.$/, c => (c === "0" ? "1" : "0")))),
    [404, "not-found", "id"],
    "a near id"
  );

  const hiddenBytes = pdf(5),
    hidden = await keep("resource:9402", "cf_inv_9402_1.pdf", hiddenBytes);
  await db.query(
    "update app_state set value = jsonb_set(value, '{person}', to_jsonb('hold:resource:9402'::text)) where key = $1",
    [PF.PREFIX + hidden]
  );
  const h = await textOf(hidden);
  assert.deepEqual(errOf(h), [404, "not-found", "id"], "a hidden file is refused as an unknown one");
  assert.equal(
    JSON.stringify(h.json),
    JSON.stringify(unknown.json),
    "the same answer as an unknown file: nothing says it exists"
  );
  const fileRoute = await get(`${BASE}/person/file?id=${hidden}`);
  assert.deepEqual(
    [fileRoute.status, fileRoute.json],
    [h.status, h.json],
    "round 2: the file route answers a hidden file as this route does, as an unknown file"
  );

  await db.query("delete from app_state where key = $1", [`${PF.PREFIX}${id}.p0`]);
  assert.deepEqual(errOf(await textOf(id)), [500, "internal", "id"], "a broken file, as the file route");
  assert.deepEqual(errOf(await get(`${BASE}/person/file?id=${id}`)), [500, "internal", "id"]);

  setEnv("CRM_MODE", undefined);
  const id3 = await keep("candidate:9401", "cv_inv_9401_5.pdf", pdf(6));
  /* The agreement, point 3: the copy is read whatever CRM_MODE says. Before, with no CRM setting: 404 on both routes. Now as in real mode: the file route answers the kept file (the text route would read it with the
     parser service, which this refusals test does not call). */
  assert.equal(
    (await get(`${BASE}/person/file?id=${id3}`)).status,
    200,
    "no CRM setting: the kept file as in real mode"
  );
  /* Restored (round 2): the text route's own refusal, in a form that reaches no parser: the parser's settings absent. */
  settings(undefined, undefined);
  const asked = fake.requests.length;
  assert.deepEqual(
    (await textOf(id3)).json,
    { available: false, reason: "not-set" },
    "the parser's settings absent: refused with its reason, no call"
  );
  assert.equal(fake.requests.length, asked, "the refusal reached no parser");
  settings();
  assert.equal(fake.requests.length, 0, "no refusal calls the service");
  assert.deepEqual(await textRows(), [], "no refusal keeps a text");
});

/* ---------------- P6 ---------------- */
test("P6 settings missing, the service refusing, late or unreachable: available false with the reason, nothing kept; a scanned file: needs-ocr", async () => {
  const id = await keep("candidate:9401", "cv_inv_9401_6.pdf", pdf(7));
  for (const [url, token, why] of [
    [undefined, FAKE_TOKEN, "no address"],
    [fake.url, undefined, "no token"],
    ["", "", "both blank"]
  ]) {
    settings(url, token);
    const r = await textOf(id);
    assert.deepEqual([r.status, r.json, r.sql], [200, { available: false, reason: "not-set" }, "1"], why);
    assertShape(assert, r.json, "notAvailable");
  }
  assert.equal(fake.requests.length, 0, "not-set: nothing is called");
  settings();
  /** @type {[string, number][]} */
  const failures = [
    ["needs-ocr", 422],
    ["busy", 429],
    ["unreadable", 422],
    ["timeout", 504],
    ["internal", 500]
  ];
  for (const [code, status] of failures) {
    fake.setReply(() => ({ status, json: { error: { code, message: "invented" } } }));
    assert.deepEqual((await textOf(id)).json, { available: false, reason: code }, code);
  }
  fake.setReply(() => ({ status: 200, raw: "not json" }));
  assert.deepEqual((await textOf(id)).json, { available: false, reason: "malformed" });
  settings(await deadAddress(), FAKE_TOKEN);
  assert.deepEqual((await textOf(id)).json, { available: false, reason: "unreachable" });
  settings();
  fake.setReply(() => ({ status: 200, delayMs: 400, json: resultOf(TEXT) }));
  const late = await PT.fileText(db, id, {
    parse: file => parseFile(file, { timeoutMs: 120 }),
    ready: true
  }); /* the adapter as the route calls it, a short limit */
  assert.deepEqual(late, { code: "late", answer: { available: false, reason: "late" }, counts: { calls: 1 } });
  assert.deepEqual(await textRows(), [], "nothing is kept on a failure");
  fake.setReply(() => ({ status: 200, json: resultOf(TEXT) }));
  assert.equal((await textOf(id)).json.available, true, "the next good answer is kept");
  assert.equal((await textRows()).length, 1);
});

/* ---------------- P7 ---------------- */
test("P7 two callers that ask for one file at once: ONE call to the service, the same answer for both, one kept row", async () => {
  const id = await keep("candidate:9401", "cv_inv_9401_7.pdf", pdf(8));
  fake.setReply(() => ({ status: 200, delayMs: 250, json: resultOf(TEXT) }));
  const [a, b, c] = await Promise.all([textOf(id), textOf(id), textOf(id)]);
  assert.equal(fake.requests.length, 1, `the service received ${fake.requests.length} requests`);
  assert.deepEqual([a.status, b.status, c.status], [200, 200, 200]);
  assert.deepEqual(b.json, a.json);
  assert.deepEqual(c.json, a.json);
  assert.equal(a.json.text, TEXT);
  assert.equal((await textRows()).length, 1);
  const id2 = await keep("resource:9402", "cf_inv_9402_2.pdf", pdf(9));
  await Promise.all([textOf(id), textOf(id2), textOf(id2)]);
  assert.equal(fake.requests.length, 2, "another file is its own call; a kept one none");
});

/* ---------------- P8 ---------------- */
test("P8 only the copy's route file imports the new modules; no score, search or AI module reaches them", () => {
  const files = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== "node_modules") walk(p);
      } else if (/\.m?js$/.test(e.name) && !/\.test\.mjs$/.test(e.name) && !/\/tests?\//.test(p)) files.push(p);
    }
  };
  walk(SERVER);
  const importsOf = new Map(
    files.map(f => {
      const src = fs.readFileSync(f, "utf8");
      const specs = [
        ...src.matchAll(
          /(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g
        )
      ].map(m => m[1] ?? m[2] ?? m[3]);
      return [f, specs.filter(s => s.startsWith(".")).map(s => path.resolve(path.dirname(f), s))];
    })
  );
  for (const target of [
    path.join(here, "person-file-text.mjs"),
    path.resolve(SERVER, "../connectors/file-reading/address/lib/index.mjs")
  ]) {
    const direct = [...importsOf]
      .filter(([, deps]) => deps.includes(target))
      .map(([f]) => path.relative(APP, f))
      .sort();
    assert.deepEqual(
      direct,
      ["routes/v3/crm-copy.mjs"],
      `${path.relative(APP, target)}: only the copy's route file imports it`
    );
    const reach = new Set([target]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const [f, deps] of importsOf)
        if (!reach.has(f) && deps.some(d => reach.has(d))) {
          reach.add(f);
          grew = true;
        }
    }
    reach.delete(target);
    for (const f of [...reach].map(x => path.relative(APP, x)))
      assert.ok(
        !/(score|search|similar|judge|reasons|write-message|_ai-|ai\.mjs|ai-|jobs\/|campaign|outreach|sequence)/.test(
          f
        ),
        `${f} scores, searches or runs an AI task and reaches ${path.relative(APP, target)}`
      );
  }
});

/* ---------------- P9 ---------------- */
test("P9 ONE statement per save; a save for a file that is gone or names another person writes nothing; no log line holds a name, a file name, a person or the text", async () => {
  const id = await keep("candidate:9401", "cv_inv_9401_8.pdf", pdf(10));
  cap.lines.length = 0;
  const row = {
    file: id,
    person: "candidate:9401",
    at: "2026-12-07T10:00:00.000Z",
    format: "pdf",
    characters: 5,
    ocr: false,
    cut: false,
    text: "Wendeline invented"
  };
  assert.equal(await PT.saveFileText(db, row), true);
  assert.equal(sqlLines().length, 1, `a save ran ${sqlLines().length} statements`);
  assert.ok(!sqlLines()[0].includes("Wendeline"), "a statement line holds no value");
  assert.equal(
    await PT.saveFileText(db, { ...row, person: "resource:9402" }),
    false,
    "another person: nothing written"
  );
  assert.equal(await PT.saveFileText(db, { ...row, file: "0123456789abcdef" }), false, "no such file: nothing written");
  assert.equal(sqlLines().length, 3, "one statement each");
  assert.deepEqual(
    (await textRows()).map(r => r.value),
    [row]
  );

  await db.query("delete from app_state where left(key, 25) = '@server/person-file-text.'");
  cap.lines.length = 0;
  await textOf(id);
  await textOf(id);
  await textOf("0123456789abcdef");
  await textOf("bad");
  settings(undefined, undefined);
  const id2 = await keep("resource:9402", "cf_inv_9402_3.pdf", pdf(11));
  await textOf(id2);
  settings();
  fake.setReply(() => ({ status: 422, json: { error: { code: "needs-ocr", message: "x" } } }));
  await textOf(id2);
  const mine = cap.lines.filter(l => l.startsWith("[person-file-text]"));
  assert.deepEqual(
    mine.map(l => l.split(" ")[2]),
    ["parsed", "kept", "not-found", "invalid", "not-set", "needs-ocr"]
  );
  for (const l of mine) assert.match(l, /^\[person-file-text\] text: [a-z-]+( [a-zA-Z]+=\d+)*$/, l);
  const all = cap.lines.join("\n");
  for (const n of [...NAMES, "invented banking", "Invented consultant", ".pdf", FAKE_TOKEN, "9401", "9402"])
    assert.ok(!all.includes(n), `a log line holds "${n}"`);
});

test("R4 through the route: the service receives name=file.<extension> only, never the stored name that holds an invented person's name", async () => {
  const id = await keep("candidate:9401", "CV Wendeline Ostrakova-Pell (final).PDF", pdf(21));
  const id2 = await keep(
    "resource:9402",
    "Casimir Thornbury-Vale profile.docx",
    Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("invented docx bytes")])
  );
  assert.equal((await textOf(id)).json.available, true);
  assert.equal((await textOf(id2)).json.available, true);
  assert.deepEqual(
    fake.requests.map(q => q.query),
    [
      [
        ["name", "file.pdf"],
        ["ocr", "off"]
      ],
      [
        ["name", "file.docx"],
        ["ocr", "off"]
      ]
    ]
  );
  const seen = JSON.stringify(fake.requests.map(q => ({ path: q.path, query: q.query, headers: q.headers })));
  for (const part of ["Wendeline", "Ostrakova", "Casimir", "Thornbury", "final", "profile", "PDF", "9401", "9402"])
    assert.ok(!seen.includes(part), `the request holds "${part}"`);
});

test("R5 through the route: the edge refusing the token (401 or 403) answers available false, reason refused; nothing is kept", async () => {
  const id = await keep("candidate:9401", "cv_inv_9401_r5.pdf", pdf(22));
  settings(fake.url, "invented-wrong-token");
  const a = await textOf(id);
  assert.deepEqual([a.status, a.json], [200, { available: false, reason: "refused" }], "401 from the edge");
  assert.equal(fake.requests.length, 1, "the fake received the call and refused it");
  settings();
  fake.setReply(() => ({ status: 403, raw: "<html>forbidden</html>", type: "text/html" }));
  assert.deepEqual((await textOf(id)).json, { available: false, reason: "refused" }, "403 from the edge");
  assert.deepEqual(await textRows(), [], "nothing is kept");
  assert.ok(
    cap.lines.some(
      l =>
        l === "[person-file-text] text: refused calls=1" ||
        /^\[person-file-text\] text: refused ms=\d+ calls=1$/.test(l)
    ),
    cap.lines.filter(l => l.startsWith("[person-file-text]")).join(" | ")
  );
});
