/* An opened conversation of the app's database: every stored message of it is read and drawn. Invented people only.
   Run: node --test public/app/ui/inbox/opened.test.ts */
import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { readMessages } from "./server.ts";
import { storedThreads } from "./stored.ts";
import type { ServerThread } from "./types.ts";

const parsed = <T>(v: object): T => JSON.parse(JSON.stringify(v));
const K = parsed<App>({ P: [{ id: "person-ines", name: "Ines Vandaal" }] }),
  X = parsed<Needs>({ needs: [], real: true });
const LAST = { at: "2026-12-18T10:00:00.000Z", direction: "in", text: "Tell me more." };
const item = (): ServerThread => ({
  kind: "thread",
  person: { id: "person-ines" },
  threadId: "t-1",
  lastMessage: LAST,
  waiting: true,
  mine: true
});
const MESSAGES = [
  {
    direction: "out",
    text: "Invented step.",
    at: "2026-12-17T10:00:00.000Z",
    mine: true,
    author: { memberId: "m-lena" }
  },
  { direction: "in", text: "Hello.", at: "2026-12-17T12:00:00.000Z", mine: true, author: null },
  { ...LAST, mine: true, author: null }
];
const drawn = (items: ServerThread[]) =>
  storedThreads(K, X, { c: {} }, items, "m-lena", {})[0].msgs.flatMap(m => (m.t ? [[m.by, m.t]] : []));
afterEach(() => mock.restoreAll());

test("an opened conversation draws every stored message, not only the last one", async () => {
  const items = [item()];
  assert.deepEqual(drawn(items), [["them", "Tell me more."]]);
  const asked: string[] = [];
  mock.method(globalThis, "fetch", async (url: string) => {
    asked.push(url);
    return Response.json({ data: { items: [item()], openThread: { threadId: "t-1", messages: MESSAGES } } });
  });
  let done = 0;
  await readMessages(items, "t-1", () => done++);
  await readMessages(items, "t-1", () => done++);
  assert.deepEqual(asked, ["/api/screens/inbox?thread=t-1"], "asked once, not at each draw");
  assert.equal(done, 1);
  assert.deepEqual(drawn(items), [
    ["m-lena", "Invented step."],
    ["them", "Hello."],
    ["them", "Tell me more."]
  ]);
});

test("an answer sent while the messages were read stays; one the read already holds is drawn once", async () => {
  const items = [{ ...item(), sent: [{ at: "2026-12-18T11:00:00.000Z", text: "First answer." }] }];
  mock.method(globalThis, "fetch", async () => {
    items[0].sent.push({ at: "2026-12-18T11:05:00.000Z", text: "Second answer." });
    return Response.json({
      data: {
        items: [item()],
        openThread: {
          messages: [LAST, { direction: "out", text: "First answer.", at: "2026-12-18T11:00:00.000Z", mine: true }]
        }
      }
    });
  });
  await readMessages(items, "t-1", () => {});
  assert.deepEqual(
    drawn(items).map(([, t]) => t),
    ["Tell me more.", "First answer.", "Second answer."]
  );
});

test("a read that fails keeps the last message on the page", async () => {
  const items = [item()];
  mock.method(globalThis, "fetch", async () => new Response("", { status: 500 }));
  await readMessages(items, "t-1", () => assert.fail("nothing to draw again"));
  assert.deepEqual(drawn(items), [["them", "Tell me more."]]);
});

test("a message that did not go says so, with why and what is still open", () => {
  const out = { direction: "out", text: "First answer.", at: "2026-12-18T11:00:00.000Z", mine: true },
    noteOf = (state: string, reason: string | null, sendMode = "live") =>
      storedThreads(
        K,
        X,
        { c: {} },
        [{ ...item(), messages: [{ ...out, sendMode, undelivered: state ? { state, reason } : null }] }],
        "m-lena",
        {}
      )[0].msgs.at(-1)?.note;
  assert.equal(noteOf("failed", "they are not a connection"), "Not sent: they are not a connection.");
  assert.equal(noteOf("waiting", "your account is signed out"), "Not sent yet: your account is signed out.");
  assert.equal(noteOf("unknown", "look on the network"), "It may not have gone: look on the network.");
  assert.equal(noteOf("failed", null), "Not sent.");
  assert.equal(noteOf("", null, "dry run"), "Not sent: dry run.");
  assert.equal(noteOf("", null), undefined);
});
