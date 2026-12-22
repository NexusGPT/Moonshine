/* Use case: add pool people to a campaign (action `add-campaign-person`), in one transaction.

   In: tx, the caller's member id, the parsed input { campaignId, personIds, sourceKind }, now (ISO).
   Computation:
     1. the campaign must exist (else not-found) and the caller must be one of its members (else
        forbidden: signed choice 9, "only its members edit one");
     2. each id resolves to a person (resolve-person.mjs: a CRM record becomes a person row with its
        CRM source); an unknown id refuses the whole request, nothing is written;
     3. the source written for each person: the input `sourceKind` when the person carries it (a
        `source` row or an earlier `campaign_person` row), else the person's earliest source, else
        the input `sourceKind`. A person copied from CRM carries CRM;
     4. one `campaign_person` row per person not yet in the campaign; a person already in it is
        skipped (unique key campaign_person_campaign_person_key) and is absent from `changes`.
   Out: { changes, added: [{ personId, sourceKind }], skipped: [personId] }. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { ActionInput } from "../types.ts" */
/** @import { Change } from "../../../../src/contracts/types.ts" */
import { randomUUID } from "node:crypto";
import { resolvePoolPerson } from "./resolve-person.mjs";
import { PoolRefusal } from "./refusal.mjs";

const CAMPAIGN_SQL = `select c.id, exists (select 1 from campaign_member cb where cb.campaign_id = c.id and cb.member_id = $2) as mine
  from campaign c where c.id = $1`;
const SOURCES_SQL = `select kind, min(at) as first_at from (
    select kind, at from source where person_id = $1
    union all select source_kind, at from campaign_person where person_id = $1) s
  group by kind order by first_at, kind`;
const INSERT_SQL = `insert into campaign_person (id, campaign_id, person_id, source_kind, at, sample)
  values ($1, $2, $3, $4, $5, $6) on conflict (campaign_id, person_id) do nothing returning id`;
const SAMPLE_SQL = `select sample from person where id = $1`;

/** @param {Queryable} tx @param {{ memberId: string, input: ActionInput<"add-campaign-person">, now: string }} args */
export async function addCampaignPerson(tx, { memberId, input, now }) {
  /** @type {Rows<{ id: string, mine: boolean }>} */
  const campaigns = await tx.query(CAMPAIGN_SQL, [input.campaignId, memberId]);
  const campaign = campaigns.rows[0];
  if (!campaign) throw new PoolRefusal("not-found", "this campaign does not exist", "campaignId");
  if (!campaign.mine)
    throw new PoolRefusal("forbidden", "only the members of this campaign can add people to it", "campaignId");

  /** @type {Change[]} */
  const changes = [];
  /** @type {NonNullable<Awaited<ReturnType<typeof resolvePoolPerson>>>[]} */
  const people = [];
  for (const id of [...new Set(input.personIds)]) {
    const r = await resolvePoolPerson(tx, id, now);
    if (!r) throw new PoolRefusal("not-found", `nobody in the pool has the id ${id}`, "personIds");
    changes.push(...r.created);
    if (!people.some(p => p.personId === r.personId)) people.push(r);
  }

  const added = [];
  const skipped = [];
  for (const p of people) {
    /** @type {Rows<{ kind: string }>} */
    const kindRows = await tx.query(SOURCES_SQL, [p.personId]);
    const kinds = kindRows.rows.map(x => x.kind);
    const sourceKind = kinds.includes(input.sourceKind) ? input.sourceKind : (kinds[0] ?? input.sourceKind);
    /** @type {Rows<{ sample: boolean }>} */
    const sampleRows = await tx.query(SAMPLE_SQL, [p.personId]);
    const sample = sampleRows.rows[0].sample;
    const id = `cp-${randomUUID()}`;
    const ins = await tx.query(INSERT_SQL, [id, input.campaignId, p.personId, sourceKind, now, sample]);
    if (ins.rowCount === 0) {
      skipped.push(p.personId);
      continue;
    }
    added.push({ personId: p.personId, sourceKind });
    changes.push({ record: "campaign-person", id, field: "sourceKind", before: null, after: sourceKind });
  }
  return { changes, added, skipped };
}
