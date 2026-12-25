/* The arguments the action routes hand to a use case. Types only: no code. */
import type { z } from "zod";
import type { TEAM_LANE_ACTIONS } from "../../../src/contracts/screens/api-team.ts";
import type { Member, Team } from "../../../src/contracts/types.ts";
import type { Queryable } from "../db/database.ts";
import type { Person } from "../identity/person.ts";

/** The signed-in person of a request that passed requireRole: their member row, team and role are there (a role is read from a membership with its team). */
export type Me = Person & { member: Member; team: Team; role: "member" | "partner" };

/** The parsed input of an action of the team lane. */
export type TeamLaneInput<N extends keyof typeof TEAM_LANE_ACTIONS> = z.output<(typeof TEAM_LANE_ACTIONS)[N]["input"]>;

/** What a team action receives (routes/team/_action.ts): the transaction, the caller, the input and the moment. */
export type TeamArgs<I> = { tx: Queryable; me: Me; input: I; at: string };

/** What a use case hands the stream: the person's id and one event of the contract (stream/hub.ts publish). */
export type Publish = (personId: string, event: { event: string; payload: object }) => unknown;
