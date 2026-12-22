/* Screen read `sequences` (J18.1): the caller's follow-up plans and how each performs. ONE statement:
   the caller (identity's PERSON_SQL as the CTE `me`, imported) and every sequence the caller owns.
   Per sequence: head, steps (number, channel), people in it, active (not stopped), reply rate (stopped
   'replied' of all enrolled), the next due send (earliest open nextDueAt, the person, how many at that
   moment). Page: counts per status, people in a sequence (open enrolments), due today (open enrolments of
   published sequences due before the next Brussels midnight, with the follow-up draft once the tick wrote
   it), the templates by case with their languages, the wait rule.
   Out: the payload, or null when the caller has no member row. */

import type { Database, Rows } from "../../db/database.ts";
import type { HeadJson, PersonJson } from "./sql.ts";
export type Payload = import("zod").output<
  typeof import("../../../../src/contracts/screens/api-sequences.ts").sequencesPayloadSchema
>;
import { ME_CTE } from "../settings/me.ts";
import { TIME_ZONE } from "./constants.ts";
import { ISO, WAIT, endOfDaySql, head, headSql, personFacts, personJsonSql } from "./sql.ts";
import { SAY } from "./constants.ts";

const SQL = `${ME_CTE}
select me.id as member_id, me.name, me.team_id,
  (select coalesce(json_agg(json_build_object(
      'head', ${headSql("s")},
      'steps', (select coalesce(json_agg(json_build_object('number', x.number, 'channel', x.channel) order by x.number, x.id), '[]'::json) from sequence_step x where x.sequence_id = s.id),
      'peopleIn', (select count(*) from sequence_enrolment e where e.sequence_id = s.id),
      'active', (select count(*) from sequence_enrolment e where e.sequence_id = s.id and e.stopped is null),
      'replied', (select count(*) from sequence_enrolment e where e.sequence_id = s.id and e.stopped = 'replied'),
      'nextDue', (select json_build_object('at', ${ISO("e.next_due_at")}, 'personName', p.first_name || ' ' || p.last_name,
                    'count', (select count(*) from sequence_enrolment e2 where e2.sequence_id = s.id and e2.stopped is null and e2.next_due_at = e.next_due_at))
                  from sequence_enrolment e join person p on p.id = e.person_id
                  where e.sequence_id = s.id and e.stopped is null and e.next_due_at is not null order by e.next_due_at, e.id limit 1)
    ) order by s.id), '[]'::json) from sequence s where s.owner_member_id = me.id) as rows,
  (select count(*) from sequence_enrolment e join sequence s on s.id = e.sequence_id where s.owner_member_id = me.id and e.stopped is null) as people_in,
  (select coalesce(json_agg(json_build_object('person', ${personJsonSql("p")}, 'sequenceId', s.id, 'head', ${headSql("s")},
      'step', e.current_step, 'channel', coalesce(st.channel, 'LinkedIn'), 'dueAt', ${ISO("e.next_due_at")},
      'draftId', (select d.id from message_draft d where d.id = 'fu-' || e.id || '-' || e.current_step))
      order by e.next_due_at, e.id), '[]'::json)
    from sequence_enrolment e join sequence s on s.id = e.sequence_id join person p on p.id = e.person_id
    left join sequence_step st on st.sequence_id = s.id and st.number = e.current_step
    where s.owner_member_id = me.id and s.status = 'published' and e.stopped is null and e.next_due_at < ${endOfDaySql("$2", "$3")}) as due_today,
  (select coalesce(json_agg(json_build_object('case', t.tcase, 'languages', t.languages) order by t.tcase), '[]'::json)
    from (select "case" as tcase, json_agg(distinct language order by language) as languages from template group by "case") t) as templates
from me`;

export async function readSequences(db: Database, { userId, now }: { userId: string | null; now: Date }) {
  const {
    rows: [r]
  }: Rows<{
    memberId: string;
    name: string;
    teamId: string | null;
    rows: {
      head: HeadJson;
      steps: Payload["rows"][number]["steps"];
      peopleIn: number;
      active: number;
      replied: number;
      nextDue: { at: string; personName: string; count: number } | null;
    }[];
    peopleIn: number;
    dueToday: {
      person: PersonJson;
      sequenceId: string;
      head: HeadJson;
      step: number;
      channel: string;
      dueAt: string;
      draftId: string | null;
    }[];
    templates: Payload["templates"];
  }> = await db.query(SQL, [userId, now.toISOString(), TIME_ZONE]);
  if (!r) return null;
  const rows = r.rows.map(x => ({
    ...head(x.head),
    steps: x.steps,
    peopleIn: Number(x.peopleIn),
    active: Number(x.active),
    replyRate: { replied: Number(x.replied), of: Number(x.peopleIn) },
    nextDue: x.nextDue ? { at: x.nextDue.at, personName: x.nextDue.personName, count: Number(x.nextDue.count) } : null
  }));
  const by = (st: string) => rows.filter(x => x.status === st).length;
  return {
    teamId: r.teamId,
    payload: {
      me: { memberId: r.memberId, name: r.name },
      counts: { all: rows.length, published: by("published"), paused: by("paused"), draft: by("draft") },
      peopleInSequences: Number(r.peopleIn),
      dueToday: r.dueToday.map(d => ({
        person: personFacts(d.person),
        sequenceId: d.sequenceId,
        sequenceLabel: head(d.head).label,
        step: d.step,
        channel: d.channel,
        draftId: d.draftId,
        dueAt: d.dueAt
      })),
      rows,
      templates: r.templates,
      wait: WAIT,
      stopsWhen: SAY.stopsWhen
    }
  };
}
