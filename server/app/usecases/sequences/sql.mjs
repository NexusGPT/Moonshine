/* SQL fragments shared by the sequence reads and writes, so each read stays ONE statement.
   `s` is the sequence alias. Times inside json_build_object go through ISO (the db layer converts
   top-level columns only). */

import { ISO } from "../outreach/constants.mjs";
import { DEFAULT_SEQUENCE } from "./constants.mjs";

export { ISO };

/** The need's title: the first non-empty line of the client's text (same reading as api-inbox). */
export const needTitleSql = (/** @type {string} */ n) =>
  `coalesce(nullif(btrim(split_part(btrim(${n}.client_text), E'\\n', 1)), ''), 'Need')`;

/** The sequence head as JSON: label "<client or need title>, <n> step(s)", need, status, owner, wait. */
export const headSql = (/** @type {string} */ s) => `json_build_object(
  'id', ${s}.id, 'needId', ${s}.need_id, 'status', ${s}.status, 'ownerMemberId', ${s}.owner_member_id,
  'ownerName', coalesce((select b.name from member b where b.id = ${s}.owner_member_id), ''),
  'defaultDelayDays', ${s}.default_delay_days, 'sample', ${s}.sample,
  'needTitle', coalesce((select ${needTitleSql("n")} from need n where n.id = ${s}.need_id), ''),
  'clientName', (select c.name from need n join client c on c.id = n.client_id where n.id = ${s}.need_id),
  'stepCount', (select count(*) from sequence_step x where x.sequence_id = ${s}.id))`;

/** The days a step waits: its own days, or the sequence default when it says 0; step 1 never waits. */
export const waitDaysSql = (/** @type {string} */ step, /** @type {string} */ s) =>
  `(case when ${step}.number = 1 then 0 when ${step}.days_after_previous > 0 then ${step}.days_after_previous else ${s}.default_delay_days end)`;

/** The next local midnight after `t` in the zone, as a timestamptz (end of "today" for that person). */
export const endOfDaySql = (/** @type {string} */ t, /** @type {string} */ zone) =>
  `((date_trunc('day', (${t})::timestamptz at time zone ${zone}) + interval '1 day') at time zone ${zone})`;

/** The membership team in force of a member (identity's rule: latest effective_from on or before today). */
export const teamOfSql = (
  /** @type {string} */ member
) => `(select mm.team_id from membership mm where mm.member_id = ${member} and mm.effective_from <= current_date
  order by mm.effective_from desc, mm.id desc limit 1)`;

/** @import { Sequence } from "../../../../src/contracts/types.ts" */
/** The sequence head as headSql writes it. A count comes as a number.
    @typedef {{ id: string, needId: string, status: Sequence["status"], ownerMemberId: string, ownerName: string,
      defaultDelayDays: number, sample: boolean, needTitle: string, clientName: string | null, stepCount: number }} HeadJson
    A person as personJsonSql writes it.
    @typedef {{ id: string, firstName: string, lastName: string, headline: string | null, sample: boolean }} PersonJson */

/** The label from the head JSON (one rule, used by every read). @param {HeadJson} head */
export function labelOf(head) {
  const n = Number(head.stepCount);
  return `${head.clientName ?? head.needTitle}, ${n} ${n === 1 ? "step" : "steps"}`;
}

/** The head JSON → the contract's sequenceHead (label added, stepCount dropped). @param {HeadJson} h */
export function head(h) {
  const { stepCount, ...rest } = h;
  return { ...rest, label: labelOf(h) };
}

export const WAIT = Object.freeze({
  defaultDays: DEFAULT_SEQUENCE.delayDays,
  minDays: DEFAULT_SEQUENCE.minDays,
  maxDays: DEFAULT_SEQUENCE.maxDays
});

export const personFacts = (/** @type {PersonJson} */ p) => ({
  id: p.id,
  name: `${p.firstName} ${p.lastName}`.trim(),
  headline: p.headline ?? null,
  sample: p.sample
});
export const personJsonSql = (/** @type {string} */ p) =>
  `json_build_object('id', ${p}.id, 'firstName', ${p}.first_name, 'lastName', ${p}.last_name, 'headline', ${p}.headline, 'sample', ${p}.sample)`;
