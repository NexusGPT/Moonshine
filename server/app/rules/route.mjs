/* GET /api/v3/rules/contact: the rules of contact as the reader answers them (contact-rules.mjs): the Team screen's saved
   values, else the settings' first values. The Team screen reads it once to draw a rule the team never saved.
   It reads only; it holds no person, no document of a person and no key. The router loads route files from
   server/app/routes/** only: a one-line file there re-exports these routes (docs/lanes/team-rules.md, Needs outside my files). */

import { contactRules } from "./contact-rules.mjs";

export const routes = [
  {
    method: "GET",
    path: "/api/v3/rules/contact",
    /* the router's request has no `settings`: only a caller that hands in its own (a test) sets it */
    handler: async (/** @type {Parameters<typeof contactRules>[0]} */ ctx) =>
      contactRules({ db: ctx.db, settings: ctx.settings })
  }
];
