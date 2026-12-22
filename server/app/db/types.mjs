/* How Postgres values become wire values (docs/CONTRACT.md "Values"). Passed to the pool
   as its own type set, so no other pg user in the process is affected.

   | column type                | wire value                                   | why |
   |----------------------------|----------------------------------------------|-----|
   | date                       | "YYYY-MM-DD" as stored                       | pg's default makes a JS Date at LOCAL midnight, which shifts the day in any zone west of UTC |
   | timestamptz                | ISO 8601 UTC with "Z" ("2026-12-03T08:12:00.000Z") | the contract's moment |
   | timestamp (no time zone)   | read as UTC, same form as timestamptz        | pg's default reads it as local time |
   | bigint (count(*), sum)     | a number when it fits a safe integer, else the text | a count must be a number; a value past 2^53 is never rounded |
   | numeric                    | the text (pg's default)                      | exact decimals are not rounded through a float |

   An infinite date or moment ("infinity") stays as its text. */

import pg from "pg";

const OID = { INT8: 20, DATE: 1082, TIMESTAMP: 1114, TIMESTAMPTZ: 1184 };
/** @param {number} oid */
const base = oid => pg.types.getTypeParser(oid, "text");
const parseTimestamptz = base(OID.TIMESTAMPTZ);

/** @param {string} text */
const toIsoUtc = text => {
  const d = parseTimestamptz(text);
  return d instanceof Date && Number.isFinite(d.getTime()) ? d.toISOString() : text;
};

/** @type {Record<number, (text: string) => unknown>} */
const PARSERS = {
  [OID.DATE]: text => text,
  [OID.TIMESTAMPTZ]: toIsoUtc,
  [OID.TIMESTAMP]: text => (/^-?infinity$/.test(text) ? text : toIsoUtc(`${text}+00`)),
  [OID.INT8]: text => {
    const n = Number(text);
    return Number.isSafeInteger(n) ? n : text;
  }
};

/** The `types` option of the Moonshine pool. @type {{ getTypeParser: (oid: number, format?: "text" | "binary") => (text: string) => unknown }} */
export const appTypes = {
  getTypeParser(oid, format) {
    if (format !== "binary" && PARSERS[oid]) return PARSERS[oid];
    return pg.types.getTypeParser(oid, format);
  }
};
