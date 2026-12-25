/* The import as the window holds it (state.ts), with a server that answers when the test says so. Invented data only.
   Run: node --test public/app/ui/import/state.test.ts */
import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import type { ImportCheck, ImportField } from "../../../../src/contracts/import.ts";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { start as startCopy } from "../copy.ts";
import { start as startStore } from "../store.ts";
import * as I from "./state.ts";

/* the undo waits for what the page has to save: here it saves nothing */
emptyPage();
Object.assign(globalThis, { CustomEvent: window.CustomEvent });
history.replaceState(null, "", "/?nostore=1");
startStore();
startCopy();

type Asked = {
  path: string;
  body: { text: string; columns?: (ImportField | null)[]; expect?: number; file?: string; id?: string };
};
const asked: Asked[] = [];
let answers: ((r: Response | Error) => void)[] = [],
  added = 0;
globalThis.fetch = (url: RequestInfo | URL, init?: RequestInit) => {
  asked.push({ path: String(url), body: JSON.parse(String(init?.body)) });
  return new Promise<Response>((yes, no) => answers.push(r => (r instanceof Error ? no(r) : yes(r))));
};
const settle = async () => {
  for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r));
};
/** Answers the oldest question that waits. */
async function answer(status: number, body: object) {
  answers.shift()?.(Response.json(body, { status }));
  await settle();
}
const csv = (name: string, text = "Nom;Ville;Note\nDrovanek;Liège;x\n") => new File([text], name);
const checked = (more: Partial<ImportCheck> = {}): ImportCheck => ({
  columns: [
    { at: 0, heading: "Nom", sample: "Drovanek", to: "name" },
    { at: 1, heading: "Ville", sample: "Liège", to: "town" },
    { at: 3, heading: "Note", sample: "x", to: null }
  ],
  add: 2,
  here: { n: 0, first: [] },
  optOuts: 0,
  unread: { n: 0, first: [] },
  ...more
});
async function dropped(more?: Partial<ImportCheck>) {
  void I.take(csv("people.csv"));
  await settle();
  await answer(200, checked(more));
}
beforeEach(() => {
  asked.length = 0;
  answers = [];
  added = 0;
  I.start({ draw() {}, added: () => void added++ });
});

test("a file: its name shows at once, then the figures; nothing is added before the press", async () => {
  void I.take(csv("people.csv"));
  assert.deepEqual([I.S.name, I.S.reading, I.S.view], ["people.csv", true, "file"]);
  await settle();
  assert.deepEqual(asked, [{ path: "/api/v3/import/check", body: { text: "Nom;Ville;Note\nDrovanek;Liège;x\n" } }]);
  await answer(200, checked());
  assert.deepEqual([I.S.view, I.canAdd(), [...I.S.folded]], ["check", true, [3]]);
  assert.equal(asked.length, 1);
  void I.add();
  await settle();
  assert.deepEqual(asked[1].path, "/api/v3/import");
  assert.deepEqual([asked[1].body.expect, asked[1].body.columns], [2, ["name", "town", null, null]]);
  assert.equal(asked[1].body.file, "people.csv");
  await answer(200, { id: "0a1b2c3d", added: 2, optOuts: 0 });
  assert.deepEqual([I.S.view, I.S.added, added], ["done", 2, 1]);
});

