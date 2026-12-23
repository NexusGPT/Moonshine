// node --test server/app/adapters/linkdapi/linkdapi.test.ts : the LinkdAPI adapter (bar line 1 of
// executeFirmTool over a stubbed fetch (no socket, no network, nothing billed). Invented people, ids and keys only.
import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createLinkdapi, handleOf, ACTIONS } from "./index.ts";
import { LinkdapiError } from "./classify.ts";
import { executeFirmTool } from "../../../../src/contracts/crm-connector.ts";

const TOOL = "tool-invented-7",
  CRED = "cred-invented-7";
const NAME = "Maarten",
  LAST = "Invented-Dewulf",
  HANDLE = "maarten-invented-dewulf",
  HEAD = "Invented crane planner";
const ok = data => ({ success: true, statusCode: 200, message: "ok", errors: null, data });

/* the fake firm tool: answers by action from `table`; records each call */
function fakeTool(table) {
  const calls: unknown[] = [];
  const execute = async args => {
    calls.push(JSON.parse(JSON.stringify(args)));
    const r = table[args.action];
    if (typeof r === "function") return r(args);
    if (r instanceof Error) throw r;
    return r;
  };
  return { calls, execute };
}
let logs, realError;
beforeEach(() => {
  logs = [];
  realError = console.error;
  console.error = (...a) => logs.push(a.join(" "));
});
afterEach(() => {
  console.error = realError;
});

test("A1 resolve: Get_URN { username } with the handle of a LinkedIn profile address answers { entityId: urn }; no handle, no call", async () => {
  const f = fakeTool({ Get_URN: ok({ urn: "ACoAInvented01", username: HANDLE }) });
  const L = createLinkdapi({ toolId: TOOL, credentialId: CRED, execute: f.execute });
  assert.deepEqual(await L.resolve(`https://www.linkedin.com/in/${HANDLE}/`), { entityId: "ACoAInvented01" });
  assert.deepEqual(f.calls, [{ toolId: TOOL, action: "Get_URN", input: { username: HANDLE }, credentialId: CRED }]);
  for (const a of [
    `linkedin.com/in/${HANDLE}`,
    `http://be.linkedin.com/in/${HANDLE}?trk=x`,
    `https://www.linkedin.com/in/${HANDLE}#top`
  ])
    assert.equal(handleOf(a), HANDLE, a);
  for (const a of [
    "https://www.linkedin.com/company/invented",
    "not an address",
    "",
    null,
    "https://evil.invalid/in/x"
  ])
    assert.equal(handleOf(a), null, String(a));
  const n = f.calls.length;
  await assert.rejects(
    L.resolve("https://www.linkedin.com/company/invented"),
    e => e instanceof LinkdapiError && e.code === "error"
  );
  assert.equal(f.calls.length, n, "an address with no handle makes no call");
});

test("A1 similar: Similar { urn } answers people { entityId: urn, handle: publicIdentifier, firstName, lastName, headline }, nothing else", async () => {
  const f = fakeTool({
    Similar: ok([
      {
        urn: "ACoAInvented02",
        id: "inv-2",
        publicIdentifier: HANDLE,
        firstName: NAME,
        lastName: LAST,
        headline: HEAD,
        creator: false,
        profilePictureURL: "https://pictures.invalid/2.jpg"
      },
      {
        urn: "ACoAInvented03",
        id: "inv-3",
        publicIdentifier: null,
        firstName: "Ines",
        lastName: "Invented",
        headline: "",
        creator: true
      },
      { id: "inv-no-urn", firstName: "No", lastName: "Urn" }
    ])
  });
  const L = createLinkdapi({ toolId: TOOL, credentialId: CRED, execute: f.execute });
  const r = await L.similar("ACoAInvented01");
  assert.deepEqual(f.calls, [
    { toolId: TOOL, action: "Similar", input: { urn: "ACoAInvented01" }, credentialId: CRED }
  ]);
  assert.deepEqual(r, {
    people: [
      { entityId: "ACoAInvented02", handle: HANDLE, firstName: NAME, lastName: LAST, headline: HEAD },
      { entityId: "ACoAInvented03", handle: null, firstName: "Ines", lastName: "Invented", headline: null }
    ]
  });
  assert.ok(!JSON.stringify(r).includes("pictures.invalid"));
});

