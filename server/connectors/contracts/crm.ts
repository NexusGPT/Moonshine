/* The CRM contract: five functions (listNeeds, getNeed, listPeople, getPerson, listClients) and four optional
   functions, views() with viewPeople(), groups(), and writeCandidate(). Guide: docs/connectors/crm.md.
   views() is the CRM's saved views of its people ({ id, label }); viewPeople({ id, after? }) a page of the people of one
   view, in the person shape of listPeople. A connector without them offers no view: the People page shows its own only.
   groups() is what an agency can copy instead of everybody: listPeople({ group }) then answers the people of one.
   writeCandidate is the CRM's write: a connector that has it can write; a connector without it only reads. */

import { z } from "zod";
import { contract, id, maybeText, isoDay, isoTime, page } from "./_shapes.ts";

export const need = z
  .object({
    id,
    title: z.string().min(1),
    client: z.object({ id, name: z.string() }).strict().nullable(),
    state: z.enum(["open", "won", "lost", "closed"]),
    openedOn: isoDay.nullable(),
    owner: maybeText,
    description: maybeText
  })
  .strict();

export const person = z
  .object({
    id,
    name: z.string().min(1),
    headline: maybeText,
    email: maybeText,
    location: maybeText,
    skills: z.array(z.string()),
    positions: z.array(
      z.object({ title: z.string(), company: maybeText, from: isoDay.nullable(), to: isoDay.nullable() }).strict()
    ),
    history: z.array(z.object({ at: isoTime, kind: z.string(), text: z.string() }).strict()),
    /** They opted out of e-mail; left out, or null, when the CRM does not say. It is not "do not contact". */
    noEmail: z.boolean().nullable().optional(),
    /** They asked not to be called; the same. */
    noCalls: z.boolean().nullable().optional()
  })
  .strict();

export const view = z.object({ id, label: z.string().min(1) }).strict();

/** A group of people of the CRM, with how many it holds; null when the CRM does not say. */
export const group = z.object({ id, label: z.string().min(1), people: z.number().int().min(0).nullable() }).strict();

export const client = z.object({ id, name: z.string().min(1), site: maybeText, own: z.boolean() }).strict();

const spec = contract({
  kind: "crm",
  functions: {
    listNeeds: {
      required: true,
      input: z.object({ state: z.enum(["open", "all"]).optional(), after: z.string().optional() }).strict(),
      output: page(need),
      example: { state: "open" },
      words: "the needs of the CRM, a page at a time (after: the next of the page before)"
    },
    getNeed: {
      required: true,
      input: z.object({ id }).strict(),
      output: need,
      from: "listNeeds",
      example: async (c: Lists) => ({ id: (await c.listNeeds({ state: "all" })).items[0].id }),
      missing: { id: "no-such-need" },
      words: "one need by its id; an unknown id throws ConnectorError not-found"
    },
    listPeople: {
      required: true,
      input: z.object({ query: z.string().optional(), group: id.optional(), after: z.string().optional() }).strict(),
      output: page(person),
      example: {},
      words:
        "the people of the CRM, a page at a time; query filters by name; group, only with groups(): the people of one group, and a group that is gone throws ConnectorError not-found"
    },
    getPerson: {
      required: true,
      input: z.object({ id }).strict(),
      output: person,
      from: "listPeople",
      example: async (c: Lists) => ({ id: (await c.listPeople({})).items[0].id }),
      missing: { id: "no-such-person" },
      words: "one person by id, with the history of the CRM; an unknown id throws ConnectorError not-found"
    },
    listClients: {
      required: true,
      input: z.object({ after: z.string().optional() }).strict(),
      output: page(client),
      example: {},
      words: "the clients of the CRM; own: the client is the agency's own"
    },
    views: {
      required: false,
      input: z.object({}).strict(),
      output: z.array(view),
      example: {},
      words:
        "optional: the saved views of the CRM the People page offers as tabs; a connector without views() offers none"
    },
    viewPeople: {
      required: false,
      input: z.object({ id, after: z.string().optional() }).strict(),
      output: page(person),
      from: "views",
      example: async (c: Lists) => {
        if (typeof c.views !== "function") throw new Error("viewPeople() comes with views(), which is missing");
        const list = await c.views({});
        if (!Array.isArray(list) || !list.length) throw new Error("views() answered no view to ask viewPeople() for");
        return { id: list[0].id };
      },
      missing: { id: "no-such-view" },
      words:
        "optional, with views(): the people of one view, a page at a time (after: the next of the page before); an unknown view id throws ConnectorError not-found"
    },
    groups: {
      required: false,
      input: z.object({}).strict(),
      output: z.array(group),
      example: {},
      words: "optional: the groups of people the agency can copy instead of everybody"
    },
    writeCandidate: {
      required: false,
      input: z
        .object({
          personId: id,
          name: z.string().trim().min(1).max(200),
          fields: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/i), z.string().max(500))
        })
        .strict(),
      output: z.object({ crmId: id, created: z.boolean() }).strict(),
      example: { personId: "invented-person-1", name: "Invented Person", fields: { title: "Invented title" } },
      words:
        "optional: writes one candidate record for a person of Moonshine; created false when the CRM already holds that person (crmId is then the record held). getPerson({ id: crmId }) reads it back"
    }
  }
});
export default spec;

export type Need = z.infer<typeof need>;
export type Person = z.infer<typeof person>;
export type View = z.infer<typeof view>;
export type Group = z.infer<typeof group>;
export type Client = z.infer<typeof client>;
/** What an example is built from: the lists of the connector the contract runs on. */
export type Lists = {
  listNeeds: (input: { state: "all" }) => Promise<{ items: { id: string }[] }>;
  listPeople: (input: Record<string, never>) => Promise<{ items: { id: string }[] }>;
  views?: (input: Record<string, never>) => Promise<{ id: string }[]>;
};

export type CrmConnector = import("./_shapes.ts").ConnectorOf<typeof spec>;
