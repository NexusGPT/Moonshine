/* Pure step of every candidate read: the raw statement values become the record every tab shows
   (header, the need's row, marks with their criteria, sources, stage dates, other needs, position).

   In: raw (read-statement.ts with withRecord), the needId asked for.
   Computation: the list of the need (shape-list.ts); the person's row in it (main list or ruled out);
   each mark beside its criterion's text and priority, in the criteria order; position = place in the
   main list (prev and next ids for J and K). No person (unknown id) -> not-found.
   Out: { record, list }. */

import type { ListRaw, RawPerson, RecordRaw } from "./read-statement.ts";
import { listPayload } from "./read-people.ts";
import { PeopleRefusal } from "./refusal.ts";
import { PEOPLE_TIME_ZONE } from "../../../../src/contracts/screens/api-people.ts";
import { productName } from "../../../settings/load.ts";

export function recordOf(raw: ListRaw & RecordRaw, needId: string | null) {
  if (!raw.person) throw new PeopleRefusal("not-found", `Nobody in ${productName()} has this id`, "personId");
  const { payload, extras } = listPayload(raw, needId);
  const id = raw.person.id;
  const row = payload.rows.find(r => r.person.id === id) ?? payload.ruledOut.find(r => r.person.id === id) ?? null;
  const criteria = payload.need ? payload.need.criteria : [];
  const marks = row
    ? criteria.map(c => {
        const m = row.marks.find(x => x.criterionId === c.id);
        return {
          criterionId: c.id,
          text: c.text,
          priority: c.priority,
          status: m ? m.status : "not stated",
          profileLine: m ? m.profileLine : null
        };
      })
    : [];
  const extra: Partial<Pick<RawPerson, "stageDates" | "interviewAt">> = extras.get(id) ?? {
    stageDates: {},
    interviewAt: null
  };
  const index = payload.rows.findIndex(r => r.person.id === id);
  const position =
    index < 0
      ? null
      : {
          index,
          total: payload.rows.length,
          prevId: index > 0 ? payload.rows[index - 1].person.id : null,
          nextId: index < payload.rows.length - 1 ? payload.rows[index + 1].person.id : null
        };
  return {
    list: payload,
    record: {
      person: raw.person,
      need: payload.need,
      row,
      marks,
      sources: raw.sources,
      stageDates: extra.stageDates ?? {},
      interviewAt: extra.interviewAt ?? null,
      atAgency: raw.atAgency,
      position,
      timeZone: PEOPLE_TIME_ZONE
    }
  };
}
