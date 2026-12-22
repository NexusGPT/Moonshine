/* SQL fragments shared by the sequence reads and writes, so each read stays ONE statement.
   `s` is the sequence alias. Times inside json_build_object go through ISO (the db layer converts
   top-level columns only). */

import { ISO } from "../outreach/constants.ts";
import { DEFAULT_SEQUENCE } from "./constants.ts";

export { ISO };

/** The need's title: the first non-empty line of the client's text (same reading as api-inbox). */
export const needTitleSql = (n: string) =>
  `coalesce(nullif(btrim(split_part(btrim(${n}.client_text), E'\\n', 1)), ''), 'Need')`;

/** The sequence head as JSON: label "<client or need title>, <n> step(s)", need, status, owner, wait. */
export const headSql = (s: string) => `json_build_object(
  'id', ${s}.id, 'needId', ${s}.need_id, 'status', ${s}.status, 'ownerMemberId', ${s}.owner_member_id,
  'ownerName', coalesce((select b.name from member b where b.id = ${s}.owner_member_id), ''),
  'defaultDelayDays', ${s}.default_delay_days, 'sample', ${s}.sample,
  'needTitle', coalesce((select ${needTitleSql("n")} from need n where n.id = ${s}.need_id), ''),
  'clientName', (select c.name from need n join client c on c.id = n.client_id where n.id = ${s}.need_id),
  'stepCount', (select count(*) from sequence_step x where x.sequence_id = ${s}.id))`;

/** The days a step waits: its own days, or the sequence default when it says 0; step 1 never waits. */
export const waitDaysSql = (step: string, s: string) =>
  `(case when ${step}.number = 1 then 0 when ${step}.days_after_previous > 0 then ${step}.days_after_previous else ${s}.default_delay_days end)`;

/** The next local midnight after `t` in the zone, as a timestamptz (end of "today" for that person). */
export const endOfDaySql = (t: string, zone: string) =>
  `((date_trunc('day', (${t})::timestamptz at time zone ${zone}) + interval '1 day') at time zone ${zone})`;

/** The membership team in force of a member (identity's rule: latest effective_from on or before today). */
export const teamOfSql = (
  member: string
) => `(select mm.team_id from membership mm where mm.member_id = ${member} and mm.effective_from <= current_date
  order by mm.effective_from desc, mm.id desc limit 1)`;

import type { Sequence } from "../../../../src/contracts/types.ts";
/** The sequence head as headSql writes it. A count comes as a number. */
export type HeadJson = {
  id: string;
  needId: string;
  status: Sequence["status"];
  ownerMemberId: string;
  ownerName: string;
  defaultDelayDays: number;
  sample: boolean;
  needTitle: string;
  clientName: string | null;
  stepCount: number;
};
export type PersonJson = { id: string; firstName: string; lastName: string; headline: string | null; sample: boolean };

/** The label from the head JSON (one rule, used by every read). */
export function labelOf(head: HeadJson) {
  const n = Number(head.stepCount);
  return `${head.clientName ?? head.needTitle}, ${n} ${n === 1 ? "step" : "steps"}`;
}

/** The head JSON → the contract's sequenceHead (label added, stepCount dropped). */
export function head(h: HeadJson) {
  const { stepCount, ...rest } = h;
  return { ...rest, label: labelOf(h) };
}

export const WAIT = Object.freeze({
  defaultDays: DEFAULT_SEQUENCE.delayDays,
  minDays: DEFAULT_SEQUENCE.minDays,
  maxDays: DEFAULT_SEQUENCE.maxDays
});

export const personFacts = (p: PersonJson) => ({
  id: p.id,
  name: `${p.firstName} ${p.lastName}`.trim(),
  headline: p.headline ?? null,
  sample: p.sample
});
export const personJsonSql = (p: string) =>
  `json_build_object('id', ${p}.id, 'firstName', ${p}.first_name, 'lastName', ${p}.last_name, 'headline', ${p}.headline, 'sample', ${p}.sample)`;
