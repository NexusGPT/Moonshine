/* The CRM contract: five functions (listNeeds, getNeed, listPeople, getPerson, listClients) and one optional
   function, views(). Guide: docs/connectors/crm.md. */

import { z } from "zod";
import { id, maybeText, isoDay, isoTime, page } from "./_shapes.mjs";

export const need = z.object({
  id,
  title: z.string().min(1),
  client: z.object({ id, name: z.string() }).strict().nullable(),
  state: z.enum(["open", "won", "lost", "closed"]),
  openedOn: isoDay.nullable(),
  owner: maybeText,
  description: maybeText,
}).strict();

export const person = z.object({
  id,
  name: z.string().min(1),
  headline: maybeText,
  email: maybeText,
  location: maybeText,
  skills: z.array(z.string()),
  positions: z.array(z.object({ title: z.string(), company: maybeText, from: isoDay.nullable(), to: isoDay.nullable() }).strict()),
  history: z.array(z.object({ at: isoTime, kind: z.string(), text: z.string() }).strict()),
}).strict();

export const client = z.object({ id, name: z.string().min(1), site: maybeText, own: z.boolean() }).strict();

export default {
  kind: "crm",
  functions: {
    listNeeds: {
      required: true,
      input: z.object({ state: z.enum(["open", "all"]).optional(), after: z.string().optional() }).strict(),
      output: page(need),
      example: { state: "open" },
      words: "the needs of the CRM, a page at a time (after: the next of the page before)",
    },
    getNeed: {
      required: true,
      input: z.object({ id }).strict(),
      output: need,
      from: "listNeeds",
      example: async (c) => ({ id: (await c.listNeeds({ state: "all" })).items[0].id }),
      missing: { id: "no-such-need" },
      words: "one need by its id; an unknown id throws ConnectorError not-found",
    },
    listPeople: {
      required: true,
      input: z.object({ query: z.string().optional(), after: z.string().optional() }).strict(),
      output: page(person),
      example: {},
      words: "the people of the CRM, a page at a time; query filters by name",
    },
    getPerson: {
      required: true,
      input: z.object({ id }).strict(),
      output: person,
      from: "listPeople",
      example: async (c) => ({ id: (await c.listPeople({})).items[0].id }),
      missing: { id: "no-such-person" },
      words: "one person by id, with the history of the CRM; an unknown id throws ConnectorError not-found",
    },
    listClients: {
      required: true,
      input: z.object({ after: z.string().optional() }).strict(),
      output: page(client),
      example: {},
      words: "the clients of the CRM; own: the client is the agency's own",
    },
    views: {
      required: false,
      input: z.object({}).strict(),
      output: z.array(z.object({ id, label: z.string().min(1) }).strict()),
      example: {},
      words: "optional: the saved views of the CRM the People page may offer",
    },
  },
};
