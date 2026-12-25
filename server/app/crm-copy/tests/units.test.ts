// node --test units.test.ts : the pieces of the import engine one by one: the tables, the removal of the three fields, the caller,
// the mappers. The scratch database app_crm_scratch_<pid> is made for the table test and dropped at the end.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { makeScratch, loadEngine, captureConsole } from "./scratch-db.ts";
import { ALL_TABLES } from "./_helpers.ts";

const schema = await loadEngine("schema.ts");
const { strip, NEVER_STORED } = await loadEngine("strip.ts");
const { createCopyCaller } = await loadEngine("call.ts");
const { mapPersonList, mapPersonDetail, nameSearchOf } = await loadEngine("map-person.ts");
const { mapCompanyList } = await loadEngine("map-company.ts");
const { mapOpportunityList } = await loadEngine("map-opportunity.ts");
const { mapContactList } = await loadEngine("map-contact.ts");
const { mapPositioningList } = await loadEngine("map-positioning.ts");
const { mapActionList } = await loadEngine("map-action.ts");
const cap = captureConsole();
let scratch: import("./scratch-db.ts").Scratch;
before(async () => {
  scratch = await makeScratch();
});
after(async () => {
  cap.restore();
  if (scratch) await scratch.drop();
});

const LEAD_SQL = "runs/night/lanes/v3/crm-sync/crm-copy.up.sql";

test("the reason of a proposal: CRM's { typeOf, detail } keeps typeOf as text when over 0, else the detail when filled, else null", () => {
  const rel = {
    dependsOn: { data: { id: "12", type: "candidate" } },
    opportunity: { data: { id: "5", type: "opportunity" } }
  };
  const reason = stateReason =>
    mapPositioningList({
      id: "6",
      type: "positioning",
      attributes: { state: 1, ...(stateReason === undefined ? {} : { stateReason }) },
      relationships: rel
    }).state_reason;
  assert.equal(reason({ typeOf: 3, detail: "" }), "3");
  assert.equal(reason({ typeOf: 2, detail: "a free text" }), "2", "the number wins over the detail");
  assert.equal(reason({ typeOf: 0, detail: "a free text" }), "a free text");
  assert.equal(reason({ typeOf: 0, detail: "" }), null);
  assert.equal(reason({ typeOf: 0 }), null);
  assert.equal(reason(undefined), null);
  assert.equal(reason(4), "4", "a bare number is kept as text, as before");
});

test("the tables: ensureCrmCopy makes the eight tables of the lead's SQL and the opt-outs of a file, twice without error, and nothing else", async () => {
  await schema.ensureCrmCopy(scratch.db);
  await schema.ensureCrmCopy(scratch.db);
  const { rows } = await scratch.db.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by table_name"
  );
  assert.deepEqual(
    rows.map(r => r.tableName),
    [...ALL_TABLES, "file_opt_out"].sort()
  );
  const { rows: ext } = await scratch.db.query(
    "select extname from pg_extension where extname in ('pg_trgm','unaccent') order by 1"
  );
  assert.deepEqual(
    ext.map(r => r.extname),
    ["pg_trgm", "unaccent"]
  );
});

test("the tables: the SQL in the module is the lead's file, word for word", {
  skip: !existsSync(LEAD_SQL) && "the lead's file is not on this machine"
}, () => {
  assert.equal(schema.CRM_COPY_SQL.trim(), readFileSync(LEAD_SQL, "utf8").trim());
});

test("never stored: strip removes dateOfBirth, civility and thumbnail at any depth, in lists and objects, and leaves the rest", () => {
  assert.deepEqual([...NEVER_STORED].sort(), ["civility", "dateOfBirth", "thumbnail"]);
  const row = {
    id: "1",
    attributes: {
      civility: 1,
      dateOfBirth: "1888-01-01",
      thumbnail: "x",
      firstName: "A",
      references: [{ thumbnail: "y", title: "t", deep: { civility: 2, keep: [{ dateOfBirth: "z", n: 1 }] } }]
    },
    relationships: { a: { data: { id: "1" } } }
  };
  const out = strip(row);
  assert.deepEqual(out, {
    id: "1",
    attributes: { firstName: "A", references: [{ title: "t", deep: { keep: [{ n: 1 }] } }] },
    relationships: { a: { data: { id: "1" } } }
  });
  assert.ok(
    row.attributes.civility === 1 && row.attributes.references[0].thumbnail === "y",
    "the input is not changed"
  );
  assert.deepEqual(strip(null), null);
  assert.deepEqual(strip([1, "a", null]), [1, "a", null]);
  assert.equal(strip({ t: "a\u0000b" }).t, "ab", "a null character (not allowed in the database) is dropped");
});

