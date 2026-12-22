/* The contact-rules reader: the team's x.team document first, else the settings' first values.
   The database is an in-memory stand-in that answers the reader's one statement; every value is invented. */

/** @import { Queryable, Rows } from "../app/db/database.mjs" */
import { test } from "node:test";
import assert from "node:assert/strict";
import { contactRules } from "../app/rules/contact-rules.mjs";
import { loadSettings } from "./load.mjs";

const settings = loadSettings("server/connectors/fixtures/settings.yaml");
/** @param {unknown} [value] @returns {Queryable} */
const dbWith = value => {
  /**
   * @template R
   * @overload
   * @param {string} text
   * @param {unknown[]} [params]
   * @returns {Promise<Rows<R>>}
   */
  /** @param {string} text @param {unknown[]} [params] @returns {Promise<{ rows: object[], rowCount: number }>} */
  const query = async (text, params) => {
    assert.match(text, /from app_state where key = \$1/);
    assert.deepEqual(params, ["x.team"]);
    return { rows: value === undefined ? [] : [{ value }], rowCount: value === undefined ? 0 : 1 };
  };
  return { query };
};

test("contactRules is a function of one argument", () => {
  assert.equal(typeof contactRules, "function");
  assert.equal(contactRules.length, 1);
});

test("no x.team document: the settings' first values, from settings", async () => {
  assert.deepEqual(await contactRules({ db: dbWith(undefined), settings }), {
    daysBetweenContacts: 30,
    maxOpenNeedsPerPerson: 2,
    contactOwnClientsPeople: false,
    from: "settings"
  });
});

test("no table app_state yet: the settings' values", async () => {
  /** @type {Queryable} */
  const db = {
    query: async () => {
      throw Object.assign(new Error("no table"), { pgCode: "42P01" });
    }
  };
  assert.equal((await contactRules({ db, settings })).from, "settings");
});

test("an x.team document with rules: its wait wins, from team", async () => {
  const r = await contactRules({ db: dbWith({ v: 1, d: { rules: { wait: 7, who: 1, free: 2 } } }), settings });
  assert.deepEqual(r, {
    daysBetweenContacts: 7,
    maxOpenNeedsPerPerson: 2,
    contactOwnClientsPeople: false,
    from: "team"
  });
});

test("an x.team document with no rules: the settings' values", async () => {
  assert.equal((await contactRules({ db: dbWith({ v: 1, d: { members: [] } }), settings })).from, "settings");
});
