/* The History of Connections: what a line says of a moment stays true of it, whatever came after. Invented data only.
   Run: node --test public/app/ui/connections/history.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { refusedCard } from "../connect-part.ts";
import type { Card } from "../connector-row.ts";
import { start } from "../screen-connections.ts";
import { start as startStore } from "../store.ts";
import { start as startWords } from "../words.ts";

emptyPage();
startWords();
startStore();
start();
const { events } = await import("./history.ts");

const CRM: Card = {
  kind: "crm",
  name: "folio",
  label: "Folio",
  state: "connected",
  source: "typed",
  last4: "7f3a",
  testedAt: "2026-03-02T11:27:00Z",
  can: ["test"]
};
const said = (c: Card) => events([c]).map(e => [e.what, e.more]);

test("a copy that was refused later takes nothing back from the test that passed", () => {
  const passed = said(CRM);
  assert.deepEqual(passed, [["Your CRM tested: connected", "The key that ends in 7f3a worked."]]);
  assert.deepEqual(said(refusedCard(CRM, { at: "2026-03-02T12:04:00Z" })), passed);
  assert.deepEqual(said({ ...CRM, state: "failed", reason: "the key was refused" }), [
    ["Your CRM tested: failed", "the key was refused"]
  ]);
});
