/* Screen read `onboarding` (First sign-in, J17.2 to J17.4).

   In: db, the caller's Nexus identity ($1). ONE statement, always one row (the caller is left-joined, so a
   person Moonshine holds no member row for still gets the units): the caller (CTE me), partner, industries, their
   onboarding steps, their accounts, the team in force (each member's role, industries, and whether they
   signed in: a step of theirs done or skipped), the units of the firm with their clients, the needs they own,
   their weekly target. Scoped by the caller's identity; the team list is the caller's own team only.
   Out: { access, payload } (onboardingPayloadSchema). A missing step reads `open`; a missing product reads
   `not connected`. */

/** @import { Database, Rows } from "../../db/database.mjs" */
import { PRODUCTS } from "../../../../src/contracts/index.mjs";
/** @import { MeRow } from "./me.mjs" */
/** @import { Payload } from "../types.ts" */
/** @import { Preference } from "../../../../src/contracts/types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-settings.mjs").onboardingReadSchema>} Data */
import { ME_CTE, PERSON_COLUMNS, PARTNER_JOIN, personBlock, accessOf } from "./me.mjs";
import { DEFAULT_PREFERENCE, ONBOARDING_STEPS } from "./constants.mjs";

const ISO = `'YYYY-MM-DD"T"HH24:MI:SS"Z"'`;

export const ONBOARDING_SQL = `${ME_CTE},
team_now as (
  select distinct on (mm.member_id) mm.member_id, mm.team_id, mm.role
    from membership mm
   where mm.effective_from <= current_date
   order by mm.member_id, mm.effective_from desc, mm.id desc
)
select ${PERSON_COLUMNS},
       coalesce((select jsonb_agg(jsonb_build_object('step', s.step, 'status', s.status) order by s.step)
                   from onboarding_step s where s.member_id = me.id), '[]'::jsonb) as steps,
       coalesce((select jsonb_agg(jsonb_build_object('connectionId', c.id, 'product', c.product, 'state', c.state,
                                                     'recruiterContract', c.recruiter_contract, 'inmailCreditsLeft', c.inmail_credits_left,
                                                     'lastTestAt', to_char(c.last_test_at at time zone 'UTC', ${ISO})) order by c.product, c.id)
                   from connection c where c.member_id = me.id), '[]'::jsonb) as accounts,
       coalesce((select jsonb_agg(jsonb_build_object('memberId', b.id, 'name', b.name, 'role', tn.role,
                                                     'industries', coalesce((select jsonb_agg(i.industry order by i.industry) from member_industry i where i.member_id = b.id), '[]'::jsonb),
                                                     'signedIn', exists (select 1 from onboarding_step s where s.member_id = b.id and s.status <> 'open'))
                                  order by tn.role desc, b.name, b.id)
                   from team_now tn join member b on b.id = tn.member_id
                  where tn.team_id = me.team_id), '[]'::jsonb) as team,
       coalesce((select jsonb_agg(jsonb_build_object('unit', u.unit, 'clients', u.clients) order by u.unit)
                   from (select cl.unit, jsonb_agg(cl.name order by cl.name) as clients
                           from client cl where cl.own_client and cl.unit is not null and btrim(cl.unit) <> ''
                          group by cl.unit) u), '[]'::jsonb) as units,
       (select count(*)::int from need n where n.owner_member_id = me.id) as need_count,
       (select n.id from need n where n.owner_member_id = me.id order by n.created_at, n.id limit 1) as first_need_id,
       pr.weekly_targets
  from (select 1) one
  left join me on true
  ${PARTNER_JOIN}
  left join preference pr on pr.member_id = me.id`;

export async function readOnboarding(/** @type {Database} */ db, /** @type {string | null} */ nexusIdentity) {
  /** @type {Rows<MeRow & Pick<Data, "steps" | "accounts" | "units" | "team" | "needCount" | "firstNeedId"> & { weeklyTargets: Preference["weeklyTargets"] | null }>} */
  const { rows } = await db.query(ONBOARDING_SQL, [nexusIdentity]);
  const row = rows[0];
  const known = Boolean(row.memberId);
  const steps = ONBOARDING_STEPS.map(step => row.steps.find(s => s.step === step) ?? { step, status: "open" });
  const accounts = PRODUCTS.map(product => {
    const a = row.accounts.find(x => x.product === product);
    return (
      a ?? {
        product,
        connectionId: null,
        state: "not connected",
        recruiterContract: null,
        inmailCreditsLeft: null,
        lastTestAt: null
      }
    );
  });
  const own = row.industries.map(i => i.industry);
  const industryChoices = [...new Set([...own, ...row.team.flatMap(m => m.industries)])].sort((a, b) =>
    a.localeCompare(b)
  );
  const stepsFinished = steps.filter(s => s.status !== "open").length;
  return {
    access: accessOf(row),
    payload: {
      access: accessOf(row),
      person: known ? personBlock(row) : null,
      steps,
      stepsFinished,
      ready: stepsFinished === steps.length,
      accounts,
      accountsConnected: accounts.filter(a => a.state === "connected").length,
      units: row.units,
      industryChoices,
      team: row.team,
      needCount: row.needCount,
      firstNeedId: row.firstNeedId,
      weeklyTargets: row.weeklyTargets ?? { ...DEFAULT_PREFERENCE.weeklyTargets }
    }
  };
}
