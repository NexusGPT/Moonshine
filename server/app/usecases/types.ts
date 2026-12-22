/* The arguments the action routes hand to a use case. Types only: no code. A use case's file names the ones it uses in a
   JSDoc import of "../types.ts". */
import type { z } from "zod";
import type { ACTIONS } from "../../../src/contracts/index.mjs";
import type { TEAM_LANE_ACTIONS } from "../../../src/contracts/screens/api-team.mjs";
import type { Member, Team } from "../../../src/contracts/types.ts";
import type { Database, Queryable } from "../db/database.mjs";
import type { Person } from "../identity/person.mjs";

/** The signed-in person of a request that passed requireRole: their member row, team and role are there (a role is read from a membership with its team). */
export type Me = Person & { member: Member; team: Team; role: "member" | "partner" };

/** The parsed input of a contract action, by its name. */
export type ActionInput<N extends keyof typeof ACTIONS> = z.output<(typeof ACTIONS)[N]["input"]>;
/** The parsed input of an action of the team lane. */
export type TeamLaneInput<N extends keyof typeof TEAM_LANE_ACTIONS> = z.output<(typeof TEAM_LANE_ACTIONS)[N]["input"]>;

/** What a team action receives (routes/team/_action.mjs): the transaction, the caller, the input and the moment. */
export type TeamArgs<I> = { tx: Queryable; me: Me; input: I; at: string };
/** What a pipeline, dashboard or need action receives: the database, the caller, the input and the moment. */
export type DbArgs<I> = { db: Database; me: Me; input: I; now: string };

/** The payload (the `data`) of a screen's read schema: what a read use case answers. */
export type Payload<S extends z.ZodType<{ data: unknown }>> = z.output<S>["data"];

/** The CRM port a use case writes to and reads from (createCrmPort of the contracts). */
export type CrmPort = ReturnType<typeof import("../../../src/contracts/crm-connector.mjs").createCrmPort>;

/** What a use case hands the stream: the person's id and one event of the contract (stream/hub.mjs publish). */
export type Publish = (personId: string, event: { event?: string; payload?: unknown }) => unknown;

/** What a need action receives: the database, the caller's member id, the parsed input, the stream and the moment. */
export type NeedArgs<I> = { db: Database; memberId: string; input: I; publish?: Publish; now?: Date | string | number };
