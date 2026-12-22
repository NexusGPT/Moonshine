/* Use cases: the three tabs of the candidate record that carry more than the record. Each is the
   ONE statement of read-statement.mjs plus a pure step.

   candidate-experience  each role with `current` (no end date), `years` (end year, or this year in
                         Europe/Brussels, minus start year; null when the start has no year) and `quotedBy`
                         (the criteria whose mark quotes this role's "title, company" line); totalYears =
                         first start year to now; education, languages, notice as on the profile.
   candidate-notes       the notes on the person, newest first, with author and mentioned names; the people
                         the @ picker offers; the empty line of the drawing. */

/** @import { Database } from "../../db/database.mjs" */
/** @import { PeopleArgs, RecordRaw } from "./read-statement.mjs" */
import { readPeopleData } from "./read-statement.mjs";
import { recordOf } from "./record.mjs";
import { ruleText } from "./shape-list.mjs";
import { PEOPLE_TIME_ZONE } from "../../../../src/contracts/screens/api-people.mjs";

export const NOTES_EMPTY_LINE = "No note yet. Write what the team should know about this person.";

const yearOf = (/** @type {string | null | undefined} */ text) => {
  const m = /(\d{4})/.exec(text ?? "");
  return m ? Number(m[1]) : null;
};
const zoned = (/** @type {string} */ iso) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: PEOPLE_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })
      .formatToParts(new Date(iso))
      .map(p => [p.type, p.value])
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
};

/** @param {Database} db @param {PeopleArgs} args */
async function load(db, args) {
  const raw = await readPeopleData(db, { ...args, withRecord: true });
  return { raw, ...recordOf(raw, args.needId) };
}

/** @param {Database} db @param {PeopleArgs} args @param {Date} [now] */
export async function readCandidateExperience(db, args, now = new Date()) {
  const { record } = await load(db, args);
  const thisYear = Number(zoned(now.toISOString()).day.slice(0, 4));
  const p = record.person;
  const experiences = p.experiences.map(e => {
    const start = yearOf(e.startDate);
    const end = e.endDate === null ? thisYear : yearOf(e.endDate);
    const line = `${e.title}, ${e.company}`;
    return {
      ...e,
      current: e.endDate === null,
      years: start !== null && end !== null ? Math.max(0, end - start) : null,
      quotedBy: record.marks.filter(m => m.profileLine === line).map(m => m.criterionId)
    };
  });
  const starts = experiences.map(e => yearOf(e.startDate)).filter(y => y !== null);
  return {
    ...record,
    experiences,
    totalYears: starts.length ? Math.max(0, thisYear - Math.min(...starts)) : null,
    education: p.education,
    languages: p.languages,
    notice: p.notice
  };
}

/** @param {RecordRaw} raw @param {ReturnType<typeof recordOf>["record"]} record */
function activityItems(raw, record) {
  /** @type {{ at: string, day: string, time: string, kind: string, by: { id: string, name: string } | null, text: string }[]} */
  const out = [];
  const add = (
    /** @type {string | null} */ at,
    /** @type {string} */ kind,
    /** @type {{ id: string, name: string } | null} */ by,
    /** @type {string} */ text
  ) => {
    if (at) out.push({ at, ...zoned(at), kind, by, text });
  };
  for (const s of record.sources) add(s.at, "found", null, `Found by ${s.kind}`);
  for (const d of raw.activity.decisions)
    add(d.at, "decision", d.by, d.kind === "keep" ? "Kept" : `Skipped: ${d.reason}`);
  for (const [stage, at] of Object.entries(record.stageDates)) add(at, "stage", null, `Stage ${stage}`);
  const ro = raw.activity.ruledOut;
  if (ro) {
    add(ro.at, "ruled out", null, `Ruled out: ${ruleText(ro.rule, ro.reason)}`);
    if (ro.broughtBack)
      add(
        ro.broughtBack.at,
        "brought back",
        { id: ro.broughtBack.by, name: ro.byName ?? ro.broughtBack.by },
        `Brought back: ${ro.broughtBack.why}`
      );
  }
  for (const n of raw.notes) add(n.at, "note", n.author, `Note: ${n.text}`);
  for (const m of raw.activity.messages) {
    add(
      m.at,
      "message",
      m.by,
      m.direction === "in"
        ? `Reply on ${m.channel}`
        : `Message on ${m.channel}${m.sendMode === "dry run" ? " (dry run)" : ""}`
    );
  }
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
}

/** @param {Database} db @param {PeopleArgs} args */
export async function readCandidateActivity(db, args) {
  const { raw, record } = await load(db, args);
  const items = activityItems(raw, record);
  const dayKeys = [...new Set(items.map(i => i.day))].sort().reverse();
  return { ...record, items, days: dayKeys.map(day => ({ day, items: items.filter(i => i.day === day) })) };
}

/** @param {Database} db @param {PeopleArgs} args */
export async function readCandidateNotes(db, args) {
  const { raw, record } = await load(db, args);
  return { ...record, notes: raw.notes, mentionable: raw.mentionable, emptyLine: NOTES_EMPTY_LINE };
}
