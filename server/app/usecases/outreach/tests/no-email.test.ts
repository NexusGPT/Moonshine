/* Who may not be e-mailed (no-email.ts), asked of the copy of a CRM in a scratch database. Invented data only.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54397/app_test" node --test server/app/usecases/outreach/tests/no-email.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { linkKeys } from "../../../crm-copy/file-opt-outs.ts";
import { PREFIX as FILE_LINK } from "../../../crm-copy/person-linkedin.ts";
import { putDoc, scratchDatabase } from "../../../schedule/tests/_scratch.ts";
import { OPTED_OUT, OPTED_OUT_IN_FILE, noEmail, whyNoEmail } from "../no-email.ts";

let s: Awaited<ReturnType<typeof scratchDatabase>>;
before(async () => {
  s = await scratchDatabase();
});
after(() => s?.drop());
beforeEach(() => s.db.query("truncate crm_person, app_state, file_opt_out"));

/** a line of the copy; opted out of e-mail unless said */
const line = (
  n: string,
  {
    emails = [],
    linkedin = null,
    noEmail = true,
    dnc = false,
    removed = null,
    erased = null
  }: Partial<{
    emails: string[];
    linkedin: string | null;
    noEmail: boolean | null;
    dnc: boolean;
    removed: string | null;
    erased: string | null;
  }> = {}
) =>
  s.db.query(
    `insert into crm_person (id, kind, crm_id, first_name, emails, linkedin_url, no_email, do_not_contact, removed_at, erased_at, raw_list)
     values ('candidate:' || $1, 'candidate', $1, 'Ada', $2::jsonb, $3, $4, $5, $6, $7, '{"connector":"invented"}')`,
    [n, JSON.stringify(emails), linkedin, noEmail, dnc, removed, erased]
  );
const asked = (who: Partial<Parameters<typeof noEmail>[1]>) =>
  noEmail(s.db, { crmId: null, handle: null, mails: [], ...who });

test("found by their record, by their LinkedIn handle, by the second of two addresses in capitals", async () => {
  await line("1", {
    emails: ["ada@example.com", " Ada.Home@Example.com "],
    linkedin: "https://www.LinkedIn.com/in/Ada-Invented/"
  });
  assert.equal(await asked({ crmId: "candidate:1" }), true);
  assert.equal(await asked({ handle: "ada-invented" }), true);
  assert.equal(await asked({ mails: ["other@example.com", "ADA.HOME@EXAMPLE.COM\n"] }), true);
  assert.equal(await asked({ crmId: "candidate:2", handle: "ada", mails: ["ada@example.org"] }), false, "someone else");
});

test("a line the CRM no longer lists counts, also once it was emptied", async () => {
  await line("1", { emails: ["ada@example.com"], removed: "2026-12-01" });
  await line("2", { emails: ["bea@example.com"], removed: "2026-10-01", erased: "2026-11-01" });
  assert.equal(await asked({ mails: ["ada@example.com"] }), true);
  assert.equal(await asked({ mails: ["bea@example.com"] }), true);
});

test("the CRM has them twice and one of the two opted out: the record they are known by gives its addresses and its handle", async () => {
  await line("1", { emails: ["ada@example.com", "ada.home@example.com"], noEmail: false });
  await line("2", { emails: ["ada.home@example.com"] });
  await line("3", { linkedin: "https://linkedin.com/in/cleo-invented", noEmail: null });
  await line("4", { linkedin: "http://be.linkedin.com/in/Cleo-Invented" });
  assert.equal(await asked({ crmId: "candidate:1" }), true);
  assert.equal(await asked({ crmId: "candidate:3" }), true);
});

test("a handle with an accent is the same person however the address writes it", async () => {
  await line("1", { linkedin: "https://www.linkedin.com/in/jos%C3%A9-invented" });
  await line("2", { linkedin: "https://www.linkedin.com/in/zoë-invented" });
  assert.equal(await asked({ handle: "josé-invented" }), true);
  assert.equal(await asked({ handle: "zoë-invented" }), true);
});

test("the LinkedIn address kept from a file counts when the CRM holds none, under the key its store uses", async () => {
  await line("1");
  await line("2", { linkedin: "https://www.linkedin.com/in/the-crm-says" });
  for (const n of ["1", "2"])
    await putDoc(s.db, `${FILE_LINK}candidate:${n}`, { url: `https://www.linkedin.com/in/file-${n}-invented` });
  assert.equal(await asked({ handle: "file-1-invented" }), true);
  assert.equal(await asked({ handle: "file-2-invented" }), false, "the CRM's own address wins");
});

test("an imported file says it: by their record, a page's id, an address or a handle, and through a record that shares an address", async () => {
  await line("1", { emails: ["ada@example.com", "ada.home@example.com"], noEmail: false });
  await line("2", { emails: ["bea@example.com"] });
  const told = (key: string) => s.db.query("insert into file_opt_out (import_id, key) values ('0a1b2c3d', $1)", [key]);
  for (const key of ["copy:candidate:1", "app:pdl-7", "mail:cy@example.com", ...linkKeys("josé-invented")])
    await told(key);
  for (const who of [
    { crmId: "candidate:1" },
    { mails: ["ADA.HOME@example.com"] },
    { id: "pdl-7" },
    { mails: ["other@example.com", " Cy@example.com"] },
    { handle: "José-invented" },
    { handle: "jos%c3%a9-invented" }
  ])
    assert.equal(await whyNoEmail(s.db, { crmId: null, handle: null, mails: [], ...who }), OPTED_OUT_IN_FILE);
  assert.equal(await whyNoEmail(s.db, { crmId: "candidate:2", handle: null, mails: [] }), OPTED_OUT);
  assert.equal(await asked({ id: "pdl-8", handle: "jose-invented", mails: ["dora@example.com"] }), false);
});

test("nobody is stopped by an empty value, a CRM that says nothing, or 'Do not contact', which is another rule", async () => {
  await line("1", { emails: ["", " "], linkedin: "" });
  await line("2", { emails: ["bea@example.com"], noEmail: null });
  await line("3", { emails: ["cleo@example.com"], noEmail: false });
  await line("4", { emails: ["dora@example.com"], noEmail: null, dnc: true });
  assert.equal(await asked({}), false, "none of the three is known");
  assert.equal(await asked({ handle: " ", mails: ["", " "] }), false);
  assert.equal(await asked({ mails: ["bea@example.com", "cleo@example.com", "dora@example.com"] }), false);
  assert.doesNotMatch(readFileSync(new URL("../no-email.ts", import.meta.url), "utf8"), /do_not_contact/);
});

test("no copy of a CRM: nobody opted out; a database that does not answer: it throws, never 'no'", async () => {
  await assert.rejects(
    noEmail(
      { query: async () => Promise.reject(new Error("connection lost")) },
      { crmId: null, handle: null, mails: [] }
    ),
    /connection lost/
  );
  await s.db.query("alter table crm_person rename to crm_person_away");
  try {
    assert.equal(await asked({ mails: ["ada@example.com"] }), false);
  } finally {
    await s.db.query("alter table crm_person_away rename to crm_person");
  }
});
