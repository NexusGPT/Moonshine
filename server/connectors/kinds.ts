/* The ten kinds of connector, in the order the settings file lists them.
   A connector of a kind lives in connectors/<kind>/<name>/index.ts (the fixture of each kind in
   server/connectors/fixtures/<kind>/index.mjs). Its contract is server/connectors/contracts/<kind>.ts;
   its guide is docs/connectors/<kind>.md. */

export const KINDS = Object.freeze([
  "crm",
  "people-search",
  "messaging",
  "file-reading",
  "typing-suggestions",
  "company-logos",
  "sign-in",
  "scheduled-jobs",
  "ai-steps",
  "email"
]);

/* The kinds a settings file may leave out, with the connector chosen then: a file written before the kind existed
   keeps working, and sends no e-mail. */
export const OPTIONAL_KINDS: { [kind: string]: string } = Object.freeze({ email: "off" });

/* The kinds whose service an administrator picks on Connections. Sign-in and scheduled jobs are bound once at the server's
   start, and a wrong sign-in would lock everybody out: the settings file alone names them. */
export const PICKABLE = Object.freeze(KINDS.filter(k => k !== "sign-in" && k !== "scheduled-jobs"));

/* The words a screen shows for a kind (the connector's own label comes from the connector). */
export const KIND_WORDS: { [kind: string]: string } = Object.freeze({
  crm: "CRM",
  "people-search": "People search",
  messaging: "Messaging",
  "file-reading": "File reading",
  "typing-suggestions": "Typing suggestions",
  "company-logos": "Company logos",
  "sign-in": "Sign-in",
  "scheduled-jobs": "Scheduled jobs",
  "ai-steps": "AI runner",
  email: "E-mail"
});

/* A connector name: a folder name, lower case. "fixture" names server/connectors/fixtures/<kind>/. */
export const NAME = /^[a-z0-9][a-z0-9_-]{0,39}$/;
export const FIXTURE = "fixture";
