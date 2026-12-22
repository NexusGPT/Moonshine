/* The CRM write route of "Add to the CRM" on the Person in a need page (public/app/ui/screen-profile.js).

   GET  /api/v3/crm/write  -> { mode, enabled, reason }
        enabled: the installation's CRM connector can write (it has the contract's optional writeCandidate,
        server/connectors/contracts/crm.mjs); reason: null when it can, else the words the page shows on its button.
   POST /api/v3/crm/write  body { kind: "candidate" | "note" | "state", person: { id, ... }, fields: { <key>: <value> }, leftOut: [<key>] }
        -> { written: true, crmId }            the candidate record is written through the connector
        -> 409 { exists: true, crmId }         the CRM already holds this person
        -> { available: false, reason }        the connector cannot write, or the kind is not one the CRM is written with (note, state)
        -> 422 with the CRM's reason           the CRM refused the write
        -> 503                                 the CRM did not answer

   The body is checked first (400 `invalid`, naming the field). A field left out is never in `fields`: a key both in `fields`
   and in `leftOut` is a 400. The written record is the person's name (fields.name, else person.name) and the text fields of
   `fields`; the record's id is the connector's crmId. The write is one person's click after the page shows the record it
   would create; it starts no message, no sequence and no send, so a person marked "Do not contact" is written as any other.
   Who may call: a signed-in person or the app's own token, else 401 (as state.mjs and crm.mjs). */

/** @import { Ctx } from "../../router.mjs" */
/** @import { CrmConnector } from "../../../connectors/contracts/crm.mjs" */
/** What the route uses of the CRM connector: its label and its optional writeCandidate. @typedef {Pick<CrmConnector, "label" | "writeCandidate">} WriteSource */
/** A CRM connector that can write a candidate. @typedef {Required<WriteSource>} WritingCrm */
import { z } from "zod";
import { faultOf } from "../../db/database.mjs";
import { resolveCaller } from "../../identity/caller.mjs";
import { bodyOf } from "../_body.mjs";
import { crmMode } from "../../../../src/contracts/crm-connector.mjs";
import { loadSettings } from "../../../settings/load.mjs";
import { currentConnectors } from "../../../connectors/registry.mjs";

const PATH = "/api/v3/crm/write";
export const WRITE_OFF = "Writing to the CRM is switched off on this server";
export const NO_WRITE = "The CRM connector of this installation only reads";
export const KIND_OFF = "Only a candidate record is written to the CRM";
const KINDS = ["candidate", "note", "state"];
const KEY = /^[a-z][a-z0-9_]{0,39}$/i;
const LOG = "[app:v3-crm-write]";

/** The CRM connector of the installation, as the server's start loaded it (server/connectors/registry.mjs). */
const fromSettings = async () => (await currentConnectors(loadSettings())).crm.connector;
/** @type {() => Promise<WriteSource | null | undefined>} */
let connectorOf = fromSettings;
/** Tests: the connector the route uses (a function answering it); null puts back the installation's. */
export function wireCrmWriter(/** @type {(() => Promise<WriteSource | null | undefined>) | null | undefined} */ fn) {
  connectorOf = typeof fn === "function" ? fn : fromSettings;
}

/** @param {WriteSource | null | undefined} c @returns {c is WritingCrm} */
const canWrite = c => !!c && typeof c.writeCandidate === "function";

/** { connector } when the CRM connector can write, else { reason }. */
async function writer(/** @type {Ctx} */ ctx) {
  /** @type {WriteSource | null | undefined} */
  let c;
  try {
    c = await connectorOf();
  } catch (e) {
    console.error(
      `${LOG} req=${ctx.requestId} the CRM connector did not load: ${String(faultOf(e).message ?? e).split("\n")[0]}`
    );
    return { reason: WRITE_OFF };
  }
  return canWrite(c) ? { connector: c } : { reason: c ? NO_WRITE : WRITE_OFF };
}

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to write to the CRM");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
/** @param {unknown} v */
const filledText = v => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

