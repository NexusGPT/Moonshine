/* The client of autocomplete.ts with a FAKE fetch: no call leaves this machine. The cases the older route's check had that
   ../ai-autocomplete.test.ts (the stand-in on 127.0.0.1) does not: the public key beside a secret key, a wrong kind of key in
   the public file, a refused public key, the seniority type, the loop of identified pieces, a bad session and language.
   Every key and sentence is invented. Run: node --test connectors/typing-suggestions/ai-autocomplete/lib/autocomplete.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient, fieldOf, TOKEN_PATH, SUGGEST_PATH, TIMEOUT_MS } from "./autocomplete.ts";

const FAKE_KEY = "sk_v1_" + "F".repeat(43); /* invented, the shape of a secret key */
const FAKE_PUB = "pk_v1_" + "P".repeat(60); /* invented, the shape of a public key */
const PRODUCT = "00000000-0000-4000-8000-000000000001";
const dir = mkdtempSync(path.join(tmpdir(), "ts-ac-lib-"));
const keyFile = path.join(dir, "fake.key"),
  pubFile = path.join(dir, "fake-public.key"),
  wrongPubFile = path.join(dir, "wrong-public.key");
writeFileSync(keyFile, FAKE_KEY + "\n");
writeFileSync(pubFile, FAKE_PUB + "\n");
writeFileSync(wrongPubFile, FAKE_KEY + "\n");
const NO_FILE = path.join(dir, "missing.key");
const SENT = "Claims managers in Antwerp with 8 years in rail, FIDIC, Dutch";

type Body = {
  product_id: string;
  data: { identified_params: unknown };
  meta: { session_id: string; language: string };
};
type Call = { path: string; auth: string; body: Body };
type Failure = { code?: string; message: string } | null;
const res = (status, json) => ({ status, text: async () => JSON.stringify(json) });
/** A client over a fake fetch: { client, calls: [{ path, auth, body }] }. */
function fake(env, answer) {
  const calls: Call[] = [];
  const fetch = async (u, o) => {
    const p = new URL(u).pathname;
    calls.push({ path: p, auth: o.headers.authorization, body: JSON.parse(o.body) });
    return answer(p, calls.length);
  };
  return {
    client: createClient({
      env: { APP_AUTOCOMPLETE_KEY_FILE: NO_FILE, APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: NO_FILE, ...env },
      fetch
    }),
    calls
  };
}
const ANSWER = { data: { input: [{ type: "location", text: "Antwerp", state: "completed", source: "identified" }] } };
const ok = p =>
  p === TOKEN_PATH
    ? res(200, { access_token: "at_v1_fake", expires_at: Math.floor(Date.now() / 1000) + 600 })
    : res(200, ANSWER);

test("the public key wins over a secret key that is also set: one call, the secret key goes nowhere", async () => {
  const { client, calls } = fake(
    {
      APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: pubFile,
      APP_AUTOCOMPLETE_KEY_FILE: keyFile,
      APP_AUTOCOMPLETE_PRODUCT_ID: PRODUCT
    },
    ok
  );
  await client.readSentence({ text: SENT });
  assert.deepEqual(
    calls.map(c => [c.path, c.auth]),
    [[SUGGEST_PATH, "Bearer " + FAKE_PUB]]
  );
});

test("a wrong kind of key in the public file is not sent as a public key: the secret key flow runs", async () => {
  const { client, calls } = fake(
    {
      APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: wrongPubFile,
      APP_AUTOCOMPLETE_KEY_FILE: keyFile,
      APP_AUTOCOMPLETE_PRODUCT_ID: PRODUCT
    },
    ok
  );
  await client.readSentence({ text: SENT });
  assert.deepEqual(
    calls.map(c => c.path),
    [TOKEN_PATH, SUGGEST_PATH]
  );
  assert.equal(calls[1].auth, "Bearer at_v1_fake");
});

