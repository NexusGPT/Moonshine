/* The people of the older search job (../sources.ts): the invented ones come only with the sample agency, the agency's own CRM
   always answers. The database is held in memory and the CRM's tool is a stand-in. Invented data only.
   Run: node --test server/app/jobs/search-score/tests/sources.test.ts */

import assert from "node:assert/strict";
import { test } from "node:test";
import { wireCrmExecute } from "../../../../../src/contracts/crm-connector.ts";
import type { Database } from "../../../db/database.ts";
import { MARK } from "../../../usecases/setup/start.ts";
import { crmSample, linkedinSample, samplePeople } from "../sources.ts";

/** A database that holds one past candidate of the sample CRM; marked: the sample agency was written on it. */
function database(marked: boolean): Database {
  const query: Database["query"] = async (sql, params = []) => {
    const rows = /to_regclass/.test(sql)
      ? '[{"t":"app_state"}]'
      : /from app_state/.test(sql)
        ? marked && params[0] === MARK
          ? '[{"value":{}}]'
          : "[]"
        : /past/.test(JSON.stringify([sql, params]))
          ? '[{"id":"crm-invented-1","name":"Oriane Delvaux","unit":null,"lastInterview":"2026-10-01","sample":true}]'
          : "[]";
    return { rows: JSON.parse(rows), rowCount: 1 };
  };
  return { configured: true, query, transaction: fn => fn({ query }), close: async () => {} };
}
const asked = (marked: boolean) => ({ db: database(marked), unit: null, now: () => new Date("2026-12-03T10:00:00Z") });

test("without the sample agency the search job finds nobody", async () => {
  assert.deepEqual(await samplePeople(asked(false)), []);
});

test("with the sample agency it finds the people of both sample sources, as before", async () => {
  const given = asked(true),
    people = await samplePeople(given);
  assert.deepEqual(people, [...(await linkedinSample()), ...(await crmSample(given))]);
  assert.deepEqual([...new Set(people.map(p => p.sourceDetail))], ["LinkedIn sample", "CRM past candidate"]);
});

test("a real CRM keeps its own people without the sample agency, and no invented one comes with them", async t => {
  const mode = process.env.CRM_MODE;
  t.after(() => {
    wireCrmExecute(null);
    if (mode === undefined) delete process.env.CRM_MODE;
    else process.env.CRM_MODE = mode;
  });
  process.env.CRM_MODE = "real";
  wireCrmExecute(async () => ({
    data: [{ id: "77", type: "candidate", attributes: { firstName: "Maren", lastName: "Oostvliet" } }],
    included: [],
    meta: {}
  }));
  const people = await samplePeople(asked(false));
  assert.deepEqual(
    people.map(p => [p.person.firstName, p.person.lastName, p.sourceDetail]),
    [["Maren", "Oostvliet", "CRM past candidate"]]
  );
});
