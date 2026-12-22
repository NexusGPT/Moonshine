/* The logos of the clients of the CRM copy that have none, after a copy run. The core calls no outside service: each logo is
   asked of the company-logos connector the settings name (moonshine.settings.yaml, connectors: company-logos), through its
   contract find({ company, site }) (server/connectors/contracts/company-logos.mjs). The default connector, "site", reads the
   icon of the company's own web site and costs nothing; "people-search-lookup" asks a paid tool, under its own switch.

   findClientLogos(db, { connector, name?, now?, limit? }) -> { clients, asked, kept, none, failed, stopped }
     clients  the clients of the copy, not removed, with no kept logo ("client-logo.<id>", client-logos.mjs) and no "none" mark
              younger than NONE_DAYS days, oldest client id first, at most `limit` (CLIENTS_PER_RUN).
     For each: ONE find({ company: name, site: the client's web site in CRM }). A picture is kept by saveClientLogo (its refusals
     stand: over 60,000 bytes, under 32 pixels, a wrong signature, a removed client); its via is "site" for the connector
     "site", else "page". No picture kept: a "none" mark with the day and a reason code, so the client is not asked again for
     NONE_DAYS.
     stops    the connector answers not-connected (its switch is off, or it has no key), refused or rate-limited: the run stops
              for this time and keeps what it has (that client gets no mark). Any other failure leaves that client unmarked
              (asked again next time) and counted `failed`.
   startLogoFind(db, { connector?, name? }) after a copy run: the connector of the settings unless one is given. It never throws
   and never fails the copy run; when the connector is not connected, one log line says so and nothing more is asked.

   The "none" mark: app_state key NONE_PREFIX + crm_id, value { r: "none", why, at: "YYYY-MM-DD" }. The key starts "@server/" (the
   state route's normal list leaves out every "@" key) and its part after "@server/" starts "client-logo." (the scoped list and the
   one-key read leave those out), so neither the state nor the boot answer ever carries one.
   Log: "[app:logo-find] <code> <counts>": codes and numbers only, never a client's name, id, web site or a picture. */

/** @import { Database, Queryable, Rows } from "../db/database.mjs" */
/** @import { CompanyLogosConnector } from "../../connectors/contracts/company-logos.mjs" */
/** What a lookup is given: the connector and its name, and the clock and the cap. @typedef {{ connector?: CompanyLogosConnector, name?: string | null, now?: () => Date, limit?: number }} FindOptions */
import { saveClientLogo, PREFIX as LOGO_PREFIX } from "./client-logos.mjs";
import { ensureState } from "../crm-copy/schema.mjs";
import { ConnectorError } from "../../connectors/errors.mjs";

export const CLIENTS_PER_RUN = 50;
export const NONE_DAYS = 90;
export const NONE_PREFIX = "@server/client-logo.none.";
/** The reason codes of a "none" mark. */
export const NONE_WHY = Object.freeze([
  "no-picture",
  "too-big",
  "signature",
  "no-width",
  "too-narrow",
  "type",
  "earlier-search",
  "short-name",
  "no-match"
]);
/** The connector's answers that stop a run for this time (nothing more is asked of it). */
export const STOPS = Object.freeze(["not-connected", "refused", "rate-limited"]);
const ID = /^[0-9]{1,18}$/;
const LOG = "[app:logo-find]";

/** A line of the log: a code and numbers. */
export function logoFindLog(/** @type {string} */ code, /** @type {{ [name: string]: number }} */ counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(`${LOG} ${/^[a-z-]{1,24}$/.test(code) ? code : "?"}${extra}`);
}

/** A "none" mark for one client (not removed): { ok: true } or { ok: false, reason: "bad-id" | "why" | "no-client" }. ONE statement. */
/** @returns {Promise<{ ok: true } | { ok: false, reason: string }>} */
export async function saveNoneMark(
  /** @type {Queryable} */ db,
  /** @type {unknown} */ clientId,
  /** @type {string} */ why,
  /** @type {string} */ at,
  { dry = false } = {}
) {
  if (typeof clientId !== "string" || !ID.test(clientId)) return { ok: false, reason: "bad-id" };
  if (!NONE_WHY.includes(why) || typeof at !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(at))
    return { ok: false, reason: "why" };
  if (dry) {
    /** @type {Rows<{ held: boolean }>} */
    const heldAnswer = await db.query(
      "select exists (select 1 from crm_company where crm_id = $1 and removed_at is null) as held",
      [clientId]
    );
    const [r] = heldAnswer.rows;
    return r.held ? { ok: true } : { ok: false, reason: "no-client" };
  }
  /** @type {Rows<{ written: number }>} */
  const writeAnswer = await db.query(
    `with held as (select 1 from crm_company where crm_id = $3 and removed_at is null),
    put as (insert into app_state (key, value, updated_by) select $1, $2::jsonb, 'logo-find' from held
      on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by returning 1)
    select (select count(*) from put)::int as written`,
    [NONE_PREFIX + clientId, JSON.stringify({ r: "none", why, at }), clientId]
  );
  const [r] = writeAnswer.rows;
  return r.written > 0 ? { ok: true } : { ok: false, reason: "no-client" };
}

