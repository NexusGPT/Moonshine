/* What the CRM copy answers about one client, and what the app keeps beside it. */
import type { App, Need, Needs } from "../../../../src/screen-types.ts";

export type ClientFound = Awaited<
  ReturnType<typeof import("../../../../server/app/crm-copy/read/client.ts").readClient>
> & { syncedAt?: string | null; available?: true; reason?: undefined };
/** no client: why, or the clients that carry the name */
export type ClientMissing = {
  client?: undefined;
  available?: boolean;
  empty?: boolean;
  unnamed?: boolean;
  reason?: string;
  matches?: { id: string; name: string; town: string | null }[];
};
export type ClientAnswer = ClientFound | ClientMissing;
export type Request = ClientFound["needs"][number];
export type Contact = ClientFound["contacts"][number];
export type Team = ClientFound["teams"][number];
export type Action = ClientFound["activity"]["rows"][number];
export type Proposal = ClientFound["proposals"]["rows"][number];
export type Relationship = NonNullable<ClientFound["client"]["relationship"]>;
export type Outcomes = { [outcome: string]: number };

/** a client with what the app holds of it: its needs here */
export type Visit = { K: App; X: Needs; rec: ClientFound; name: string; needs: Need[] };

/** what a person keeps of a client here: who decides, notes, files */
export type ClientDoc = {
  decides: { [contactId: string]: boolean };
  notes: Note[];
  files: DocFile[];
};
export type Note = {
  id: string;
  title?: string;
  text: string;
  at: string;
  by?: string;
  who?: string;
  uid?: string | null;
};
export type DocFile = { id: string; name: string; mime: string; size: number; at: string; n?: number; by?: string };

/** a conversation of the Inbox about a need of the client */
export type Talk = {
  id: string;
  name: string;
  need: Need | undefined;
  wait: boolean;
  mine: boolean;
  unread: boolean;
  closed: boolean;
  channel: string;
  time: string;
  last: string;
  lastBy: string;
};
