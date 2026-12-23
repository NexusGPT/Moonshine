/* Who holds a conversation of the Inbox and who wrote in it: the members of the team by their member id. */
import type { Member } from "../../../src/screen-types.ts";
import { initials } from "./person-notes.ts";
import type { TeamRead } from "./team-list.ts";

/** A member of the team: their member id, or in the sample their place in K.T.members. */
export type Who = number | string;
export type Team = [Who, Member][];

/** The reader's colleagues with an account, from the Team screen's own read; none when it does not answer. */
export async function colleagues(me: Who): Promise<Team> {
  try {
    const r = await fetch("/api/screens/team"),
      j: { data?: TeamRead } | null = r.ok ? await r.json() : null;
    return (j?.data?.members || [])
      .filter(m => m.access === "active" && m.memberId !== me)
      .map(m => [m.memberId, { n: m.name, i: initials(m.name) }]);
  } catch (e) {
    console.info("[app inbox] the team: " + ((e instanceof Error && e.message) || e));
    return [];
  }
}

/* An older page stored the place 0 for its own writer, whoever that was: it may be the reader or anyone else. */
const LOOSE = ["Someone on your team", "A colleague"];
/** A member's name; one who is not in the team read (or left it) is "A colleague". */
export const nameIn = (team: Team, who: Who | null | undefined) =>
  team.find(([id]) => id === who)?.[1].n || LOOSE[who === 0 ? 0 : 1];
export const firstName = (name: string) => (LOOSE.includes(name) ? name : name.trim().split(/\s+/)[0]);
