/* The CRM write route of the "Add to CRM" side panel (screen file public/app/ui/crm-write.js).

   GET  /api/v3/crm/write  -> { mode, enabled, reason }
   POST /api/v3/crm/write  body { kind: "candidate" | "note" | "state", person: { id, ... }, fields: { <key>: <value> }, leftOut: [<key>] }
        -> { written: true, crmId }            the write is done (not answered today)
        -> { available: false, reason }          writing is switched off (today, on every server)
        -> 409 { exists: true, crmId }         CRM already holds this person (not answered today)
        -> 422 with CRM's reason               CRM refused the write (not answered today)

   Today Moonshine only reads CRM: writing is switched off on every server, in sample mode and in real mode. GET says so; POST checks
   the body (400 `invalid`, naming the field) and answers { available: false, reason }. This file makes no call to CRM.
   A field left out is never in `fields`: a key both in `fields` and in `leftOut` is a 400.
   Who may call: a signed-in person or the app's own token, else 401 (as state.mjs and crm.mjs). */

import { resolveCaller } from "../../identity/caller.mjs";
import { crmMode } from "../../../../src/contracts/crm-connector.mjs";

const PATH = "/api/v3/crm/write";
export const WRITE_OFF = "Writing to the CRM is switched off on this server";
const KINDS = ["candidate", "note", "state"];
const KEY = /^[a-z][a-z0-9_]{0,39}$/i;
const LOG = "[app:v3-crm-write]";

async function caller(ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to write to the CRM");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** The body checked, or ctx.fail("invalid", ..., field). */
function checkBody(ctx, b) {
  if (!isObj(b)) ctx.fail("invalid", "the body is an object", null);
  if (!KINDS.includes(b.kind)) ctx.fail("invalid", `kind is ${KINDS.map((k) => `"${k}"`).join(" or ")}`, "kind");
  if (!isObj(b.person) || (typeof b.person.id !== "string" && typeof b.person.id !== "number") || String(b.person.id).trim() === "") ctx.fail("invalid", "person is an object with an id", "person");
  if (!isObj(b.fields) || Object.keys(b.fields).length === 0) ctx.fail("invalid", "fields is an object with at least one field", "fields");
  if (!Object.keys(b.fields).every((k) => KEY.test(k))) ctx.fail("invalid", "a field key is 1 to 40 letters, digits or underscores", "fields");
  const left = b.leftOut === undefined || b.leftOut === null ? [] : b.leftOut;
  if (!Array.isArray(left) || !left.every((k) => typeof k === "string" && KEY.test(k))) ctx.fail("invalid", "leftOut is a list of field keys", "leftOut");
  const both = left.filter((k) => Object.prototype.hasOwnProperty.call(b.fields, k));
  if (both.length) ctx.fail("invalid", `a field left out is not sent: ${both.join(", ")}`, "leftOut");
  return { kind: b.kind, personId: String(b.person.id), n: Object.keys(b.fields).length, left: left.length };
}

export const routes = [
  {
    method: "GET",
    path: PATH,
    handler: async (ctx) => {
      await caller(ctx);
      return { mode: crmMode(), enabled: false, reason: WRITE_OFF };
    },
  },
  {
    method: "POST",
    path: PATH,
    handler: async (ctx) => {
      await caller(ctx);
      const req = checkBody(ctx, await ctx.readJson());
      console.info(`${LOG} req=${ctx.requestId} ${req.kind}: ${req.n} fields, ${req.left} left out, not written (switched off)`);
      return { available: false, reason: WRITE_OFF };
    },
  },
];
