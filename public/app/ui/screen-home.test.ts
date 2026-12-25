/* Home before the first need: what the app holds from the CRM, counted again when a copy ends. Invented figures only.
   Run: node --test public/app/ui/screen-home.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";
import { O01COPY, O01COPYMAKE, start as startCopy } from "./copy.ts";
import { copied, readCopied, recount } from "./screen-home.ts";
import { start as startStore } from "./store.ts";

/** what a test needs of the app */
const part = v => v;

test("a copy that ends brings its people and its clients to Home, not its requests alone", async () => {
  emptyPage();
  document.body.innerHTML = "<main data-o01hf></main>";
  startStore();
  startCopy();
  /* the CRM holds nobody at first; a copy then brings everybody in */
  const holds = { people: 0, clients: 0, requests: 0 };
  const answer = async (url: string) =>
    Response.json({ available: true, total: Object.entries(holds).find(([list]) => url.endsWith(list))?.[1] });
  Object.assign(globalThis, { fetch: answer });
  Object.assign(O01COPY, O01COPYMAKE({ mode: "real", fetch: answer }));
  let drawn = () => {};
  const K = part({ redraw: () => drawn() });

  await readCopied(K);
  assert.deepEqual(copied.n, { people: 0, clients: 0, requests: 0 });

  Object.assign(holds, { people: 248, clients: 6, requests: 7 });
  const again = new Promise<void>(ok => {
    drawn = ok;
  });
  recount(K);
  await again;
  assert.deepEqual(copied.n, { people: 248, clients: 6, requests: 7 });
});
