/* How to reach a person a search found (searches/contact.ts): the details are offered only when the people search gives them, asked only
   on the press and once, then shown, or "No email or phone found", or the server's refusal in its words. Invented people and
   placeholder addresses only.
   Run: node --test public/app/ui/found-contact.test.ts */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { STANDS, askReach, linksOf, outWords, reachOf } from "./searches/contact.ts";
import { OUT_OF_CREDITS } from "../../../server/app/found/people-connector.ts";
import { pdlPerson } from "./searches/person.ts";
import { shared } from "./shared.ts";
import { APPSERVICE, start as words } from "./words.ts";

/* the few parts of a page's object that a test needs */
const part = v => v;
const RUN = "run-invented-1",
  K = part({ redraw() {} });
Object.assign(shared, { O01: () => ({}) });
words();
const person = () =>
  part({
    pdl: true,
    id: "pdl-per_a1b2c3d4e5f6a7b8c9d0e1f2",
    name: "Ines Vandaal",
    linkedin: "https://www.linkedin.com/in/ines-vandaal-invented"
  });
/** a server that answers `status` and `body`, and records what it was asked */
function server(status, body) {
  const asked: [string, unknown][] = [];
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (url, init) => {
      asked.push([url, JSON.parse(init.body)]);
      return { status, json: async () => body };
    }
  });
  return asked;
}
beforeEach(() => {
  STANDS.clear();
  APPSERVICE.searchContact = true;
});

test("not offered when the people search gives no contact details, nor for a person of no run", () => {
  assert.equal(reachOf(person(), "").button, null);
  APPSERVICE.searchContact = false;
  assert.equal(reachOf(person(), RUN).button, null);
});

test("offered: one button, nothing asked before the press; two presses ask the run's person once, and what was found is shown", async () => {
  const p = person(),
    asked = server(200, {
      contact: { email: "ines.vandaal@example.com", phone: "+44 7700 900123", askedAt: "2026-12-21T10:00:00.000Z" },
      paid: true
    });
  const before = reachOf(p, RUN);
  assert.equal(before.button?.text, "Get contact details");
  assert.match(before.note?.text ?? "", /paid with its credits/, "the price is said before the press");
  assert.deepEqual(before.none, [], 'not asked yet is not "nothing found"');
  assert.equal(asked.length, 0, "nothing is asked by reading it");
  const first = askReach(K, p, RUN);
  assert.equal(reachOf(p, RUN).button?.busy, true);
  await Promise.all([first, askReach(K, p, RUN)]);
  assert.deepEqual(asked, [["/api/v3/people-search/contact", { runId: RUN, id: "per_a1b2c3d4e5f6a7b8c9d0e1f2" }]]);
  const now = reachOf(p, RUN);
  assert.deepEqual(
    [...now.mails, ...now.phones].map(w => w.value),
    ["ines.vandaal@example.com", "+44 7700 900123"]
  );
  assert.equal(now.button, null, "asked once: no button again");
});

test('nothing found: "No email or phone found" and no button', async () => {
  const p = person();
  server(200, { contact: { email: null, phone: null, askedAt: "2026-12-21T10:00:00.000Z" }, paid: true });
  await askReach(K, p, RUN);
  assert.deepEqual(reachOf(p, RUN).none, ["No email or phone found for this person."]);
  assert.equal(reachOf(p, RUN).button, null);
});

test("a refusal is said in the server's words, with Try again", async () => {
  const p = person(),
    said = "The people search has no credits left: add credits, then try again.";
  server(400, { error: { code: "refused", message: said, field: null } });
  await askReach(K, p, RUN);
  assert.equal(reachOf(p, RUN).note?.text, said);
  assert.equal(reachOf(p, RUN).button?.text, "Try again");
});

test("a person read again with the contact details kept for them shows them at once, with no button", () => {
  const p = pdlPerson(
    {
      id: "per_a1b2c3d4e5f6a7b8c9d0e1f2",
      name: "Ines Vandaal",
      linkedin: "https://www.linkedin.com/in/ines-vandaal-invented",
      contactKept: { email: "ines.vandaal@example.com", phone: "+44 7700 900123", askedAt: "2026-12-21T10:00:00.000Z" }
    },
    0
  );
  const now = reachOf(p, RUN);
  assert.deepEqual(
    [...now.mails, ...now.phones].map(w => w.value),
    ["ines.vandaal@example.com", "+44 7700 900123"]
  );
  assert.equal(now.button, null, "asked before: no button");
});

test("a stored address that is a script is no link; each page stands once", () => {
  const url = "https://www.linkedin.com/in/ines-vandaal-invented";
  assert.deepEqual(
    linksOf(
      part({
        linkedin: "javascript:alert(1)",
        contact: {
          profiles: [
            { network: "github", url: " JavaScript:alert(1)" },
            { network: "linkedin", url },
            { network: "linkedin", url: `${url}/` }
          ]
        }
      })
    ).map(l => l.url),
    [url]
  );
});

test("out of credits names no button that is not there", () => {
  const said = outWords(OUT_OF_CREDITS);
  assert.doesNotMatch(OUT_OF_CREDITS, /Continue/);
  assert.match(said, /Add credits in .+, then press Get full info again\.$/);
});