test("the caller: page size up to 500, the same error rules as the app's CRM caller, codes only in a log line", async () => {
  const lines: string[] = [];
  const sent: [string, { maxResults?: number }][] = [];
  const answer = v => async (a, i) => {
    sent.push([a, i]);
    if (v instanceof Error) throw v;
    return v;
  };
  const mk = execute => createCopyCaller({ execute, log: l => lines.push(l) });
  const c1 = mk(answer({ meta: { totals: { rows: 3 } }, data: [{ id: "1" }], included: [{ id: "i" }] }));
  const got = await c1.call("searchCandidates", { page: 3, maxResults: 500 });
  assert.deepEqual([got.data.length, got.included.length, got.meta.totals.rows], [1, 1, 3]);
  assert.deepEqual(sent[0], ["searchCandidates", { page: 3, maxResults: 500 }]);
  await c1.call("searchCandidates", { page: 1, maxResults: 9000 });
  assert.equal(sent[1][1].maxResults, 500, "never more than 500");
  await c1.call("getCandidateInformation", { id: "5" });
  assert.deepEqual(sent[2][1], { id: "5" }, "a get is sent as it is");
  const code = async execute => {
    try {
      await mk(execute).call("searchCompanies", { page: 1 });
    } catch (e) {
      return e.code;
    }
    return "no error";
  };
  assert.equal(await code(answer(Object.assign(new Error("body with a Name"), { code: "not-found" }))), "not-found");
  assert.equal(await code(answer(Object.assign(new Error("body with a Name"), { code: "refused" }))), "unavailable");
  assert.equal(await code(answer(new Error("body with a Name"))), "unavailable");
  assert.equal(await code(answer({ errors: [{ status: "404" }], data: [] })), "not-found");
  assert.equal(await code(answer({ errors: [{ status: "503" }] })), "unavailable");
  assert.equal(await code(answer({ errors: [{ status: "422" }] })), "refused");
  assert.equal(await code(answer({ errors: [{ status: "418" }] })), "internal");
  assert.equal(await code(answer({ meta: {} })), "internal");
  assert.equal(await code(answer("text")), "internal");
  assert.equal(await code(null), "unavailable", "no execute wired");
  assert.ok(lines.length >= 8 && lines.every(l => /^\[crm-copy\] [A-Za-z]+: [a-z-]+$/.test(l)), JSON.stringify(lines));
});

const LIST_PERSON = {
  id: "12",
  type: "candidate",
  attributes: {
    creationDate: "2026-03-01T10:00:00+0100",
    updateDate: "2026-03-02T10:00:00+0100",
    civility: 1,
    firstName: "Élodie",
    lastName: "Zy-Nowhere",
    state: 5,
    typeOf: 0,
    thumbnail: "t",
    dateOfBirth: "1888-01-01",
    availability: 2,
    skills: "alpha, beta",
    diplomas: ["D"],
    activityAreas: ["A"],
    languages: [{ language: "x", level: "courant" }],
    expertiseAreas: ["E"],
    experience: 3,
    tools: [{ tool: "kelvorix", level: 2 }],
    title: "Invented Engineer",
    email1: "a@fake-crm.invalid",
    email2: "",
    email3: "b@fake-crm.invalid",
    phone1: "+990000",
    town: "Invent City",
    country: "X",
    source: { typeOf: 1, detail: "s" },
    mobilityAreas: [],
    evaluations: [],
    socialNetworks: [{ network: "LinkedIn", url: "https://invented.invalid/in/1" }]
  },
  relationships: { mainManager: { data: { id: "9", type: "resource" } }, agency: { data: { id: "1", type: "agency" } } }
};

test("the person mapper: the key, the do-not-contact mark, the search name, the lists, no forbidden field", () => {
  const p = mapPersonList(strip(LIST_PERSON), "candidate");
  assert.equal(p.id, "candidate:12");
  assert.equal(p.kind, "candidate");
  assert.equal(p.crm_id, "12");
  assert.equal(p.do_not_contact, true);
  assert.equal(p.name_search, "elodie zy-nowhere");
  assert.deepEqual(p.emails, ["a@fake-crm.invalid", "b@fake-crm.invalid"]);
  assert.deepEqual(p.phones, ["+990000"]);
  assert.equal(p.linkedin_url, "https://invented.invalid/in/1");
  assert.equal(p.state, 5);
  assert.equal(p.experience, 3);
  assert.equal(p.main_manager_id, "9");
  assert.equal(p.agency_id, "1");
  assert.equal(p.crm_updated_at, "2026-03-02T09:00:00.000Z");
  assert.ok(!JSON.stringify(p).includes("1888-") && !/civility|dateOfBirth|thumbnail/.test(JSON.stringify(p)));
  assert.equal(
    mapPersonList(strip({ ...LIST_PERSON, attributes: { ...LIST_PERSON.attributes, state: 3 } }), "candidate")
      .do_not_contact,
    false
  );
  assert.equal(
    mapPersonList(strip({ ...LIST_PERSON, attributes: { ...LIST_PERSON.attributes, state: 5 } }), "resource")
      .do_not_contact,
    false,
    "only a candidate can be marked"
  );
  assert.equal(nameSearchOf("Zoë", "ÉMILE  Çelik"), "zoe emile celik");
  assert.throws(() => mapPersonList({ attributes: {} }, "candidate"), /./, "a record with no id is refused");
});

