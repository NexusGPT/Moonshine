#!/usr/bin/env node
/* Check the settings file: node server/settings/check.mjs [file]
   With no file: MOONSHINE_SETTINGS, else moonshine.settings.yaml at the root.
   Prints "settings: ok" and exits 0, or prints one line per problem, each starting with the setting's name,
   and exits 1. */

import { readSettings } from "./load.mjs";

const r = readSettings(process.argv[2]);
if (r.problems.length) {
  for (const p of r.problems) console.log(p);
  process.exit(1);
}
console.log("settings: ok");
