/* The sample firm of 'base': one entity, the three units as sample teams, one sample partner and
   three sample members (invented names, sample: true), their memberships, preferences, onboarding and
   connected accounts. Also the shared helpers that make a member's rows. */

import type { Moment } from "./time.ts";
import { row } from "../rows.ts";
import { connectionsOf } from "./connections.ts";
import { ALERT_KINDS } from "../../../../src/contracts/base.ts";

export const ENTITY_ID = "ent-main";
/** The three units of the firm (docs/FIELD-FACTS.md A). */
export const UNIT_TEAMS = [
  { id: "team-life-sciences", name: "Life Sciences" },
  { id: "team-projects", name: "Projects unit" },
  { id: "team-finance", name: "Finance unit" }
];
/** A member of the sample firm or of the test identities. */
export type SeedMember = { id: string; name: string; unit: string | null; teamId: string; role: string };
export const SAMPLE_PARTNER = {
  id: "member-sample-noemie",
  name: "Noémie Sablonvaart",
  unit: "Projects unit",
  teamId: "team-projects",
  role: "partner"
};
export const SAMPLE_MEMBERS = [
  {
    id: "member-sample-ilse",
    name: "Ilse Brakelmeers",
    unit: "Projects unit",
    teamId: "team-projects",
    role: "member"
  },
  {
    id: "member-sample-victor",
    name: "Victor Oudenlys",
    unit: "Life Sciences",
    teamId: "team-life-sciences",
    role: "member"
  },
  { id: "member-sample-anouk", name: "Anouk Terlamen", unit: "Finance unit", teamId: "team-finance", role: "member" }
];

export const entityRows = () => [row("entity", { id: ENTITY_ID, name: "Belgium", sample: true })];

export const teamRow = ({ id, name, partnerId = null }: { id: string; name: string; partnerId?: string | null }) =>
  row("team", { id, name, entityId: ENTITY_ID, partnerId, sample: true });

/** A preference row with the default weekly target of 5 interviews. */
export function preferenceRow(
  member: SeedMember,
  { interviews = 5, signature = null }: { interviews?: number; signature?: string | null } = {}
) {
  return row("preference", {
    id: `pref-${member.id}`,
    memberId: member.id,
    signature: signature ?? `${member.name}, Business Manager`,
    language: "en",
    sendingHours: { from: "09:00", to: "18:00" },
    weeklyTargets: { interviews },
    alerts: Object.fromEntries(ALERT_KINDS.map(k => [k, true])),
    quietHours: null,
    sample: true
  });
}

export function onboardingRows(member: SeedMember, status: string = "done") {
  return [1, 2, 3].map(step =>
    row("onboarding-step", { id: `onb-${member.id}-${step}`, memberId: member.id, step, status, sample: true })
  );
}

/**
 * Every row of one member: member, membership; and unless told otherwise preference, onboarding and the
 * three connected accounts.
 */
export function memberRows(
  now: Moment,
  member: SeedMember,
  {
    nexusIdentity = member.id,
    preference = {},
    onboarding = "done",
    connections = "connected"
  }: {
    nexusIdentity?: string;
    preference?: { interviews?: number; signature?: string | null } | false;
    onboarding?: string | false;
    connections?: Parameters<typeof connectionsOf>[2] | false;
  } = {}
) {
  const out = [
    row("member", { id: member.id, nexusIdentity, name: member.name, unit: member.unit, sample: true }),
    row("membership", {
      id: `mem-${member.id}`,
      memberId: member.id,
      teamId: member.teamId,
      role: member.role,
      effectiveFrom: "2026-09-01",
      sample: true
    })
  ];
  if (preference) out.push(preferenceRow(member, preference));
  if (onboarding) out.push(...onboardingRows(member, onboarding));
  if (connections) out.push(...connectionsOf(now, member.id, connections));
  return out;
}

/** The sample firm: entity, three unit teams, sample partner and members. */
export function sampleFirm(now: Moment) {
  return [
    ...entityRows(),
    ...UNIT_TEAMS.map(t => teamRow({ ...t, partnerId: t.id === SAMPLE_PARTNER.teamId ? SAMPLE_PARTNER.id : null })),
    ...[SAMPLE_PARTNER, ...SAMPLE_MEMBERS].flatMap(b => memberRows(now, b, { nexusIdentity: `sample-${b.id}` }))
  ];
}