test("the person mapper: the full record fills the detail columns and keeps the three answers", () => {
  const info = strip({
    id: "12",
    type: "candidate",
    attributes: {
      updateDate: "2026-03-02T10:00:00+0100",
      informationComments: "c",
      email1: "a@fake-crm.invalid",
      email2: "z@fake-crm.invalid",
      phone1: "+990000",
      phone2: "+991111",
      dateOfBirth: "1888-01-01",
      civility: 1
    },
    relationships: { hrManager: { data: { id: "2", type: "resource" } } }
  });
  const tech = strip({
    id: "12",
    type: "candidate",
    attributes: {
      summary: "S",
      description: "D",
      training: "T",
      skills: "alpha, beta, gamma",
      tools: [],
      diplomas: ["D"]
    }
  });
  const d = mapPersonDetail(info, tech, "candidate");
  assert.deepEqual([d.hr_manager_id, d.comments, d.summary, d.description, d.training], ["2", "c", "S", "D", "T"]);
  assert.deepEqual(d.emails, ["a@fake-crm.invalid", "z@fake-crm.invalid"]);
  assert.deepEqual(d.phones, ["+990000", "+991111"]);
  assert.equal(d.skills, "alpha, beta, gamma");
  assert.deepEqual(
    [d.raw_information, d.raw_technical].map(x => x.id),
    ["12", "12"]
  );
});

test("the other mappers: key, links, dates, state; a record with no id is refused", () => {
  const co = mapCompanyList({
    id: "3",
    type: "company",
    attributes: {
      name: "Invented Co",
      state: 1,
      website: "https://www.invented.invalid/x",
      town: "T",
      country: "C",
      phone1: "+99",
      expertiseArea: "S",
      updateDate: "2026-01-01T00:00:00+0100",
      creationDate: "2025-01-01T00:00:00+0100"
    },
    relationships: {
      mainManager: { data: { id: "5", type: "resource" } },
      agency: { data: { id: "1", type: "agency" } }
    }
  });
  assert.deepEqual(
    [co.crm_id, co.name, co.state, co.website, co.main_manager_id, co.agency_id, co.name_search],
    ["3", "Invented Co", 1, "https://www.invented.invalid/x", "5", "1", "invented co"]
  );
  const ct = mapContactList({
    id: "4",
    type: "contact",
    attributes: {
      firstName: "A",
      lastName: "B",
      function: "Buyer",
      department: "D",
      email1: "a@x.invalid",
      phone1: "+1",
      state: 1
    },
    relationships: { company: { data: { id: "3", type: "company" } } }
  });
  assert.deepEqual(
    [ct.crm_id, ct.company_id, ct.role, ct.email, ct.department],
    ["4", "3", "Buyer", "a@x.invalid", "D"]
  );
  const op = mapOpportunityList({
    id: "5",
    type: "opportunity",
    attributes: {
      title: "N",
      reference: "R",
      state: 5,
      typeOf: 1,
      place: "P",
      startDate: "2027-01-10",
      endDate: "2027-06-30T00:00:00+0100",
      answerDate: "bad",
      duration: 6,
      tools: [{ tool: "k" }],
      activityAreas: ["a"],
      numberOfActivePositionings: 2
    },
    relationships: { company: { data: { id: "3", type: "company" } }, contact: { data: { id: "4", type: "contact" } } }
  });
  assert.deepEqual(
    [
      op.crm_id,
      op.company_id,
      op.contact_id,
      op.start_date,
      op.end_date,
      op.answer_date,
      op.duration,
      op.active_positionings
    ],
    ["5", "3", "4", "2027-01-10", "2027-06-30", null, "6", 2]
  );
  const po = mapPositioningList({
    id: "6",
    type: "positioning",
    attributes: { state: 2, startDate: "2026-11-01", endDate: "2026-12-31" },
    relationships: {
      dependsOn: { data: { id: "12", type: "candidate" } },
      opportunity: { data: { id: "5", type: "opportunity" } }
    }
  });
  assert.deepEqual([po.crm_id, po.person_id, po.opportunity_id, po.state], ["6", "candidate:12", "5", 2]);
  const ac = mapActionList({
    id: "7",
    type: "action",
    attributes: { typeOf: 13, text: "t", startDate: "2026-12-01T10:00:00+0100" },
    relationships: { dependsOn: { data: { id: "3", type: "company" } } }
  });
  assert.deepEqual([ac.crm_id, ac.about_kind, ac.about_id, ac.company_id, ac.type_of], ["7", "company", "3", "3", 13]);
  assert.equal(
    mapActionList({
      id: "8",
      type: "action",
      attributes: {},
      relationships: { dependsOn: { data: { id: "9", type: "weird" } } }
    }).about_kind,
    "other"
  );
  for (const [fn, name] of [
    [mapCompanyList, "company"],
    [mapContactList, "contact"],
    [mapOpportunityList, "opportunity"],
    [mapPositioningList, "positioning"],
    [mapActionList, "action"]
  ]) {
    assert.throws(() => fn({ id: "", attributes: {} }), /./, `${name}: a record with no id is refused`);
  }
});