/** The clients to ask now, oldest id first: [{ id, name, website }]. ONE statement. */
export async function clientsToAsk(/** @type {Database} */ db, /** @type {string} */ today, limit = CLIENTS_PER_RUN) {
  /** @type {Rows<{ id: string, name: string | null, website: string | null }>} */
  const answer = await db.query(
    `select c.crm_id as id, c.name, c.website from crm_company c
    where c.removed_at is null
      and not exists (select 1 from app_state s where s.key = '${LOGO_PREFIX}' || c.crm_id)
      and not exists (select 1 from app_state n where n.key = '${NONE_PREFIX}' || c.crm_id and (n.value->>'at')::date > $1::date - $2::int)
    order by length(c.crm_id), c.crm_id limit $3`,
    [today, NONE_DAYS, limit]
  );
  return answer.rows;
}

const text = (/** @type {unknown} */ v) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Asks the connector for the logos of the clients due now. Never throws for a connector failure; a database failure throws. */
export async function findClientLogos(
  /** @type {Database} */ db,
  /** @type {FindOptions & { connector: CompanyLogosConnector }} */ {
    connector,
    name = null,
    now = () => new Date(),
    limit = CLIENTS_PER_RUN
  }
) {
  await ensureState(db);
  const today = now().toISOString().slice(0, 10);
  const due = await clientsToAsk(db, today, limit);
  /** @type {{ clients: number, asked: number, kept: number, none: number, failed: number, stopped: string | null }} */
  const out = { clients: due.length, asked: 0, kept: 0, none: 0, failed: 0, stopped: null };
  logoFindLog("start", { clients: due.length });
  const via = name === "site" ? "site" : "page";
  for (const c of due) {
    let answer;
    try {
      answer = await connector.find({ company: String(c.name || "").trim() || c.id, site: text(c.website) });
    } catch (e) {
      if (e instanceof ConnectorError && STOPS.includes(e.code)) {
        out.stopped = e.code;
        break;
      }
      out.asked++;
      out.failed++;
      continue;
    }
    out.asked++;
    let why = "no-picture";
    const p = answer?.picture;
    if (p && typeof p.base64 === "string") {
      const r = await saveClientLogo(db, c.id, {
        type: p.type,
        bytes: Buffer.from(p.base64, "base64"),
        via,
        at: today
      });
      if (r.ok) {
        out.kept++;
        continue;
      }
      if (r.reason === "no-client") continue; /* removed meanwhile: nothing to mark */
      why = NONE_WHY.includes(r.reason) ? r.reason : "no-picture";
    }
    await saveNoneMark(db, c.id, why, today);
    out.none++;
  }
  logoFindLog(out.stopped ? `stopped-${out.stopped}` : "done", {
    clients: out.clients,
    asked: out.asked,
    kept: out.kept,
    none: out.none,
    failed: out.failed
  });
  return out;
}

/** The company-logos connector of the settings: { connector, name } (server/connectors/registry.mjs). */
export async function logoConnector() {
  const [{ loadSettings }, { currentConnectors }] = await Promise.all([
    import("../../settings/load.mjs"),
    import("../../connectors/registry.mjs")
  ]);
  const c = (await currentConnectors(loadSettings()))["company-logos"];
  return { connector: c.connector, name: c.name };
}

/** @type {Promise<Awaited<ReturnType<typeof findClientLogos>> | null>} */
let last = Promise.resolve(null);
/** The promise of the last lookup started by startLogoFind (null when it did nothing). */
export const whenLogoFindDone = () => last;

/** After a copy run: the lookup through the company-logos connector. Never throws; returns at once. */
export function startLogoFind(/** @type {Database} */ db, /** @type {FindOptions} */ opts = {}) {
  /* Under the test runner (node --test sets NODE_TEST_CONTEXT), a copy run reads no web site: only a test that hands its own
     connector runs the lookup, so no test reaches a company's site through the default connector. */
  if (!opts.connector && process.env.NODE_TEST_CONTEXT) {
    last = Promise.resolve(null);
    return last;
  }
  try {
    last = (opts.connector ? Promise.resolve({ connector: opts.connector, name: opts.name ?? null }) : logoConnector())
      .then(c => findClientLogos(db, { ...opts, ...c }))
      .catch(e => {
        logoFindLog("failed");
        const code = typeof e === "object" && e !== null && "code" in e ? e.code : null;
        console.error(
          `${LOG} failed code=${typeof code === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(code) ? code : "error"}`
        );
        return null;
      });
  } catch {
    logoFindLog("failed");
    last = Promise.resolve(null);
  }
  return last;
}
