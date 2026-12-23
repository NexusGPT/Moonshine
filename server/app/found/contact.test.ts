// "Get contact details" of a person a run found: POST /api/v3/people-search/contact on the contracts' fixture connector
// (server/connectors/fixtures/people-search/), its contact() planted here. A fake database stands for the state table. No outside
// call: any fetch throws. Invented people only.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
process.env.MOONSHINE_SETTINGS = path.join(here, "../../connectors/fixtures/settings.yaml");
globalThis.fetch = async () => {
  throw new Error("a test asked an outside address");
};
const V3 = path.join(here, "../routes/v3");
const { ApiError } = await import(pathToFileURL(path.join(here, "../router.ts")).href);
const RUN = await import(pathToFileURL(path.join(V3, "people-run.ts")).href);
const PC = await import(pathToFileURL(path.join(here, "people-connector.ts")).href);
const { ConnectorError } = await import(pathToFileURL(path.join(here, "../../connectors/errors.ts")).href);

function fakeDb() {
  const rows = new Map();
  return {
    rows,
    query: async (sql, params) => {
      const s = sql.replace(/\s+/g, " ").trim();
      if (/^select value from app_state where key = \$1/.test(s))
        return { rows: rows.has(params[0]) ? [{ value: JSON.parse(rows.get(params[0])) }] : [] };
      if (/^insert into app_state/.test(s) && /excluded\.value/.test(s)) {
        rows.set(params[0], typeof params[1] === "string" ? params[1] : JSON.stringify(params[1]));
        return { rows: [] };
      }
      if (/^select key, value from app_state where key = any\(\$1::text\[\]\)/.test(s))
        return { rows: params[0].filter(k => rows.has(k)).map(key => ({ key, value: JSON.parse(rows.get(key)) })) };
      if (/^select to_regclass/.test(s)) return { rows: [{ crm: false, state: true }] };
      if (/^select exists/.test(s)) return { rows: [{}] };
      if (/^insert into app_state \(key, value\) values/.test(s) && /do nothing returning 1/.test(s)) {
        if (rows.has(params[0])) return { rows: [] };
        rows.set(params[0], JSON.stringify({ holder: params[1] }));
        return { rows: [{ "?column?": 1 }] };
      }
      /* a run goes on until it is stopped (people-run.ts goesOn) */
      if (/^update app_state .* <> 'stopped' returning 1$/.test(s)) return { rows: rows.has(params[0]) ? [{}] : [] };
      if (/^delete from app_state where key = \$1/.test(s)) {
        rows.delete(params[0]);
        return { rows: [] };
      }
      return { rows: [] };
    }
  };
}
let db;
beforeEach(() => {
  db = fakeDb();
  PC.plantForTests();
  PC.forgetConnectorCalls();
});
async function call(method, p, body, { user = "u-run" } = {}) {
  const r = RUN.routes.find(x => x.method === method && x.path === p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  const ctx = {
    req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": user } },
    res: {},
    requestId: "r1",
    twin: false,
    params: {},
    query: new URLSearchParams(),
    db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  return r.handler(ctx);
}
const fails = (code, words?) => e => e instanceof ApiError && e.code === code && (!words || words.test(e.message));
const PLACE = { criteria: { fields: { loc: { inc: ["Antwerp"] } } } };
const FOUND = { email: "saskia.ondervel@example.com", phone: "+44 7700 900456" };

test("a people search with no contact(): the press is refused in words, and nothing is asked", async () => {
  const a = await call("POST", "/api/v3/people-search/run", PLACE);
  await assert.rejects(
    call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-1" }),
    fails("refused", /no e-mail and no phone/)
  );
});

test("the e-mail and phone of a person of the run are paid once: a second press answers the kept ones and asks nothing", async () => {
  PC.plantForTests("fixture", "contact", async ({ id }) => (id === "ps-1" ? FOUND : { email: null, phone: null }));
  const a = await call("POST", "/api/v3/people-search/run", PLACE);
  const first = await call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-1" });
  assert.equal(first.paid, true);
  assert.deepEqual([first.contact.email, first.contact.phone], [FOUND.email, FOUND.phone]);
  assert.match(first.contact.askedAt, /^\d{4}-\d{2}-\d{2}T/);
  const again = await call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-1" });
  assert.deepEqual(again, { contact: first.contact, paid: false });
  assert.equal(PC.connectorCalls("fixture", "contact"), 1, "never charged twice for the same person");
  const none = await call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-2" });
  assert.deepEqual(
    [none.contact.email, none.contact.phone, none.paid],
    [null, null, true],
    "nothing found is kept too: it is not asked again"
  );
});

test("only a person of the caller's own run: another id, or another person's run, is not found and asks nothing", async () => {
  PC.plantForTests("fixture", "contact", async () => FOUND);
  const a = await call("POST", "/api/v3/people-search/run", PLACE);
  await assert.rejects(
    call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-9" }),
    fails("not-found")
  );
  await assert.rejects(
    call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-1" }, { user: "u-other" }),
    fails("not-found")
  );
  await assert.rejects(call("POST", "/api/v3/people-search/contact", { runId: a.runId }), fails("invalid"));
  assert.equal(PC.connectorCalls("fixture", "contact"), 0);
});

test("no credits left: the out-of-credits sentence, nothing kept, so a press after adding credits asks again", async () => {
  let out = true;
  PC.plantForTests("fixture", "contact", async () => {
    if (out) throw new ConnectorError("refused", "no credits left for this");
    return FOUND;
  });
  const a = await call("POST", "/api/v3/people-search/run", PLACE);
  await assert.rejects(
    call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-1" }),
    fails("refused", /credits/)
  );
  out = false;
  assert.equal((await call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-1" })).paid, true);
});

test("a person being asked by another request: busy is a conflict, never a second paid call", async () => {
  PC.plantForTests("fixture", "contact", async () => FOUND);
  const a = await call("POST", "/api/v3/people-search/run", PLACE);
  db.rows.set("@server/people.ask.fixture:ps-1.contact", JSON.stringify({ holder: "another-request" }));
  const wait = RUN.WAIT.askMs;
  RUN.WAIT.askMs = 0;
  try {
    await assert.rejects(
      call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-1" }),
      fails("conflict")
    );
  } finally {
    RUN.WAIT.askMs = wait;
  }
  assert.equal(PC.connectorCalls("fixture", "contact"), 0);
});

test("the run's people carry the contact details kept for them, so a page read again shows them with nothing asked", async () => {
  PC.plantForTests("fixture", "contact", async () => FOUND);
  const a = await call("POST", "/api/v3/people-search/run", PLACE);
  await call("POST", "/api/v3/people-search/contact", { runId: a.runId, id: "ps-1" });
  const r = RUN.routes.find(x => x.method === "GET" && x.path === "/api/v3/people-search/run/:id");
  const b = await r.handler({
    req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-run" } },
    res: {},
    requestId: "r1",
    twin: false,
    params: { id: a.runId },
    query: new URLSearchParams(),
    db,
    readJson: async () => null,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  });
  const one = b.people.find(p => p.id === "ps-1"),
    two = b.people.find(p => p.id === "ps-2");
  assert.deepEqual(
    [one.contactKept?.email, one.contactKept?.phone, typeof one.contactKept?.askedAt],
    [FOUND.email, FOUND.phone, "string"]
  );
  assert.equal(two.contactKept, undefined, "nobody asked: nothing kept");
  assert.equal(PC.connectorCalls("fixture", "contact"), 1, "the read asks nothing");
});
