/* The documents of app_state the scheduled jobs read and write, by their key (docs.ts readDoc and updateDoc). Types only.
   Each holds what the jobs read of it; the page or the job that writes it keeps more. */
import type { Need, Person, Position } from "../../../src/screen-types.ts";
import type { CritSpec } from "../../../src/screen-types-answers.ts";
import type { personOf } from "../found/people-connector.ts";
import type { MessagingInput } from "../../connectors/contracts/messaging.ts";
import type { StepRecord } from "./when.ts";

/** A document as a page's store saves it: its version and the document. */
export type Envelope<T> = { v?: number | string; d: T };
/** A document in its envelope, or bare. */
export type Stored<T> = T | Envelope<T>;

/** Why something is held or refused, in words a person reads: several words, so never empty. */
export type Why = `${string} ${string}`;

/* ---------- x.sequences ---------- */
/** One timed step of a sequence (screen-sequences.ts Step). */
export type SequenceStep = { ch: string; d?: number | string; b?: string; subj?: string; cond?: boolean | string };
/** A sequence of the list (screen-sequences.ts Seq); owner: the user id the state route binds. */
export type Sequence = {
  id: string;
  name: string;
  state?: string;
  steps: SequenceStep[];
  rules?: boolean[];
  owner?: string | null;
  need?: number | null;
  needId?: string | null;
  sent?: number;
};
/** The record of one step: a claim, a send, a dry run, or a campaign's step. */
export type SentStep = StepRecord & {
  ch: string;
  on: string;
  failed?: string;
  channel?: string;
  to?: string;
  account?: string;
  guessed?: boolean;
};
/** A campaign's refusal of a person, kept with what it was asked from. */
export type Refusal = { why: Why; at: string; of: string; again?: boolean };
/** One person's run of a sequence. */
export type PersonRun = {
  steps: { [step: number]: SentStep };
  stopped?: boolean | string;
  accepted?: boolean;
  wait?: string;
  /** why the next step waits: the job's words, or the sentence of a connector's not-yet */
  held?: Why;
  /** the person's place in the campaign */
  enrolment?: string | null;
  to?: string;
  joinedOn?: string;
  refused?: Refusal;
};
type Role = Omit<MessagingInput<"ensureRole">, "key">;
type Campaign = Omit<MessagingInput<"startCampaign">, "key" | "metadata">;
/** The campaign of a sequence at the messaging service, on the sequence's own record. */
export type CampaignRecord = {
  campaign?: string;
  status?: string;
  owner?: string;
  account?: string;
  ownerName?: string | null;
  by?: string | null;
  client?: string;
  role?: string;
  /** the days and hours the service was last told, as JSON */
  schedule?: string;
  /** none of a person's own fields */
  steps?: undefined;
  enrolment?: undefined;
  pendingRole?: { key: string; input: Role } | null;
  pendingCampaign?: { key: string; input: Campaign; owner: string; ownerName: string | null } | null;
} & ({ unsafe?: false; held?: Why } | { unsafe: true; held: Why });
/** A sequence's records: each person's run by their id, and its campaign's (sequence-campaigns.ts CAMPAIGN). */
export type SequenceRuns = { [person: string]: PersonRun } & { "@campaign"?: CampaignRecord };
export type SequencesDoc = {
  list: Sequence[];
  enrolled: { [sequence: string]: string[] };
  runs: { [sequence: string]: SequenceRuns };
};

/* ---------- the people and the needs ---------- */
/** A person as the jobs read one. twice, removed: marks of peopleOf (sequences.ts), never stored. */
export type JobPerson = Partial<
  Pick<Person, "name" | "short" | "firstName" | "linkedin" | "email" | "contact" | "stage" | "xf">
> & {
  id?: string | number | null;
  positions?: Partial<Position>[];
  emails?: (string | { address?: string })[];
  handle?: string | null;
  linkedin_url?: string | null;
  url?: string | null;
  twice?: boolean;
  removed?: boolean;
};
export type FoundDoc = { [person: string]: { person?: JobPerson } };
export type PeoplePageDoc = { added?: JobPerson[]; removed?: { [person: string]: unknown } };
export type JobNeed = Partial<
  Pick<Need, "uid" | "need" | "client" | "state" | "boId" | "jobText" | "closes" | "seed" | "cr">
>;
export type TeamDoc = { rules?: { lim?: { [channel: string]: number } } };

/* ---------- x.searches ---------- */
/** When a search runs again (the screen's Sched, by what it repeats). */
export type Schedule = (
  | { rep: "once"; at: string; date?: string }
  | { rep: "hour" | "day"; at: string; n: number; only?: number[] }
  | { rep: "week"; at: string; n: number; days: number[] }
  | { rep: "month"; at: string; n: number; dom: number }
) & { first?: string; until?: "close" };
/** A value of a search's field: its text, or a record that names it. */
export type SearchValue = string | { label?: string; value?: string; name?: string };
/** A search of the list (the screen's Search), with what its last scheduled run wrote. */
export type StoredSearch = {
  id?: string;
  name?: string;
  need?: number | string | null;
  src?: string;
  f?: Schedule | null;
  /** what "Run now" sends for it */
  ask?: { [field: string]: unknown };
  paused?: boolean;
  archived?: boolean;
  /** when it was made */
  at?: string;
  ranAt?: string;
  state?: string;
  ids?: string[];
  run?: { id?: string; people?: ReturnType<typeof personOf>[] } | null;
  fields?: { [field: string]: { inc?: SearchValue[] } | undefined };
  criteria?: { [list: string]: SearchValue[] | undefined };
};

/* ---------- x.connections, one row per person ---------- */
export type OwnAccount = { state: string; paused?: boolean; reason?: string; downAt?: string };
export type CheckLine = {
  at: string;
  id: string;
  kind: string;
  name: string | null;
  ev: string;
  ok?: boolean;
  reason?: string;
};
export type ConnectionsDoc = { accounts?: { [id: string]: OwnAccount }; log?: CheckLine[] };

/* ---------- the jobs' own rows ---------- */
/** A reply that was left out, and why. */
export type LeftReply = { id: string; at: string; threadId: string | null; accountId: string | null; why: string };
/** Where the messaging events were read up to. */
export type EventsCursor = {
  after: string | null;
  at: string;
  tries?: { [event: string]: number };
  left?: LeftReply[];
};
/** The pages of a scheduled search: where the next run goes on. */
export type SearchChain = { search?: string | null; of?: string; next?: string | null; held?: string[] };

/** Every document, by its key. */
export type StoredDocs = {
  "x.sequences": Stored<SequencesDoc>;
  "x.needs": Stored<JobNeed[]>;
  "x.spec": Stored<CritSpec>;
  "x.team": Stored<TeamDoc>;
  "x.found": Stored<FoundDoc>;
  [found: `x.found.${number}`]: Stored<FoundDoc>;
  data: Stored<{ people?: JobPerson[] }>;
  "ui.people": Stored<PeoplePageDoc>;
  "x.searches": Stored<StoredSearch[]>;
  [own: `own/${string}/x.connections`]: Stored<ConnectionsDoc>;
  "@server/messaging-events": EventsCursor;
  "@server/install": { id: string };
  [run: `@server/people-run.${string}`]: { ids?: string[] };
  [chain: `@server/search-chain.${string}`]: SearchChain;
};
