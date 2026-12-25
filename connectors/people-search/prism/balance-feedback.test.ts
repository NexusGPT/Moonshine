/* The credits left, and the verdict told to the search that found a person: the verdict alone, and taken back with a DELETE.
   Run: node --test connectors/people-search/prism/balance-feedback.test.ts */
import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import { loadSettings } from "../../../server/settings/load.ts";
import create from "./index.ts";
import { recorded, reply } from "./recorded/replay.ts";

const page = recorded("search-page1.json");
const id: string = page.results[0].id;
const asked: string[] = [];
const service = http.createServer((req, res) => {
  let text = "";
  req.on("data", d => (text += d));
  req.on("end", () => {
    asked.push(`${req.method} ${req.url} ${text}`.trim());
    const r = reply(req.method ?? "GET", req.url ?? "/", text ? JSON.parse(text) : null);
    res.writeHead(r.status, { "content-type": "application/json" });
    res.end(JSON.stringify(r.body));
  });
});
before(() => new Promise<void>(r => service.listen(0, "127.0.0.1", () => r())));
after(() => service.close());
const connector = () => {
  const at = service.address();
  const base = `http://127.0.0.1:${at && typeof at === "object" ? at.port : 0}`;
  asked.length = 0;
  return create({
    settings: loadSettings(),
    env: { APP_PRISM_BASE: base, APP_PRISM_API_KEY: "invented-key", APP_PRISM_KEY_FILE: "/nonexistent" }
  });
};

test("the balance is what the account has left", async () => {
  assert.deepEqual(await (await connector()).balance({}), { credits: 1840 });
});

test("a verdict goes to the search that found the person, and can be taken back", async () => {
  const c = await connector(),
    at = `/searches/${page.id}/people/${id}/feedback`;
  await c.feedback({ search: page.id, id, fits: false });
  await c.feedback({ search: page.id, id, fits: true });
  await c.feedback({ search: page.id, id, fits: null });
  assert.deepEqual(asked, [`POST ${at} {"verdict":"rejected"}`, `POST ${at} {"verdict":"accepted"}`, `DELETE ${at}`]);
});

test("an id that is not the service's is never asked for", async () => {
  const c = await connector();
  await assert.rejects(c.feedback({ search: "../accounts", id, fits: true }));
  await assert.rejects(c.feedback({ search: page.id, id: "roster-1", fits: true }));
  assert.deepEqual(asked, []);
});
