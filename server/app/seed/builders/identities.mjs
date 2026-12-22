/* The test identities of journeys/fixtures/app/identities.json as Moonshine rows: one `member` row per
   in-group person with identity = the fixture id (the twin sign-in relies on it), their team
   and membership. The outsider gets no row. Teams: Team Harbour (partner Hélène) and Team Delta. */

/** @import { Moment } from "./time.mjs" */
import { row } from "../rows.mjs";
import { teamRow, memberRows } from "./org.mjs";
import { fixture } from "./fixtures.mjs";

export const TEAM_IDS = { "Team Harbour": "team-harbour", "Team Delta": "team-delta" };
const TEAM_UNIT = { "Team Harbour": "Projects unit", "Team Delta": "Life Sciences" };
export const LENA = "member-lena";
export const RUBEN = "member-ruben";
export const JORIS = "member-joris";
export const SASKIA = "member-saskia";
export const HELENE = "partner-helene";

/** The in-group people of the fixture, as { id, name, role, teamId, unit }. */
export function testPeople() {
  /** @type {{ people: { id: string, name: string, role: string, team: "Team Harbour" | "Team Delta", inGroup: boolean }[] }} */
  const file = fixture("identities.json");
  return file.people
    .filter(p => p.inGroup)
    .map(p => ({
      id: p.id,
      name: p.name,
      role: p.role,
      team: p.team,
      teamId: TEAM_IDS[p.team],
      unit: TEAM_UNIT[p.team]
    }));
}

export const nameOf = (/** @type {string} */ id) => {
  const person = testPeople().find(p => p.id === id);
  if (!person) throw new Error(`no test person ${id}`);
  return person.name;
};

/**
 * Teams, member rows, memberships, preferences, onboarding and accounts of the test identities.
 * `per` overrides the options of one identity (see memberRows in org.mjs).
 */
export function identities(
  /** @type {Moment} */ now,
  /** @type {{ [identity: string]: Parameters<typeof memberRows>[2] | undefined }} */ per = {}
) {
  const people = testPeople();
  const partnerOf = (/** @type {string} */ team) =>
    people.find(p => p.team === team && p.role === "partner")?.id ?? null;
  return [
    ...Object.entries(TEAM_IDS).map(([name, id]) => teamRow({ id, name, partnerId: partnerOf(name) })),
    ...people.flatMap(p => memberRows(now, p, { nexusIdentity: p.id, ...(per[p.id] ?? {}) }))
  ];
}

/** Industries of the identities (J12 reads a member's industries). */
export function industries() {
  return [
    row("member-industry", {
      id: "ind-lena-energy",
      memberId: LENA,
      industry: "Energy",
      focus: "Contract management",
      sample: true
    }),
    row("member-industry", { id: "ind-ruben-rail", memberId: RUBEN, industry: "Rail", focus: null, sample: true }),
    row("member-industry", { id: "ind-joris-pharma", memberId: JORIS, industry: "Pharma", focus: null, sample: true })
  ];
}