const PERSON = "person is an object with an id";
const FIELDS = "fields is an object with at least one field";
const LEFT = "leftOut is a list of field keys";
/** The fields a body both sends and leaves out. @param {unknown} b @returns {string[]} */
const overlap = b => {
  if (!isObj(b) || !Array.isArray(b.leftOut)) return [];
  const { fields, leftOut } = b;
  return isObj(fields) ? leftOut.filter(k => Object.hasOwn(fields, k)) : [];
};

/** The body of a write to the CRM: the kind of record, the person, the fields to write and the keys left out. */
export const crmWriteBodySchema = z
  .object(
    {
      kind: z.enum(KINDS, { error: `kind is ${KINDS.map(k => `"${k}"`).join(" or ")}` }),
      person: z.custom(
        p => isObj(p) && (typeof p.id === "string" || typeof p.id === "number") && String(p.id).trim() !== "",
        { error: PERSON }
      ),
      fields: z
        .record(z.string(), z.unknown(), { error: FIELDS })
        .refine(f => Object.keys(f).length > 0, { error: FIELDS, abort: true })
        .refine(f => Object.keys(f).every(k => KEY.test(k)), {
          error: "a field key is 1 to 40 letters, digits or underscores"
        }),
      leftOut: z.array(z.string({ error: LEFT }).regex(KEY, { error: LEFT }), { error: LEFT }).nullish()
    },
    { error: "the body is an object" }
  )
  .refine(b => overlap(b).length === 0, {
    error: iss => `a field left out is not sent: ${overlap(iss.input).join(", ")}`,
    path: ["leftOut"]
  })
  .transform(b => {
    const left = b.leftOut ?? [];
    return {
      kind: b.kind,
      personId: String(b.person.id).trim(),
      name: filledText(b.fields.name) ?? filledText(b.person.name),
      fields: Object.fromEntries(
        Object.entries(b.fields).flatMap(([k, v]) => {
          const t = filledText(v);
          return t ? [[k, t.slice(0, 500)]] : [];
        })
      ),
      n: Object.keys(b.fields).length,
      left: left.length
    };
  });
/** @typedef {z.infer<typeof crmWriteBodySchema>} CrmWriteBody */

export const routes = [
  {
    method: "GET",
    path: PATH,
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const w = await writer(ctx);
      return { mode: crmMode(), enabled: Boolean(w.connector), reason: w.connector ? null : w.reason };
    }
  },
  {
    method: "POST",
    path: PATH,
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const req = await bodyOf(ctx, crmWriteBodySchema);
      if (req.kind !== "candidate") {
        console.info(
          `${LOG} req=${ctx.requestId} ${req.kind}: ${req.n} fields, not written (only a candidate record is written)`
        );
        return { available: false, reason: KIND_OFF };
      }
      if (!req.name) ctx.fail("invalid", "a candidate record has a name (fields.name or person.name)", "fields");
      const w = await writer(ctx);
      if (!w.connector) {
        console.info(
          `${LOG} req=${ctx.requestId} ${req.kind}: ${req.n} fields, ${req.left} left out, not written (the connector cannot write)`
        );
        return { available: false, reason: w.reason };
      }
      let out;
      try {
        out = await w.connector.writeCandidate({ personId: req.personId, name: req.name, fields: req.fields });
      } catch (e) {
        console.error(`${LOG} req=${ctx.requestId} candidate: the CRM answered ${faultOf(e).code ?? "error"}`);
        if (faultOf(e).code === "invalid" || faultOf(e).code === "refused")
          ctx.fail("refused", `the CRM did not take the record: ${faultOf(e).message}`);
        ctx.fail("unavailable", "the CRM did not answer: the record is not written");
      }
      if (!isObj(out) || typeof out.crmId !== "string" || out.crmId === "")
        ctx.fail("internal", "the CRM answered the write without a record id");
      console.info(
        `${LOG} req=${ctx.requestId} candidate: ${Object.keys(req.fields).length} fields, ${req.left} left out, ${out.created === false ? "already held" : "written"}`
      );
      if (out.created === false) {
        ctx.json(409, { exists: true, crmId: out.crmId });
        return null;
      }
      return { written: true, crmId: out.crmId };
    }
  }
];
