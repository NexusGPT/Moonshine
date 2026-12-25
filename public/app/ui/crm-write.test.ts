/* What "Add to the CRM" sends (crm-write.ts). Run: node --test public/app/ui/crm-write.test.ts */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const posts: { leftOut: string[]; fields: { [key: string]: unknown } }[] = [];
let answer = (): Response => Response.json({});
Object.defineProperty(globalThis, "fetch", {
  value: async (_: string, r: RequestInit) => {
    if (r.method === "GET") return Response.json({ mode: "real", enabled: true, reason: "" });
    posts.push(JSON.parse(String(r.body)));
    return answer();
  }
});
/* the window is drawn by React: here it is an empty one */
registerHooks({
  resolve: (name, context, next) =>
    name.endsWith("/panel.tsx")
      ? { url: "data:text/javascript,export const openPanel = () => ({ draw() {}, close() {} })", shortCircuit: true }
      : next(name, context)
});
(await import("./words.ts")).start();
const crm = await import("./crm-write.ts"),
  { S, must } = crm;
const settled = () => new Promise(r => setTimeout(r));
/** the panel on an invented person */
async function open(kind = "candidate") {
  const p = Object.assign(Object.create(null), { name: "Sam Example", headline: "Planner", skills: ["Rail"] });
  crm.AppCrmWrite.open(p, { kind, text: "A call" });
  await settled();
}

test("a field left out is named and its value is not sent; what is being typed is sent as typed", async () => {
  await open();
  crm.send(must("comment"), false);
  crm.change(must("skills"));
  S.text = "Rail, Tenders";
  answer = () => Response.json({ written: true, crmId: 12 });
  await crm.write();
  assert.deepEqual(posts.at(-1)?.leftOut, ["comment"]);
  assert.equal("comment" in (posts.at(-1)?.fields ?? {}), false);
  assert.deepEqual(posts.at(-1)?.fields.skills, ["Rail", "Tenders"]);
  assert.equal(S.phase, "written");
  assert.equal(S.crmId, "12");
});

test("Escape leaves a value as it was, and a refusal keeps the changes and names its field", async () => {
  await open("note");
  crm.change(must("text"));
  S.text = "Another text";
  crm.drop();
  assert.equal(must("text").v, "A call");
  answer = () => Response.json({ error: { message: "too short", field: "text" } }, { status: 422 });
  await crm.write();
  assert.deepEqual([S.phase, S.field, S.reason], ["refused", "text", "too short"]);
  crm.change(must("text"));
  S.text = "A longer text";
  crm.save();
  assert.equal(S.field, null);
  assert.equal(must("text").v, "A longer text");
});

test("an answer for one person is not shown on the panel of the next", async () => {
  await open();
  let release = (_: Response) => {};
  const late = new Promise<Response>(r => (release = r));
  Object.defineProperty(globalThis, "fetch", { value: () => late });
  const sent = crm.write();
  assert.equal(S.phase, "writing");
  crm.close();
  Object.defineProperty(globalThis, "fetch", { value: async () => Response.json({ mode: "real", enabled: true }) });
  await open("note");
  release(Response.json({ written: true, crmId: 1 }));
  await sent;
  assert.equal(S.phase, "review");
});

test("someone of an imported file has no record in the CRM: they are written as new, not as a note", async () => {
  const p = (id: string) => Object.assign(Object.create(null), { name: "Sam Example", bo: { id } });
  assert.equal(crm.crmNo(p("candidate:file-0a1b2c3d-2")), "");
  assert.equal(crm.crmNo(p("candidate:51001")), "51001");
  crm.AppCrmWrite.open(p("candidate:file-0a1b2c3d-2"), {});
  assert.equal(S.kind, "candidate");
  crm.AppCrmWrite.open(p("candidate:51001"), {});
  assert.equal(S.kind, "note");
});
