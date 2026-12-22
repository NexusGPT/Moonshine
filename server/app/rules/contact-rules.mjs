/* The contact-rules reader (docs/CONTRACT.md rule "signatures"). Its signature is frozen:

     contactRules({ db, settings }) -> Promise<{ daysBetweenContacts, maxOpenNeedsPerPerson, contactOwnClientsPeople, from }>

   The rule: the settings file starts, the Team screen wins. The settings file gives the first values of a new installation
   (contact_rules of moonshine.settings.yaml); a value the Team screen saved wins, each rule on its own. The Team screen
   (public/app/ui/screen-team.js) keeps its rules in the document "x.team" of app_state, stored as { v, d } with d.rules:
     daysBetweenContacts      rules.wait, the card "Wait before a second contact" (whole days, 0 or more)
     contactOwnClientsPeople  the card "A person at a client is ruled out": a client list a person saved (rules.cliEdited)
                              that is empty lets people at the clients be contacted (true); a saved list with clients: false
     maxOpenNeedsPerPerson    the Team screen has no card for it: always the settings' value
   A rule the team never saved keeps the settings' value. from: "team" when the team's document holds rules, else "settings".
   One reader for the Team screen (through route.mjs, GET /api/v3/rules/contact) and the similar search. */

/** @import { Queryable } from "../db/database.mjs" */
/** The rules of the Team screen, as that document keeps them. @typedef {{ wait?: unknown, cliEdited?: unknown, clients?: unknown }} TeamRules */
import { faultOf } from "../db/database.mjs";
import { loadSettings } from "../../settings/load.mjs";

const NO_TABLE = "42P01";

/** The team's rules of the stored x.team document, or null. @param {Queryable | null} db @returns {Promise<TeamRules | null>} */
async function teamRules(db) {
  if (!db || typeof db.query !== "function") return null;
  let rows;
  try {
    ({ rows } = await db.query("select value from app_state where key = $1", ["x.team"]));
  } catch (e) {
    const f = faultOf(e);
    if (f.pgCode === NO_TABLE || f.code === NO_TABLE) return null; /* no table yet: no team document */
    throw e;
  }
  const v = rows && rows[0] ? rows[0].value : null;
  const d = v && typeof v === "object" && "d" in v ? v.d : v;
  return d && typeof d === "object" && "rules" in d && d.rules && typeof d.rules === "object" ? d.rules : null;
}

/** @param {{ db: Queryable | null, settings?: Pick<ReturnType<typeof loadSettings>, "contact_rules"> }} given */
export async function contactRules({ db, settings = loadSettings() }) {
  const first = settings.contact_rules;
  const base = {
    daysBetweenContacts: first.days_between_contacts,
    maxOpenNeedsPerPerson: first.max_open_needs_per_person,
    contactOwnClientsPeople: first.contact_own_clients_people
  };
  const rules = await teamRules(db);
  if (!rules) return { ...base, from: "settings" };
  const wait =
    typeof rules.wait === "number" && Number.isInteger(rules.wait) && rules.wait >= 0
      ? rules.wait
      : base.daysBetweenContacts;
  const own =
    rules.cliEdited === true && Array.isArray(rules.clients)
      ? rules.clients.length === 0
      : base.contactOwnClientsPeople;
  return { ...base, daysBetweenContacts: wait, contactOwnClientsPeople: own, from: "team" };
}
