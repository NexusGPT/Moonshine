/* Answers of an odd shape the connector has always worked with: ids, cursors and times as numbers, null fields, a row that is no
   record in the middle of a list. Invented data; every request is answered here.
   Run: node --test connectors/messaging/unipile/odd-answers.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import create from "./index.mjs";

const MS = 1734516000000;
const ISO = new Date(MS).toISOString();
/** @type {(url: URL) => unknown} */
let answer = () => ({});
globalThis.fetch = async (/** @type {string | URL | Request} */ url) =>
  new Response(JSON.stringify(answer(new URL(String(url)))), { status: 200 });
const connector = () =>
  create({
    env: {
      APP_UNIPILE_DSN: "http://127.0.0.1:9",
      APP_UNIPILE_API_KEY: "invented-odd-key",
      APP_UNIPILE_KEY_FILE: "/nonexistent/key"
    }
  });

test("mails with numbers as ids stay apart, each named by its own id", async () => {
  /** @param {object} m */
  const mail = m => ({ account_id: "a1", date: ISO, role: "inbox", ...m });
  answer = u =>
    u.pathname.endsWith("/accounts")
      ? { items: [null, { id: "a1", type: "outlook", sources: [null, { status: 1 }], extra: 1 }, { id: 5 }] }
      : {
          items: [
            mail({ id: 11, from_attendee: null }),
            null,
            mail({ id: 12, thread_id: null, from_attendee: { display_name: 3, identifier: "ines@example.test" } }),
            mail({ id: 13, thread_id: "t", role: "sent", to_attendees: [null], body_plain: null })
          ]
        };
  const { threads } = await connector().listThreads({});
  assert.deepEqual(
    threads.map(t => [t.id, t.with, t.last.from]),
    [
      ["mail:11", "someone", "them"],
      ["mail:12", "ines@example.test", "them"],
      ["mail:t", "someone", "me"]
    ]
  );
});

test("a reply is found behind a cursor that is a number and past an empty row; is_sender comes as 0 or 1", async () => {
  /** @type {(string | null)[]} */
  const cursors = [];
  answer = u => {
    if (u.pathname.endsWith("/accounts")) return { items: [{ id: "a1", type: "LINKEDIN" }] };
    if (u.pathname.endsWith("/messages")) {
      cursors.push(u.searchParams.get("cursor"));
      return u.searchParams.get("cursor")
        ? { items: [{ timestamp: ISO, is_sender: 0 }] }
        : { items: ["", null, { timestamp: ISO, is_sender: 1 }], cursor: 77 };
    }
    return { items: [null, { id: "c1", attendee_provider_id: "p1" }], cursor: null };
  };
  const asked = { channel: "linkedin", to: "p1", since: "2024-01-01T00:00:00.000Z" };
  assert.deepEqual(await connector().repliedSince(asked), { replied: true });
  assert.deepEqual(cursors, [null, "77"]);
});
