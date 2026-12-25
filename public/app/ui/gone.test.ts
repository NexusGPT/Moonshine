/* The mark of someone the CRM no longer lists and a need still holds (gone.ts, table/cells.tsx). Invented data only.
   Run: node --test public/app/ui/gone.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";
import { O01COPY, O01COPYMAKE, start } from "./copy.ts";
import { shared } from "./shared.ts";

emptyPage();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
Object.assign(shared, { O01: () => ({ real: true, needs: [] }) });
/** what a test needs of a person */
const part = v => v;

test("it shows beside the people the server names, asked once for a whole table, and beside nobody else", async () => {
  let asked = 0;
  start();
  const fetch = async () => {
    asked++;
    return new Response(JSON.stringify({ available: true, goneInUse: ["candidate:2"] }));
  };
  Object.assign(O01COPY, O01COPYMAKE({ mode: "real", fetch }));
  const { NoLongerInCrm } = await import("./table/cells.tsx");
  const page = document.createElement("div"),
    root = createRoot(page),
    rows = [{ bo: { id: "candidate:1" } }, { bo: { id: "candidate:2" } }, { bo: null }, {}];
  await act(async () => {
    root.render(rows.map((p, key) => createElement("p", { key }, createElement(NoLongerInCrm, { p: part(p) }))));
  });
  assert.deepEqual(
    [...page.children].map(p => p.textContent),
    ["", "No longer in the CRM", "", ""]
  );
  assert.equal(asked, 1);
  await act(async () => root.unmount());
});