test("A1 enrich: Get_Full_Profile { urn } answers the record with entityId and the handle the similar call gave; no picture field", async () => {
  const record = {
    firstName: NAME,
    lastName: LAST,
    headline: HEAD,
    geo: { city: "Ghent", country: "Belgium", countryCode: "BE", full: "Ghent, Belgium" },
    languages: ["Dutch"],
    fullPositions: [{ title: "Crane planner", companyName: "Invented Port", start: { year: 2019 } }],
    educations: [],
    profilePicture: "https://pictures.invalid/p.jpg",
    profilePictures: [{ url: "https://pictures.invalid/p2.jpg" }],
    backgroundImage: "https://pictures.invalid/bg.jpg"
  };
  const f = fakeTool({
    Similar: ok([{ urn: "ACoAInvented02", publicIdentifier: HANDLE, firstName: NAME, lastName: LAST, headline: HEAD }]),
    Get_Full_Profile: ok(record)
  });
  const L = createLinkdapi({ toolId: TOOL, credentialId: CRED, execute: f.execute });
  await L.similar("ACoAInvented01");
  const e = await L.enrich("ACoAInvented02");
  assert.deepEqual(f.calls[1], {
    toolId: TOOL,
    action: "Get_Full_Profile",
    input: { urn: "ACoAInvented02" },
    credentialId: CRED
  });
  assert.equal(e.entityId, "ACoAInvented02");
  assert.equal(e.handle, HANDLE);
  assert.equal(e.firstName, NAME);
  assert.deepEqual(e.fullPositions, record.fullPositions);
  assert.ok(!JSON.stringify(e).includes("pictures.invalid"), "no picture address leaves the adapter");
  const g = await createLinkdapi({
    toolId: TOOL,
    credentialId: CRED,
    execute: fakeTool({ Get_Full_Profile: ok({ ...record, publicIdentifier: "own-handle" }) }).execute
  }).enrich("ACoAInvented09");
  assert.equal(g.handle, "own-handle", "with no similar call before, the record's own handle");
});

/* the errors executeFirmTool throws (adapters/nexus/firm-tool.mjs), built as it builds them */
const thrown = (code, extra, message = "The firm's tool did not answer") =>
  Object.assign(new Error(message), { code }, extra);
