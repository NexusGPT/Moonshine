/* The logo of one company through the people-search tool (cut from the seed's client logo lookup,
   server/app/logos/logo-find.mjs: its name cleaning, its queries, its strict match and its two tool actions).

   findLogo({ company }, { execute, fetchPicture }) -> { picture: { type, base64 } | null, via }
     At most LOOKUPS_PER_COMPANY questions `Companies_Lookup { query }` (queriesOf); a result is accepted only when
     its cleaned displayName equals the cleaned query. Then ONE `Get_Company_Details_V2 { id }`: its page picture
     (company.images.logo, else company.logos[0].url), fetched by fetchPicture(url) -> bytes | null. A picture is
     answered only when its bytes are png, jpg or webp (the contract's types) and at most MAX_BYTES long.
     execute({ action, input }) answers the vendor's reply { success, statusCode, message, errors, data }, or throws.
     A refusal throws ConnectorError: 401, 402, 403 and other refusals "refused"; 429 "rate-limited"; 5xx, a time-out
     or a call that never answered "unavailable". The message is the contract's words, never the vendor's own. */

import { ConnectorError } from "../../../../server/connectors/errors.mjs";

export const ACTIONS = Object.freeze({ lookup: "Companies_Lookup", details: "Get_Company_Details_V2" });
export const LOOKUPS_PER_COMPANY = 2;
export const SHORT_NAME = 4;
export const MAX_BYTES = 60000;
export const VIA = Object.freeze({
  page: "the company's page in the people search tool",
  noMatch: "no company of that name in the people search tool",
  noPicture: "the company's page in the people search tool has no usable picture",
  short: "the name is too short to look up in the people search tool"
});
const LEGAL = new Set([
  "sa",
  "nv",
  "bv",
  "bvba",
  "srl",
  "sprl",
  "sas",
  "sarl",
  "gmbh",
  "ag",
  "ltd",
  "llc",
  "inc",
  "plc",
  "spa",
  "scrl",
  "cvba",
  "asbl",
  "vzw",
  "sc",
  "scs",
  "snc",
  "comm",
  "cv",
  "se",
  "ab",
  "as",
  "oy",
  "kg",
  "co",
  "corp",
  "limited",
  "group"
]);

/** What the tool answers to a lookup or to a details call: only the parts read here. @typedef {{ companies?: ({ id?: string | number | null, displayName?: string } | null)[],
      company?: { images?: { logo?: string | null }, logos?: { url?: string }[] } | null }} ToolData */
/** One reply of the tool. @typedef {{ success?: boolean, statusCode?: number, data?: ToolData | null }} ToolReply */
/** One call of the tool. @typedef {(call: { action: string, input: { [name: string]: string | number | null | undefined } }) => Promise<ToolReply>} Execute */
/** The tool of a connector. @typedef {{ execute: Execute, fetchPicture: (url: string) => Promise<Buffer | null> }} Tool */

/** The value of a field of a thrown value, or undefined. @param {unknown} e @param {string} k @returns {unknown} */
const prop = (e, k) => (typeof e === "object" && e !== null ? Reflect.get(e, k) : undefined);

const plain = (/** @type {unknown} */ s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
/** The cleaned form of a company name: lower case, no accents, no part in brackets, no legal form, words of letters and digits. */
export function cleanName(/** @type {unknown} */ name) {
  const words = plain(name)
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/\./g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  while (words.length > 1 && LEGAL.has(words[words.length - 1])) words.pop();
  return words.join(" ");
}
const letters = (/** @type {string} */ s) => (s.match(/[\p{L}\p{N}]/gu) || []).length;
/** The questions for one company: the name as written, its parts in brackets, its cleaned form; none under SHORT_NAME letters. */
export function queriesOf(/** @type {unknown} */ name) {
  const asWritten = String(name ?? "")
    .trim()
    .replace(/\s+/g, " ");
  const inBrackets = [...asWritten.matchAll(/\(([^)]*)\)|\[([^\]]*)\]/g)].map(m => (m[1] ?? m[2]).trim());
  /** @type {string[]} */
  const out = [];
  for (const q of [asWritten, ...inBrackets, cleanName(asWritten)]) {
    if (!q || letters(cleanName(q)) < SHORT_NAME || out.some(x => x.toLowerCase() === q.toLowerCase())) continue;
    out.push(q);
  }
  return out.slice(0, LOOKUPS_PER_COMPANY);
}
export const strictMatch = (/** @type {string} */ query, /** @type {unknown} */ displayName) => {
  const a = cleanName(query);
  return a.length > 0 && a === cleanName(displayName);
};

