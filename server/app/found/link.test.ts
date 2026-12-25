/*
   Run: node --test server/app/found/link.test.ts (own scratch databases) */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { linkCrm, crmByHandle, crmHandleSql } from "./link.ts";
import { savePage } from "./store.ts";
import { scratch, pdlRecord, renidlyRow } from "./_harness.ts";
import { ALLOWED_SQL } from "../routes/v3/similar.ts";
import { matchLinkSql, PREFIX } from "../crm-copy/person-linkedin.ts";
import { mapPerson } from "../routes/v3/people-search.ts";
import { mapSearchRow } from "../../../connectors/people-search/renidly/lib/map.ts";

let S;
/* the caller passes the comparison of the find-similar route (a test file is outside the scan of guard L9) */
const RULE = { ALLOWED_SQL, matchLinkSql };
const crm = (id, link, dnc = false) =>
  S.db.query(
    "insert into crm_person (id, kind, crm_id, linkedin_url, do_not_contact) values ($1, 'candidate', $2, $3, $4)",
    [id, id.split(":")[1], link, dnc]
  );

describe("found store CRM link", () => {
  before(async () => {
    S = await scratch("link");
    await savePage(S.db, {
      runId: "run-link-1",
      vendor: "pdl",
      people: [1, 2, 3, 4].map(n => mapPerson(pdlRecord(n)))
    });
    await savePage(S.db, {
      runId: "run-link-2",
      vendor: "renidly",
      people: [mapSearchRow(renidlyRow(5)), mapSearchRow(renidlyRow(6, { handle: null }))]
    });
    await crm(
      "candidate:901",
      "https://www.linkedin.com/in/Zorvan-Quillet-1/"
    ); /* the CRM's own link, other case and a slash */
    await crm("candidate:902", "  ", true); /* no own link: the link kept from its files, do not contact */
    await S.db.query("insert into app_state (key, value) values ($1, $2::jsonb)", [
      `${PREFIX}candidate:902`,
      JSON.stringify({ url: "https://linkedin.com/in/zorvan-quillet-2", from: "file-zz" })
    ]);
    await crm(
      "candidate:903",
      "https://www.linkedin.com/in/vellis-ardon-5?trk=zz",
      true
    ); /* do not contact, own link */
    await crm("candidate:904", "https://www.linkedin.com/in/nobody-found-zz"); /* no found person */
    await crm("candidate:905", null); /* no link at all */
  });
  after(async () => {
    if (S) await S.drop();
  });

  it("L1 the comparison is the one of similar.ts ALLOWED_SQL, matchLinkSql inside", () => {
    const h = crmHandleSql(RULE, true);
    assert.ok(ALLOWED_SQL(true, true).includes(h));
    assert.ok(h.includes(matchLinkSql("b.linkedin_url", "b.id")));
    assert.ok(ALLOWED_SQL(true, false).includes(crmHandleSql(RULE, false)));
    assert.throws(() => crmHandleSql({}), /needs ALLOWED_SQL/);
  });

  it("L2 linked by the CRM's own link and by the kept file link; do not contact is linked and marked; nothing else is touched", async () => {
    const r = await linkCrm(S.db, RULE);
    const people = r.people
      .map(({ key, crmPersonId, basis, doNotContact }) => ({ key, crmPersonId, basis, doNotContact }))
      .sort((a, b) => (a.key < b.key ? -1 : 1));
    assert.deepEqual(people, [
      { key: "li:vellis-ardon-5", crmPersonId: "candidate:903", basis: "crm-link", doNotContact: true },
      { key: "li:zorvan-quillet-1", crmPersonId: "candidate:901", basis: "crm-link", doNotContact: false },
      { key: "li:zorvan-quillet-2", crmPersonId: "candidate:902", basis: "file-link", doNotContact: true }
    ]);
    assert.deepEqual([r.linked, r.changed, r.doNotContact], [3, 3, 2]);
    const rows = (await S.db.query("select key, crm_person_id, crm_link_basis from found_person order by key")).rows;
    assert.deepEqual(
      rows.filter(x => x.crm_person_id).map(x => x.key),
      ["li:vellis-ardon-5", "li:zorvan-quillet-1", "li:zorvan-quillet-2"]
    );
    assert.equal(rows.length, 6);
  });

  it("L2 someone the CRM no longer lists gives the mark, and is linked for it only", () => {
    const at = (id: string, dnc = false, gone = false) => ({
      link: "https://www.linkedin.com/in/ada",
      id,
      own: true,
      dnc,
      gone
    });
    const linked = (...lines: ReturnType<typeof at>[]) => crmByHandle(lines).map(({ id, dnc }) => [id, dnc]);
    assert.deepEqual(linked(at("candidate:1", true, true), at("candidate:2")), [["candidate:2", true]]);
    assert.deepEqual(linked(at("candidate:1", true, true)), [["candidate:1", true]]);
    assert.deepEqual(linked(at("candidate:1", false, true)), []);
    assert.deepEqual(linked(at("candidate:1"), at("candidate:2", true)), [["candidate:2", true]]);
  });

  it("L3 a second call changes nothing; no CRM copy answers skipped", async () => {
    const r = await linkCrm(S.db, RULE);
    assert.deepEqual([r.linked, r.changed], [3, 0]);
    await assert.rejects(linkCrm(S.db, JSON.parse("null")), /needs ALLOWED_SQL/);
    const bare = await scratch("linkbare", { app: false });
    try {
      assert.deepEqual(await linkCrm(bare.db, RULE), {
        linked: 0,
        changed: 0,
        doNotContact: 0,
        people: [],
        skipped: "no-crm-copy"
      });
    } finally {
      await bare.drop();
    }
  });
});
