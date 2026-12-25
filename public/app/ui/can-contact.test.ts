/* Who a page may offer to write to (canContact of data.ts): not someone found on the web whom the CRM marks "Do not contact",
   although the app keeps no mark on them. Invented data only.
   Run: node --test public/app/ui/can-contact.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";
import { start as startSampleData } from "../_data/data.ts";
import { O01COPY, O01COPYMAKE, start as startCopy } from "./copy.ts";
import { start as startData } from "./data.ts";
import { shared } from "./shared.ts";
import { start as startStore } from "./store.ts";
import { start as startWords } from "./words.ts";

test("someone found on the web who is marked in the CRM is no longer offered once the server said so, and the page is drawn again", async () => {
  Object.assign(emptyPage(), { XMLHttpRequest: undefined });
  history.replaceState(null, "", "/?nostore=1");
  const answer = (body: unknown) => new Response(JSON.stringify(body));
  const fetch = async (url: string, init?: RequestInit) => {
    const { ids = [] } = JSON.parse(String(init?.body ?? "{}"));
    if (url === "/api/v3/copy/marks")
      return answer({
        available: true,
        version: "1",
        marks: ids.includes("candidate:2")
          ? { "candidate:2": { doNotContact: true, noEmail: false, noCalls: false } }
          : {}
      });
    if (url === "/api/v3/copy/doubles/check")
      return answer({ available: true, results: [{ ref: "web-1", links: [{ id: "candidate:2" }] }] });
    return new Response("", { status: 503 });
  };
  Object.assign(globalThis, { fetch });
  startSampleData();
  startStore();
  startWords();
  startCopy();
  startData();
  Object.assign(O01COPY, O01COPYMAKE({ mode: "real", fetch }));
  const part = v => v;
  const web = part({ id: "web-1", name: "Ada Invented", positions: [] }),
    other = part({ id: "web-2", name: "Bea Invented", positions: [] });
  let drawn = 0;
  const X = shared.O01?.(
    part({
      P: [web, other],
      D: shared.DATA,
      H: {},
      NEEDS: () => [],
      stage: () => "",
      redraw() {
        drawn++;
      }
    })
  );
  assert.ok(X);
  assert.equal(X.canContact(web), true, "nothing is known yet");
  const before = drawn;
  await new Promise(done => setTimeout(done, 50));
  assert.ok(drawn > before, "the page is drawn again");
  assert.equal(X.canContact(web), false);
  assert.equal(X.canContact(other), true);
  assert.equal(X.canContact(null), true);
});