/** The contract's type of a picture from its first bytes, or null. @returns {"png" | "jpg" | "webp" | null} */
export function typeOfBytes(/** @type {unknown} */ b) {
  if (!Buffer.isBuffer(b)) return null;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (
    b.length >= 12 &&
    b.subarray(0, 4).toString("latin1") === "RIFF" &&
    b.subarray(8, 12).toString("latin1") === "WEBP"
  )
    return "webp";
  return null;
}

const codeOfStatus = (/** @type {number} */ s) =>
  s === 429 ? "rate-limited" : s >= 500 && s <= 599 ? "unavailable" : "refused";
/** The ConnectorError of a call that threw: a tool status, a rate limit, a 5xx named in the message, else unavailable. */
export function errorOfThrow(/** @type {unknown} */ err) {
  if (err instanceof ConnectorError) return err;
  const toolStatus = prop(err, "toolStatus");
  const ts = typeof toolStatus === "number" && Number.isInteger(toolStatus) ? toolStatus : null;
  if (ts !== null) return new ConnectorError(codeOfStatus(ts));
  if (prop(err, "rateLimited") === true) return new ConnectorError("rate-limited");
  const m = /\(http-error (\d{3})\)/.exec(String(prop(err, "message") ?? ""));
  if (m) return new ConnectorError(codeOfStatus(Number(m[1])));
  if (prop(err, "code") === "refused") return new ConnectorError("refused");
  return new ConnectorError("unavailable");
}
/** The ConnectorError of a reply that says no, or null when it carries data. */
export function errorOfReply(/** @type {ToolReply | null | undefined} */ reply) {
  const r = reply && typeof reply === "object" ? reply : {};
  const status = typeof r.statusCode === "number" && Number.isInteger(r.statusCode) ? r.statusCode : null;
  if (r.success === false || (status !== null && status >= 400))
    return new ConnectorError(status !== null ? codeOfStatus(status) : "refused");
  if (r.data === undefined || r.data === null) return new ConnectorError("unavailable");
  return null;
}

/** One tool action: its data, or a thrown ConnectorError. */
export async function callTool(
  /** @type {Execute} */ execute,
  /** @type {string} */ action,
  /** @type {{ [name: string]: string | number | null | undefined }} */ input
) {
  /** @type {ToolReply} */
  let reply;
  try {
    reply = await execute({ action, input });
  } catch (e) {
    throw errorOfThrow(e);
  }
  const no = errorOfReply(reply);
  if (no) throw no;
  return reply.data;
}

const text = (/** @type {unknown} */ v) => (typeof v === "string" && v.trim() ? v.trim() : null);
/** The page picture's address of a details answer: company.images.logo, else company.logos[0].url, else null. */
export function pictureUrlOf(/** @type {ToolData | null | undefined} */ details) {
  const co = details && typeof details.company === "object" && details.company ? details.company : {};
  return text(co.images?.logo) ?? text(Array.isArray(co.logos) ? co.logos[0]?.url : null);
}

export async function findLogo(
  /** @type {{ company: string }} */ { company },
  /** @type {Tool} */ { execute, fetchPicture }
) {
  const queries = queriesOf(company);
  if (!queries.length) return { picture: null, via: VIA.short };
  let match = null;
  for (const q of queries) {
    const data = await callTool(execute, ACTIONS.lookup, { query: q });
    const list = Array.isArray(data?.companies) ? data.companies : [];
    match = list.find(x => x && x.id != null && strictMatch(q, x.displayName)) ?? null;
    if (match) break;
  }
  if (!match) return { picture: null, via: VIA.noMatch };
  const url = pictureUrlOf(await callTool(execute, ACTIONS.details, { id: match.id }));
  if (!url) return { picture: null, via: VIA.noPicture };
  /** @type {Buffer | null} */
  let bytes = null;
  try {
    bytes = await fetchPicture(url);
  } catch {
    bytes = null;
  }
  const type = typeOfBytes(bytes);
  if (!type || !bytes || bytes.length > MAX_BYTES) return { picture: null, via: VIA.noPicture };
  return { picture: { type, base64: bytes.toString("base64") }, via: VIA.page };
}
