/* The invented files of the sample CRM, read once per connector and joined into the contract's shapes.
   data/clients.json (clients, their contacts and requests), data/people.json (the CRM's part of each person),
   data/positionings.json, data/actions.json, and sample/roster.json (the 10 invented people: id, name, headline,
   e-mail, place). A file that does not read throws ConnectorError "unavailable"; nothing is written back. */

import { readFileSync } from "node:fs";
import path from "node:path";
import { ConnectorError, messageOf } from "../../../server/connectors/errors.ts";

export type Need = import("../../../server/connectors/contracts/crm.ts").Need;
/** A person of sample/roster.json. */
export type RosterPerson = { id: string; name: string; headline?: string; email?: string; location?: string };
/** The CRM's part of a person (data/people.json, by person id). */
export type OwnPart = {
  kind?: string;
  freeFrom?: string;
  skills?: string[];
  positions?: { title: string; company?: string; from?: string | null; to?: string | null }[];
};
/** A client with its requests (data/clients.json). */
export type ClientIn = {
  id: string;
  name: string;
  site?: string;
  own?: boolean;
  requests: {
    id: string;
    title: string;
    state: Need["state"];
    openedOn?: string;
    owner?: string;
    description?: string;
  }[];
};
export type Positioning = { personId: string; needId: string; at: string; state: string };
export type Action = { personId: string; at: string; kind: string; text: string };
/** One person of the sample CRM with what the CRM holds about them. */
export type Entry = ReturnType<typeof join>["people"][number];

const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));

export function readFiles({ dataDir, rosterFile }: { dataDir: string; rosterFile: string }) {
  let at = rosterFile;
  try {
    const roster = read(rosterFile).people;
    at = path.join(dataDir, "people.json");
    const own = read(at).people;
    at = path.join(dataDir, "clients.json");
    const clientsIn = read(at).clients;
    at = path.join(dataDir, "positionings.json");
    const positionings = read(at).positionings;
    at = path.join(dataDir, "actions.json");
    const actions = read(at).actions;
    return join({ roster, own, clientsIn, positionings, actions });
  } catch (e) {
    throw new ConnectorError(
      "unavailable",
      `the sample files did not read (${path.basename(at)}: ${messageOf(e).split("\n")[0]})`
    );
  }
}

function join({
  roster,
  own,
  clientsIn,
  positionings,
  actions
}: {
  roster: RosterPerson[];
  own: { [id: string]: OwnPart };
  clientsIn: ClientIn[];
  positionings: Positioning[];
  actions: Action[];
}) {
  const clients = clientsIn.map(c => ({ id: c.id, name: c.name, site: c.site ?? null, own: c.own === true }));
  const needs: (Need & { client: { id: string; name: string } })[] = clientsIn.flatMap(c =>
    c.requests.map(r => ({
      id: r.id,
      title: r.title,
      client: { id: c.id, name: c.name },
      state: r.state,
      openedOn: r.openedOn ?? null,
      owner: r.owner ?? null,
      description: r.description ?? null
    }))
  );
  const needById = new Map(needs.map(n => [n.id, n]));
  const people = roster.map(r => {
    const o = own[r.id] ?? {};
    return {
      person: {
        id: r.id,
        name: r.name,
        headline: r.headline ?? null,
        email: r.email ?? null,
        location: r.location ?? null,
        skills: o.skills ?? [],
        positions: (o.positions ?? []).map(p => ({
          title: p.title,
          company: p.company ?? null,
          from: p.from ?? null,
          to: p.to ?? null
        }))
      },
      kind: o.kind ?? "candidate",
      freeFrom: o.freeFrom ?? null,
      positionings: positionings
        .filter(p => p.personId === r.id)
        .map(p => ({ ...p, need: needById.get(p.needId) ?? null })),
      actions: actions.filter(a => a.personId === r.id)
    };
  });
  return { clients, needs, people };
}

const POSITIONING_WORDS: { [state: string]: string } = {
  proposed: "Proposed",
  interview: "In interview",
  placed: "Placed",
  refused: "Refused"
};

/** The CRM history of one person (positionings and actions), newest first. */
export function historyOf(entry: Entry) {
  const h = [
    ...entry.positionings.map(p => ({
      at: p.at,
      kind: "positioning",
      text: `${POSITIONING_WORDS[p.state] ?? p.state} on ${p.need ? `${p.need.title} (${p.need.client.name})` : p.needId}`
    })),
    ...entry.actions.map(a => ({ at: a.at, kind: a.kind, text: a.text }))
  ];
  return h.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