const CASES = [
  ["tool status 402", thrown("unavailable", { toolStatus: 402 }), "payment"],
  ["tool status 429 (rate-limited)", thrown("unavailable", { toolStatus: 429, rateLimited: true }), "busy"],
  ["rate-limited without a status", thrown("unavailable", { rateLimited: true }), "busy"],
  ["tool status 503", thrown("unavailable", { toolStatus: 503 }), "busy"],
  [
    "Nexus 502 with no tool status",
    thrown("unavailable", {}, "The firm's tool did not answer the action Similar (http-error 502)"),
    "busy"
  ],
  ["tool status 404", thrown("not-found", { toolStatus: 404 }), "error"],
  ["tool status 403", thrown("refused", { toolStatus: 403 }), "error"],
  ["not set up", thrown("unavailable", {}, "The firm's tool is not set up: no tool id"), "error"],
  [
    "vendor 402",
    { success: false, statusCode: 402, message: `Payment Required for ${NAME} ${LAST}`, errors: null, data: null },
    "payment"
  ],
  [
    "vendor says no credits (403)",
    { success: false, statusCode: 403, message: "Insufficient credits", errors: null, data: null },
    "payment"
  ],
  [
    "vendor 429",
    { success: false, statusCode: 429, message: `Too many requests for ${HANDLE}`, errors: null, data: null },
    "busy"
  ],
  ["vendor 500", { success: false, statusCode: 500, message: "Internal error", errors: null, data: null }, "busy"],
  [
    "vendor 400",
    { success: false, statusCode: 400, message: `bad urn ${HANDLE}`, errors: [{ field: "urn" }], data: null },
    "error"
  ],
  ["vendor success with no data", { success: true, statusCode: 200, message: "ok", errors: null, data: null }, "error"]
];
test("A1 errors: payment is { code: 'payment' }, a rate limit or a 5xx is 'busy', anything else 'error'; no code, message or log line carries the person", async () => {
  for (const [name, answer, code] of CASES) {
    for (const kind of ["resolve", "similar", "enrich"]) {
      logs = [];
      const f = fakeTool({ [ACTIONS[kind]]: answer });
      const L = createLinkdapi({ toolId: TOOL, credentialId: CRED, execute: f.execute });
      const arg = kind === "resolve" ? `https://www.linkedin.com/in/${HANDLE}` : "ACoAInvented02";
      let err: LinkdapiError | null = null;
      try {
        await L[kind](arg);
      } catch (e) {
        err = e;
      }
      assert.ok(err instanceof LinkdapiError, `${name} / ${kind}: threw ${err}`);
      assert.equal(err.code, code, `${name} / ${kind}`);
      const said = `${err.code} ${err.message} ${logs.join("\n")}`;
      for (const w of [NAME, LAST, HANDLE, HEAD, "ACoAInvented02", "Payment Required", "Too many"])
        assert.ok(!said.includes(w), `${name} / ${kind}: "${w}" in ${said}`);
      assert.ok(
        logs.length === 1 &&
          /^\[app:linkdapi\] (Get_URN|Similar|Get_Full_Profile) code=(payment|busy|error) status=(\d{3}|none)$/.test(
            logs[0]
          ),
        `${name} / ${kind}: ${JSON.stringify(logs)}`
      );
    }
  }
});

test("A1 errors through the real executeFirmTool (stubbed fetch, invented key): the tool endpoint's 402, 429 and 503 map to payment, busy, busy", async () => {
  const env = { CRM_RELAY_API_KEY: "firm-invented-key-1", CRM_RELAY_BASE_URL: "http://nexus.invalid" };
  const realFetch = globalThis.fetch;
  const seen: { url: RequestInfo | URL; body: unknown }[] = [];
  let reply: { status: number; body: object } | null = null;
  globalThis.fetch = async (url, init) => {
    seen.push({ url, body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(reply?.body), { status: reply?.status });
  };
  try {
    const L = createLinkdapi({ toolId: TOOL, credentialId: CRED, execute: a => executeFirmTool(a, {}, env) });
    const fail = s => ({
      status: 502,
      body: {
        success: false,
        error: { code: "EXTERNAL_TOOL_EXECUTION_FAILED", message: `Tool endpoint responded with HTTP ${s}` }
      }
    });
    for (const [s, code] of [
      [402, "payment"],
      [429, "busy"],
      [503, "busy"],
      [400, "error"]
    ]) {
      reply = fail(s);
      let err: { code?: string } | null = null;
      try {
        await L.similar("ACoAInvented01");
      } catch (e) {
        err = e;
      }
      assert.equal(err && err.code, code, `tool status ${s}`);
    }
    reply = {
      status: 200,
      body: {
        success: true,
        toolId: TOOL,
        action: "Similar",
        result: ok([
          { urn: "ACoAInvented05", publicIdentifier: "inv-5", firstName: "Ann", lastName: "Invented", headline: "x" }
        ])
      }
    };
    assert.deepEqual(
      (await L.similar("ACoAInvented01")).people.map(p => p.entityId),
      ["ACoAInvented05"]
    );
    assert.equal(seen[seen.length - 1].url, `http://nexus.invalid/api/public/v1/tools/${TOOL}/execute`);
    assert.deepEqual(seen[seen.length - 1].body, {
      action: "Similar",
      input: { urn: "ACoAInvented01" },
      credentialId: CRED
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});