test("a refused public key: refused, one call, the key in no text and no log", async () => {
  const logs: string[] = [],
    err = console.error;
  console.error = (...a) => logs.push(a.join(" "));
  const { client, calls } = fake({ APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: pubFile }, () =>
    res(401, { error: { code: "INVALID_KEY", message: "bad " + FAKE_PUB } })
  );
  let e: Failure = null;
  try {
    await client.readSentence({ text: SENT });
  } catch (x) {
    e = x;
  } finally {
    console.error = err;
  }
  assert.equal(e?.code, "refused");
  assert.equal(calls.length, 1);
  assert.ok(!e?.message.includes(FAKE_PUB));
  assert.ok(logs.length > 0 && logs.every(l => !l.includes(FAKE_PUB)));
});

test("a failure whose text echoes the key: unavailable, the key scrubbed", async () => {
  const err = console.error;
  console.error = () => {};
  const client = createClient({
    env: {
      APP_AUTOCOMPLETE_KEY_FILE: keyFile,
      APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: NO_FILE,
      APP_AUTOCOMPLETE_PRODUCT_ID: PRODUCT
    },
    fetch: async () => {
      throw new Error("connect failed for " + FAKE_KEY);
    }
  });
  let e: Failure = null;
  try {
    await client.readSentence({ text: SENT });
  } catch (x) {
    e = x;
  } finally {
    console.error = err;
  }
  assert.equal(e?.code, "unavailable");
  assert.ok(!e?.message.includes(FAKE_KEY) && e?.message.includes("[key]"), e?.message);
  assert.equal(TIMEOUT_MS, 4000);
});

test("a seniority word is not a count of years; years, languages and places name their fields", () => {
  assert.equal(fieldOf("seniority"), null);
  assert.equal(fieldOf("years_of_experience"), "Years of experience");
  assert.equal(fieldOf("spoken_languages"), "Languages");
  assert.equal(fieldOf("locations"), "Location");
});

test("the loop of the service's documentation: what was read before goes back, with one session and the typed language", async () => {
  const SESSION = "00000000-0000-4000-8000-000000000006";
  const ANSWER2 = {
    data: {
      input: [
        { type: "locations", text: "Antwerp", state: "completed", source: "identified" },
        { type: "job_titles", text: "Claims managers", state: "completed", source: "identified" },
        { type: "skills", text: "FIDIC", state: "need_confirmation", source: "identified" },
        { type: "seniority", text: "{{SENIORITY_1}}", state: "completed", source: "selected" }
      ]
    }
  };
  const { client, calls } = fake({ APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: pubFile }, () => res(200, ANSWER2));
  const r = await client.readSentence({
    text: SENT,
    identified: [
      { type: "locations", value: "Antwerp" },
      { type: "job_titles", value: 5 },
      { type: "", value: "x" },
      "junk"
    ],
    session: SESSION,
    language: "fr-BE"
  });
  assert.deepEqual(
    calls[0].body.data.identified_params,
    [{ type: "locations", value: "Antwerp" }],
    "malformed entries dropped"
  );
  assert.equal(calls[0].body.meta.session_id, SESSION);
  assert.equal(calls[0].body.meta.language, "fr-BE");
  assert.equal(r.session, SESSION);
  assert.deepEqual(r.identified, [
    { type: "locations", value: "Antwerp" },
    { type: "job_titles", value: "Claims managers" },
    { type: "skills", value: "FIDIC" }
  ]);
  assert.equal(
    r.fields.map(x => `${x.type}:${x.text}:${x.unsure ? "unsure" : "sure"}`).join("|"),
    "locations:Antwerp:sure|job_titles:Claims managers:sure|skills:FIDIC:unsure"
  );
});

test("a session that is not a UUID and a language that is not a locale are not forwarded as given", async () => {
  const { client, calls } = fake({ APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: pubFile }, ok);
  const r = await client.readSentence({ text: SENT, session: "not-a-uuid", language: "<script>" });
  assert.match(calls[0].body.meta.session_id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(r.session, calls[0].body.meta.session_id);
  assert.ok(!("language" in calls[0].body.meta));
});

test("a text over 500 characters or not a text: invalid, no call", async () => {
  const { client, calls } = fake({ APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: pubFile }, ok);
  for (const text of ["x".repeat(501), 7, "   "]) {
    let e: Failure = null;
    try {
      await client.readSentence({ text });
    } catch (x) {
      e = x;
    }
    assert.equal(e?.code, "invalid");
  }
  assert.equal(calls.length, 0);
});
