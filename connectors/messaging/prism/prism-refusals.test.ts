/* The messaging connector "prism": what it makes of the service's refusals and of a campaign person's answer, on a stand-in
   fetch. Nothing leaves this machine. Invented data only.
   Run: node --test connectors/messaging/prism/prism-refusals.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIVE_VAR } from "../../../server/connectors/live-sends.ts";
import create from "./index.ts";

type Asked = { method: string; path: string; body: unknown };
type Answers = { [call: string]: [status: number, body: unknown] };

let calls: Asked[] = [],
  answers: Answers = {};
globalThis.fetch = async (url: string | URL | Request, init?: RequestInit) => {
  const method = init?.method ?? "GET",
    path = new URL(String(url)).pathname.replace("/api/v1", "");
  calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
  const [status, body] = answers[`${method} ${path}`] ?? [404, { error: { code: "not_found", message: "no route" } }];
  return new Response(JSON.stringify(body), { status });
};
/** The connector with real sending on, over these answers. */
const over = (table: Answers) => {
  calls = [];
  answers = table;
  return create({
    settings: {},
    env: {
      APP_PRISM_API_KEY: ["invented", "prism", "answers", "k3y"].join("-"),
      APP_PRISM_BASE: "http://127.0.0.1:9/api/v1",
      APP_PRISM_KEY_FILE: new URL("./no-such-prism-key-file", import.meta.url).pathname,
      [LIVE_VAR]: "on"
    }
  });
};

test("a sign-in link for an account deleted at the service says it is not there, so the caller asks for a new one", async () => {
  const c = over({
    "POST /accounts/connect-links": [409, { error: { code: "account_disconnected", message: "deleted" } }]
  });
  await assert.rejects(c.signInLink({ member: "member-lena", accountId: "acc_1" }), { code: "not-found" });
});
