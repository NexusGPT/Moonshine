/*

     node server/app/crm-copy/tests/seed-team-dev.mjs <postgres address>

   Adds 3 directors, 7 senior members and 20 members (crm_person, kind 'resource', type_of from TEAM_TYPES of adapters/crm/v3/team.mjs),
   ids resource:990001 to resource:990030, each with a manager, invented names and emails at example.com. It changes no other row.
   A second run gives the same rows: a row already as seeded is left as it is (its synced_at included).
   The table must exist (the copy is made by the server's start in real mode); else it stops with exit 2 and changes nothing.
   What it prints: counts only. Exit 0 when it ran, 1 when the database failed, 2 on a wrong command line. */

import pg from "pg";
import { pathToFileURL } from "node:url";
import { TEAM_TYPES } from "../../../../src/contracts/crm-connector.mjs";

const LOG = "[seed-team-dev]";
const FIRST = [
  "Aurelie",
  "Bertrand",
  "Clemence",
  "Dorian",
  "Elouan",
  "Faustine",
  "Gaspard",
  "Heloise",
  "Ignace",
  "Josephine",
  "Killian",
  "Leontine",
  "Maxence",
  "Noemie",
  "Octave",
  "Perrine",
  "Quentin",
  "Romane",
  "Sixtine",
  "Timothee",
  "Ursule",
  "Valentin",
  "Wendeline",
  "Xavier",
  "Yolaine",
  "Zephyr",
  "Albane",
  "Barnabe",
  "Capucine",
  "Desire"
];
const LAST = [
  "Arbelot",
  "Brissaud",
  "Courtois-Vey",
  "Dumarchais",
  "Estival",
  "Fontanel",
  "Gorvel",
  "Hauterive",
  "Isambert",
  "Jolivald",
  "Kerbrat",
  "Lacombe-Rieu",
  "Montbazet",
  "Norvallier",
  "Orsanne",
  "Peyrolle",
  "Quintavet",
  "Rocheblave",
  "Saint-Ambre",
  "Treguier",
  "Urvoy",
  "Vauclair",
  "Wattrelot",
  "Xainte",
  "Yversac",
  "Zeltner",
  "Aubrecourt",
  "Belvezet",
  "Castagnol",
  "Deauvillard"
];

/** The 30 invented people: [n, role, manager n or null]. Directors 1-3; senior members 4-10 under the directors; members 11-30 under the seniors. */
export function seedPeople() {
  /** @type {[number, string, number | null][]} */
  const out = [];
  for (let n = 1; n <= 3; n++) out.push([n, "director", null]);
  for (let n = 4; n <= 10; n++) out.push([n, "senior_member", 1 + ((n - 4) % 3)]);
  for (let n = 11; n <= 30; n++) out.push([n, "member", 4 + ((n - 11) % 7)]);
  const typeOf = new Map(TEAM_TYPES.map(({ type, role }) => [role, type]));
  return out.map(([n, role, m]) => {
    const crmId = String(990000 + n),
      first = FIRST[n - 1],
      last = LAST[n - 1];
    return {
      id: `resource:${crmId}`,
      crmId,
      first,
      last,
      typeOf: typeOf.get(role),
      manager: m === null ? null : String(990000 + m),
      emails: [`${first.toLowerCase()}.${last.toLowerCase().replace(/[^a-z]/g, "")}@example.com`],
      nameSearch: `${first} ${last}`.toLowerCase()
    };
  });
}

/* ONE statement a person: insert, or update only when a seeded column differs (so a second run changes nothing). */
const UPSERT = `insert into crm_person (id, kind, crm_id, first_name, last_name, type_of, main_manager_id, emails, name_search)
  values ($1, 'resource', $2, $3, $4, $5, $6, $7::jsonb, $8)
  on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name, type_of = excluded.type_of,
    main_manager_id = excluded.main_manager_id, emails = excluded.emails, name_search = excluded.name_search, removed_at = null, synced_at = now()
  where (crm_person.first_name, crm_person.last_name, crm_person.type_of, crm_person.main_manager_id, crm_person.emails, crm_person.name_search, crm_person.removed_at)
    is distinct from (excluded.first_name, excluded.last_name, excluded.type_of, excluded.main_manager_id, excluded.emails, excluded.name_search, null::timestamptz)
  returning (xmax = 0) as inserted`;

/** Seeds through `db` (query(text, params) -> { rows }): { added, changed, same }. */
export async function seedTeam(db) {
  const counts = { added: 0, changed: 0, same: 0 };
  for (const p of seedPeople()) {
    const { rows } = await db.query(UPSERT, [
      p.id,
      p.crmId,
      p.first,
      p.last,
      p.typeOf,
      p.manager,
      JSON.stringify(p.emails),
      p.nameSearch
    ]);
    if (!rows.length) counts.same++;
    else if (rows[0].inserted) counts.added++;
    else counts.changed++;
  }
  return counts;
}

async function main(argv) {
  if (argv.length !== 1 || !/^postgres(ql)?:\/\//.test(argv[0])) {
    console.error(`${LOG} usage: node server/app/crm-copy/tests/seed-team-dev.mjs <postgres address>`);
    return 2;
  }
  const client = new pg.Client({ connectionString: argv[0], application_name: "seed-team-dev" });
  try {
    await client.connect();
    const {
      rows: [t]
    } = await client.query("select to_regclass('crm_person') is not null as there");
    if (!t.there) {
      console.error(`${LOG} the table crm_person does not exist: start the server in real mode first`);
      return 2;
    }
    const counts = await seedTeam({ query: (text, params) => client.query(text, params) });
    console.log(`${LOG} people=30 added=${counts.added} changed=${counts.changed} same=${counts.same}`);
    return 0;
  } catch (e) {
    console.error(
      `${LOG} failed code=${/^[0-9A-Z]{5}$/.test(String(e?.code)) ? e.code : "error"}`
    ); /* the code only: a message can carry a value */
    return 1;
  } finally {
    await client
      .end()
      .catch(e =>
        console.error(`${LOG} close failed code=${/^[0-9A-Z]{5}$/.test(String(e?.code)) ? e.code : "error"}`)
      );
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await main(process.argv.slice(2));
