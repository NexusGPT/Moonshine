/* Who among the people of an installation is invented, for the clearing of the sample (clear-sample.ts): what is wrong here deletes a
   real person for good, so each is known by two facts, and a doubt keeps them.

     the seed's ten people     the id "sample-<n>" the seed gave them; another name under that id keeps the person
     found by the sample search   the id "roster-<n>" of sample/roster.json, and that id's name there: a real service may number its people the
                               same way. An id whose name nobody wrote down is not enough
     of the sample CRM         their line of the copy names the sample connector. A person of the page a recruiter made one with such a
                               line is real: the line is theirs, and stays named

   A field named "sample" proves nothing: a CRM may have one of its own. */

import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ROOT } from "../../../settings/load.ts";
import type { Docs, Found } from "./clear-sample.ts";

const people = z.array(z.object({ id: z.string(), name: z.string() }));
const json = (file: string): unknown => JSON.parse(readFileSync(path.join(ROOT, "sample", file), "utf8"));
type Invented = { seeded: Map<string, string>; roster: Map<string, string> };
let invented: Invented | null = null;
/** The invented people of the files of sample/, by id: their names. */
function inventedPeople(): Invented {
  const byId = (list: z.output<typeof people>) => new Map(list.map(p => [p.id, p.name]));
  invented ??= {
    seeded: byId(z.object({ d: z.object({ people }) }).parse(json("state/data.json")).d.people),
    roster: byId(z.object({ people }).parse(json("roster.json")).people)
  };
  return invented;
}
/** The ids the sample's people have in the documents of people found by a search. */
export const inventedIds = () =>
  [...inventedPeople().seeded.keys(), ...inventedPeople().roster.keys()].flatMap(spelled);
/** The page writes a person found by a search with or without this mark. */
const spelled = (id: string) => [id, `pdl-${id}`];
/** The id a document names a person by: "id:<id>", "bo:<key of the copy>", or the id alone. */
const idOf = (who: unknown) =>
  String(who)
    .replace(/^(id|bo):/, "")
    .replace(/^pdl-/, "");

const named = z.object({ id: z.union([z.string(), z.number()]), name: z.string().trim().min(1) });
const recorded = z.object({ person: z.object({ name: z.string().trim().min(1) }) });

/** Whether a person a document names is invented. `lines`: the keys of the sample CRM's people in the copy. */
export function sampleAmong(docs: Docs, found: Found = {}, lines: Iterable<string> = []): (who: unknown) => boolean {
  const { seeded, roster } = inventedPeople();
  const names = new Map<string, Set<string>>();
  const note = (id: unknown, name: string) => names.set(idOf(id), (names.get(idOf(id)) ?? new Set()).add(name));
  const page = docs.data?.people ?? [];
  const listed = (docs["x.searches"] ?? []).flatMap(s => [...(s.pdlPeople ?? []), ...(s.run?.people ?? [])]);
  for (const p of [...page, ...listed]) {
    const { data } = named.safeParse(p);
    if (data) note(data.id, data.name);
  }
  for (const [id, record] of Object.values(found).flatMap(d => Object.entries(d))) {
    const { data } = recorded.safeParse(record);
    if (data) note(id, data.person.name);
  }
  const isInvented = (id: string) => {
    const name = seeded.get(id) ?? roster.get(id),
      said = [...(names.get(id) ?? [])];
    return name !== undefined && said.every(n => n === name) && (seeded.has(id) || said.length > 0);
  };
  const copied = new Set(lines);
  for (const p of page) {
    const line = p?.bo?.id;
    if (line != null && String(p?.id) !== String(line) && !isInvented(idOf(p?.id))) copied.delete(String(line));
  }
  return who => who != null && (copied.has(idOf(who)) || isInvented(idOf(who)));
}
