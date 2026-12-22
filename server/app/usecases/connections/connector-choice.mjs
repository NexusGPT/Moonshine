/* The service an administrator picks for a part of the app on Connections. The settings file names the default; a pick wins
   over it, is kept in one row of app_state (CHOICE_KEY, a server row the screens cannot read) and applies at once: the
   settings object and the connectors of this process, which every caller reads at each use, take the new name together.
   At a start applyChoices() puts the kept picks on the settings before the connectors load. Picking the file's own
   connector forgets the pick.

   Value of the row: { "<kind>": { name, by, at } }.
   Sign-in and scheduled jobs are not picked here: the server binds them once at its start, and a wrong sign-in would
   lock everybody out.
   shortcut: another server on the same database takes a pick at its next start; tell it when an installation runs two. */

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { KINDS, NAME, OPTIONAL_KINDS } from "../../../connectors/kinds.mjs";
import { useConnector, tryConnector } from "../../../connectors/registry.mjs";
import { ROOT } from "../../../settings/load.mjs";
import { keepDefault, PEOPLE } from "../../adapters/providers/store.mjs";
import { ConnectionRefusal } from "./connector-keys.mjs";

/** @typedef {{ query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, any>> }> }} Db */
/** @typedef {{ connectors: Record<string, string | undefined>, ai_steps?: Record<string, { runner: string, model?: string } | undefined> }} Settings */
/** @typedef {{ name: string, by: string, at: string }} Choice */

export const CHOICE_KEY = "@server/connector-choice";
export const PICKABLE = Object.freeze(KINDS.filter(k => k !== "sign-in" && k !== "scheduled-jobs"));

/** What the settings file itself names, kept the first time a pick changes the settings of this process.
    @type {WeakMap<Settings, { connectors: Record<string, string>, runners: Record<string, string> }>} */
const FILE = new WeakMap();
/** The connector of each kind the settings name, with the one an optional kind takes. @param {Settings} settings */
const namesOf = settings => {
  /** @type {Record<string, string>} */
  const names = { ...OPTIONAL_KINDS };
  for (const [kind, name] of Object.entries(settings.connectors)) if (name) names[kind] = name;
  return names;
};
/** @param {Settings} settings */
function fileOf(settings) {
  let f = FILE.get(settings);
  if (!f) {
    f = {
      connectors: namesOf(settings),
      runners: Object.fromEntries(Object.entries(settings.ai_steps ?? {}).map(([step, s]) => [step, s?.runner ?? ""]))
    };
    FILE.set(settings, f);
  }
  return f;
}

/** Names the connector of a kind on the settings of this process. The file may name a runner for each AI step: a pick is
    for all of them, and the file's own come back with the file's connector.
    @param {Settings} settings @param {string} kind @param {string} name */
function nameOn(settings, kind, name) {
  const file = fileOf(settings);
  settings.connectors[kind] = name;
  if (kind !== "ai-steps") return;
  for (const [step, s] of Object.entries(settings.ai_steps ?? {}))
    if (s) s.runner = name === file.connectors[kind] ? file.runners[step] : name;
}

/** The connectors of a kind this installation has, by folder. @param {string} kind */
const foldersOf = kind =>
  readdirSync(path.join(ROOT, "connectors", kind), { withFileTypes: true })
    .filter(
      d => d.isDirectory() && NAME.test(d.name) && existsSync(path.join(ROOT, "connectors", kind, d.name, "index.mjs"))
    )
    .map(d => d.name)
    .sort();

/** @param {Db} db @returns {Promise<Record<string, Choice>>} */
export async function readChoices(db) {
  /* the first start reads this before the database steps made the table */
  const there = await db.query("select to_regclass('app_state') as t");
  if (!there.rows[0]?.t) return {};
  const { rows } = await db.query("select value from app_state where key = $1", [CHOICE_KEY]);
  return rows[0]?.value ?? {};
}

/** At a start: the kept picks, put on the settings before the connectors load. A pick whose connector is gone or no longer
    loads is left out with one line, so it never stops the start. @param {Settings} settings @param {Db | null} db */
export async function applyChoices(settings, db) {
  if (!db) return;
  let choices;
  try {
    choices = await readChoices(db);
  } catch {
    return; /* a database that does not answer: the start says so itself, with the file's connectors */
  }
  for (const [kind, c] of Object.entries(choices)) {
    if (!PICKABLE.includes(kind)) continue;
    const { problem } = await tryConnector(kind, c.name, { settings, db });
    if (problem) console.log(`${problem}: picked on Connections, left out; the settings file's connector is used`);
    else nameOn(settings, kind, c.name);
  }
}

/** What an administrator can pick, by kind: the connector in use, the settings file's own, and every one of this installation.
    @param {Settings} settings */
export async function choicesOf(settings) {
  const file = fileOf(settings);
  const kinds = await Promise.all(
    PICKABLE.map(async kind => {
      const current = namesOf(settings)[kind];
      const names = [...new Set([current, file.connectors[kind], ...foldersOf(kind)])];
      const options = await Promise.all(
        names.map(async name => {
          const { label, problem } = await tryConnector(kind, name, { settings });
          return { name, label: label ?? name, loads: !problem };
        })
      );
      return [kind, { current, file: file.connectors[kind], options }];
    })
  );
  return Object.fromEntries(kinds);
}

/** Picks the connector of a kind: loaded first, so one that does not load changes nothing; then kept; then in use.
    @param {{ db: Db, settings: Settings, kind: string, name: string, by: string, now?: Date }} pick */
export async function choose({ db, settings, kind, name, by, now = new Date() }) {
  if (!PICKABLE.includes(kind))
    throw new ConnectionRefusal("invalid", "this part is set in the settings file only, not on this page", "kind");
  const file = fileOf(settings).connectors[kind];
  if (name !== file && !foldersOf(kind).includes(name))
    throw new ConnectionRefusal("not-found", `this installation has no ${kind} connector with that name`, "name");
  const { loaded, problem } = await tryConnector(kind, name, { settings, db });
  if (!loaded) throw new ConnectionRefusal("refused", problem ?? "the connector did not load", "name");
  if (name === file)
    await db.query(
      "update app_state set value = value - $2::text, updated_at = now(), updated_by = $3 where key = $1",
      [CHOICE_KEY, kind, by]
    );
  else
    await db.query(
      `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
       on conflict (key) do update set value = app_state.value || excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
      [CHOICE_KEY, JSON.stringify({ [kind]: { name, by, at: now.toISOString() } }), by]
    );
  /* these two are also chosen by the people search's own default (providers/store.mjs), which would win over the pick */
  if (kind === "people-search" && PEOPLE.includes(name)) await keepDefault(db, name, by);
  nameOn(settings, kind, name);
  await useConnector(loaded);
  return { kind, name, label: loaded.label };
}
