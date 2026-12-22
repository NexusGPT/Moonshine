/* The plain-word schema of moonshine.settings.yaml. One rule per setting; the check names the setting
   that breaks one (server/settings/check.mjs). No secret goes in the file: any value shaped like a key
   is refused (looksLikeKey below), and a secret comes from the environment or the Connections screen. */

import { z } from "zod";
import { KINDS, NAME, OPTIONAL_KINDS } from "../connectors/kinds.mjs";

export const AI_STEPS = Object.freeze([
  "read-need",
  "write-keywords",
  "check-keywords",
  "judge-profile",
  "write-message",
  "read-search",
  "write-reasons",
  "read-reply",
  "fit-application"
]);
/* Steps of earlier versions: a settings file that still names one starts, and the setting is not read. */
const RETIRED_STEPS = ["judge-criterion", "write-rule", "check-rule"];
export const RUNNERS = Object.freeze(["canned", "nexus", "direct", "fixture"]);
export const SECRET_SENTENCE = "a secret does not go in the settings file: use the environment or Connections";

/* A value shaped like a key: a known key prefix, a connection string with a password, a long run of
   letters and digits with no space (24 or more, mixed), or a private key block. */
const KEY_SHAPES = [
  /^(sk|pk|rk|nxs|nak|xox[abprs]|gh[pousr]|github_pat|glpat|ya29)[-_.][A-Za-z0-9._-]{8,}/,
  /^AKIA[0-9A-Z]{16}$/,
  /^AIza[0-9A-Za-z_-]{35}$/,
  /^[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /^(?=[A-Za-z0-9+/_=-]{24,}$)(?=.*[0-9])(?=.*[A-Za-z])[A-Za-z0-9+/_=-]+$/
];
export const looksLikeKey = (/** @type {string} */ v) =>
  typeof v === "string" && KEY_SHAPES.some(re => re.test(v.trim()));

/* A setting named like a secret (key, token, secret, password, in any case, alone or inside a longer name). */
export const SECRET_NAME = /key|token|secret|passw(or)?d|pwd/i;
/* The settings of one connector (connector_settings.<kind>.<name>): plain words, numbers or yes/no by name, for example its
   address; handed to the connector's create() as `own` (server/connectors/registry.mjs). No secret goes there: a name like a
   key, a token, a secret or a password is refused, and every value is checked as the rest of the file is. */
const connectorOwn = z
  .record(
    z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, "a setting name is a to z, 0 to 9 and underscore"),
    z.union([z.string().max(500), z.number(), z.boolean()])
  )
  .superRefine((o, ctx) => {
    for (const k of Object.keys(o))
      if (SECRET_NAME.test(k)) ctx.addIssue({ code: "custom", path: [k], message: SECRET_SENTENCE });
  });

const words = (/** @type {number} */ max) =>
  z.string().trim().min(1, "must not be empty").max(max, `at most ${max} characters`);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "a colour is # and six hex digits, for example #5b4bdb");

/* The hours sequences send in, on the clock of one time zone. A file of before, with no such part, keeps these values. */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'a time is "HH:MM" on 24 hours, for example "09:00"');
/** Whether `v` is a time zone's name as the IANA list writes it: an offset ("+02:00") or a name in other capitals is not.
    @param {string} v */
function isZone(v) {
  try {
    const known = new Intl.DateTimeFormat("en-GB", { timeZone: v }).resolvedOptions().timeZone;
    return /^[A-Z]/.test(v) && (known === v || known.toLowerCase() !== v.toLowerCase());
  } catch {
    return false;
  }
}
const sendingHours = z
  .object({
    start: clock.default("09:00"),
    end: clock.default("17:00"),
    time_zone: z
      .string()
      .refine(
        isZone,
        'not a time zone: use a name of the IANA list, for example "Europe/Brussels" or "America/New_York"'
      )
      .default("Europe/Brussels")
  })
  .strict()
  .superRefine((h, ctx) => {
    if (h.start >= h.end)
      ctx.addIssue({ code: "custom", path: ["start"], message: `${h.start} is not before the end, ${h.end}` });
  });

/** @typedef {z.infer<typeof settingsSchema>} Settings */
export const settingsSchema = z
  .object({
    product: z
      .object({
        name: words(40),
        logo: z
          .string()
          .regex(
            /^(public|brand)\/(?!.*\.\.)[A-Za-z0-9._/-]+\.(svg|png|webp)$/,
            "a picture file under brand/ or public/ (.svg, .png or .webp)"
          )
          .optional(),
        colour,
        accent: colour.optional(),
        chart: colour.optional()
      })
      .strict(),
    roles: z.object({ recruiter: words(30), lead: words(30) }).strict(),
    stages: z.array(words(30)).length(6, "six stage names, in order"),
    contact_rules: z
      .object({
        days_between_contacts: z.number().int().min(0).max(365),
        max_open_needs_per_person: z.number().int().min(1).max(20),
        contact_own_clients_people: z.boolean()
      })
      .strict(),
    connectors: z
      .object(
        Object.fromEntries(
          KINDS.map(k => {
            const name = z.string().regex(NAME, "a connector name is a folder name: a to z, 0 to 9, dash, underscore");
            return [k, Object.hasOwn(OPTIONAL_KINDS, k) ? name.default(OPTIONAL_KINDS[k]) : name];
          })
        )
      )
      .strict(),
    connector_settings: z
      .partialRecord(
        z.enum(KINDS),
        z.record(
          z.string().regex(NAME, "a connector name is a folder name: a to z, 0 to 9, dash, underscore"),
          connectorOwn
        )
      )
      .optional(),
    ai_steps: z
      .object(
        Object.fromEntries(
          [...AI_STEPS, ...RETIRED_STEPS].map(s => [
            s,
            z
              .object({
                runner: z.enum(RUNNERS),
                model: words(80).optional()
              })
              .strict()
          ])
        )
      )
      .partial()
      .strict(),
    timer: z.object({ every_minutes: z.number().int().min(1).max(1440) }).strict(),
    sending_hours: sendingHours.prefault({}),
    /* defaultPlace: where a people search looks when neither it nor its need names a place; empty or unset: everywhere */
    search: z
      .object({ defaultPlace: z.string().trim().max(100, "at most 100 characters").optional() })
      .strict()
      .optional()
  })
  .strict();
