/* Pure: no database, no network, no log.
   - The handle: the LinkedIn public handle, lower case, brought from an address by the SAME rule the run uses for `exclude`
     (excludeKeys of server/app/adapters/renidly/run.mjs, imported here, not rewritten).
   - The key: "li:<handle>" when the handle is known, else "<vendor>:<the vendor's person id>", else null (the person is not kept).
   - Never a merge by name: the name is not read here. */

/** @import { FoundRecord } from "./store.mjs" */
import { excludeKeys } from "../../../connectors/people-search/renidly/lib/run.mjs";

const LI = /linkedin\.com\/in\//i;
/** A vendor name: a to z, 0 to 9, dash; 1 to 20 characters (pdl, renidly, linkdapi). */
export const VENDOR = /^[a-z][a-z0-9-]{0,19}$/;

/** The handle of one value: a LinkedIn address (by the exclude rule) or a bare handle; null when none. */
/** @param {unknown} v */
export function handleOfValue(v) {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = v.trim();
  if (/^https?:\/\//i.test(t) || /\//.test(t)) {
    if (!LI.test(t)) return null;
  }
  const k = excludeKeys([t])[0];
  return k && !/[\s/]/.test(k) ? k : null;
}

/** The same handle in SQL, of an address column: the address in lower case first, then the part after linkedin.com/in/, so an address
    written with capitals ("https://www.LinkedIn.com/in/Ines") is the same person. Every SQL comparison by LinkedIn handle uses it.
    shortcut: an address stored percent-encoded is not decoded here (handleOfValue decodes it); decode it in SQL if such addresses appear. */
/** @param {string} col */
export const handleSql = col => `substring(lower(${col}) from 'linkedin\\.com/in/([^/?#]+)')`;

/** The handle of a mapped person: its `handle` field, else its `linkedin` address, else its `url` (the people-search door's person) when
    that is a LinkedIn address; null when none gives one. */
/** @param {{ handle?: unknown, linkedin?: unknown, linkedin_url?: unknown, url?: unknown } | null | undefined} p */
export function handleOf(p) {
  if (!p || typeof p !== "object") return null;
  return (
    handleOfValue(p.handle) ??
    handleOfValue(p.linkedin) ??
    handleOfValue(p.linkedin_url) ??
    (typeof p.url === "string" && LI.test(p.url) ? handleOfValue(p.url) : null)
  );
}

/** The vendor's id of a person, as text; the page's "pdl-" mark is removed for the pdl vendor (screen-searches.js svcId). */
export function vendorIdOf(/** @type {string} */ vendor, /** @type {unknown} */ id) {
  if (id === null || id === undefined) return null;
  let s = String(id).trim();
  if (vendor === "pdl" && s.startsWith("pdl-")) s = s.slice(4);
  return s && s.length <= 200 ? s : null;
}

/** The identity of one find: { key, handle, vendor, vendorId }; key null when the find has neither a handle nor a vendor id. */
/** @param {unknown} vendor @param {FoundRecord | null | undefined} p @param {{ id?: unknown, handle?: unknown }} [extra] */
export function identityOf(vendor, p, extra = {}) {
  const v = typeof vendor === "string" && VENDOR.test(vendor) ? vendor : null;
  const handle = handleOfValue(extra.handle) ?? handleOf(p);
  const vendorId = v ? vendorIdOf(v, extra.id ?? (p && p.id)) : null;
  const key = handle ? `li:${handle}` : v && vendorId ? `${v}:${vendorId}` : null;
  return { key, handle, vendor: v, vendorId };
}