test("a refused file says why, and another can be dropped at once", async () => {
  await I.take(csv("people.xlsx", "PK\u0003\u0004zip"));
  assert.match(I.S.refused, /^This is an Excel file/);
  await I.take(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.csv"));
  assert.equal(I.S.refused, "This file is over 5 MB.");
  assert.equal(asked.length, 0, "neither is sent");
  void I.take(csv("headings.csv", "Nom\n"));
  assert.equal(I.S.refused, "", "the last refusal is not of this file");
  await settle();
  await answer(400, { error: { code: "invalid", message: "This file is empty.", field: "text" } });
  assert.deepEqual([I.S.view, I.S.refused], ["file", "This file is empty."]);
  await dropped();
  assert.equal(I.S.view, "check");
});

test("an answer that comes after another file was dropped is not listened to", async () => {
  void I.take(csv("one.csv"));
  await settle();
  void I.take(csv("two.csv", "Nom\nVantreck\n"));
  await settle();
  await answer(200, checked({ add: 99 }));
  assert.deepEqual([I.S.view, I.S.name, I.S.reading], ["file", "two.csv", true]);
  await answer(200, checked({ add: 1 }));
  assert.equal(I.S.check?.add, 1);
});

test("two columns for one place: the last one chosen takes it; the old figures stay and Add waits", async () => {
  await dropped();
  I.send(3, "town");
  assert.deepEqual(I.S.to, ["name", null, null, "town"]);
  assert.deepEqual([I.S.check?.add, I.canAdd()], [2, false]);
  I.send(3, "title");
  await answer(200, checked({ add: 7 }));
  assert.deepEqual([I.S.check?.add, I.canAdd()], [2, false], "the answer to the choice before");
  await answer(200, checked({ add: 1 }));
  assert.deepEqual([I.S.check?.add, I.canAdd()], [1, true]);
  assert.deepEqual(asked.at(-1)?.body.columns, ["name", null, null, "title"]);
  assert.deepEqual([...I.S.folded], [3], "a column stays where it is while its list is open");
  I.folded();
  assert.deepEqual([...I.S.folded], [1]);
});

test("no column for the name: nobody can be added", async () => {
  await dropped();
  I.send(0, null);
  await answer(200, checked({ add: 0, unread: { n: 2, first: [] } }));
  assert.deepEqual([I.named(), I.canAdd(), I.allHere()], [false, false, false]);
  await I.add();
  assert.equal(asked.length, 2);
});

test("a check with no answer keeps every choice, and is asked again", async () => {
  await dropped();
  I.send(3, "title");
  answers.shift()?.(new Error("offline"));
  await settle();
  assert.deepEqual([I.S.to[3], I.S.problem?.retry, I.canAdd()], ["title", true, false]);
  I.retry();
  await answer(200, checked());
  assert.deepEqual([I.S.problem, I.canAdd()], [null, true]);
});

test("figures that changed since the check: nothing is added and the new ones show; a failure says so", async () => {
  await dropped();
  void I.add();
  await answer(409, checked({ add: 1, here: { n: 1, first: [{ name: "Maëlis Drovanek", by: "email" }] } }));
  assert.deepEqual([I.S.view, I.S.check?.add, I.canAdd(), added], ["check", 1, true, 0]);
  assert.match(I.S.problem?.words ?? "", /^Nothing was added/);
  void I.add();
  assert.equal(asked.at(-1)?.body.expect, 1);
  await answer(500, { error: { code: "internal", message: "internal error", field: null } });
  assert.deepEqual([I.S.problem?.words, I.canAdd()], ["Nothing was added. Try again.", true]);
});

test("one press adds once, and an add that takes over a second shows it", async t => {
  await dropped();
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => mock.timers.reset());
  void I.add();
  void I.add();
  I.send(3, "title");
  assert.deepEqual([asked.length, I.S.to[3], I.S.slow], [2, null, false]);
  mock.timers.tick(1000);
  assert.equal(I.S.slow, true);
  await answer(200, { id: "0a1b2c3d", added: 2 });
  assert.deepEqual([I.S.view, I.S.slow], ["done", false]);
});

test("everybody is known: there is nothing to add", async () => {
  await dropped({ add: 0, here: { n: 2, first: [] }, unread: { n: 1, first: [{ line: 4, why: "no-name" }] } });
  assert.deepEqual([I.allHere(), I.canAdd()], [true, false]);
});

test("a column that may be an opt-out is shown, also when everybody is known, until it goes somewhere", async () => {
  const columns = checked().columns.map(c =>
    c.at === 3 ? { ...c, heading: "Newsletter", aboutMail: true as const } : c
  );
  await dropped({ columns, add: 0, here: { n: 2, first: [] } });
  assert.deepEqual([I.unsure(), I.allHere()], [true, false]);
  I.send(3, "noEmail");
  assert.equal(I.unsure(), false);
});

test("everybody is known, and the file tells opt-outs: there is something to save", async () => {
  await dropped({ add: 0, here: { n: 2, first: [] }, optOuts: 1 });
  assert.deepEqual([I.allHere(), I.canAdd()], [true, true]);
  void I.add();
  await settle();
  assert.equal(asked.at(-1)?.body.expect, 0);
  await answer(200, { id: "0a1b2c3d", added: 0, optOuts: 1 });
  assert.deepEqual([I.S.view, I.S.optOuts], ["done", 1]);
});

test("an undo that failed says so and stays; one press more, and it says who stays", async () => {
  await dropped();
  void I.add();
  await settle();
  await answer(200, { id: "0a1b2c3d", added: 240, optOuts: 0 });
  const press = async (status: number, body: object) => {
    void I.undo();
    void I.undo();
    await settle();
    await answer(status, body);
  };
  await press(500, {});
  assert.deepEqual([I.S.problem?.words, I.S.undone, I.S.id], ["The import was not undone. Try again.", "", "0a1b2c3d"]);
  await press(200, { removed: 238, stay: 2, left: [] });
  assert.deepEqual(
    [I.S.problem, I.S.undone],
    [null, "238 people removed. 2 stay: they are in a need or a conversation."]
  );
  const undos = asked.filter(a => a.path === "/api/v3/import/undo");
  assert.deepEqual(
    undos.map(a => a.body.id),
    ["0a1b2c3d", "0a1b2c3d"],
    "two presses at once are one"
  );
  void I.undo();
  await settle();
  assert.equal(asked.filter(a => a.path === "/api/v3/import/undo").length, 2, "and it is done once");
});

test("an import of yesterday has nothing to press any more", async () => {
  await dropped();
  void I.add();
  await settle();
  await answer(200, { id: "0a1b2c3d", added: 2, optOuts: 0 });
  void I.undo();
  await settle();
  await answer(404, { error: { code: "not-found" } });
  assert.deepEqual([I.S.problem?.words, I.S.id], ["This import can no longer be undone.", ""]);
});
