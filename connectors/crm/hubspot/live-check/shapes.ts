#!/usr/bin/env node
/* The live check of the HubSpot connector, run by the person who holds the key:
     read -rs MOONSHINE_KEY_CRM_HUBSPOT; export MOONSHINE_KEY_CRM_HUBSPOT
     node connectors/crm/hubspot/live-check/shapes.ts
   Without a key it calls nothing and says so.

   Its output is made to be pasted to someone else, so it holds shapes and never a value: for each read the method, the
   address with every id as "…", the status, and the names of the fields with their types. A name that could itself be a
   value (an address, a number, a sentence) is not printed either, and a line that holds the key is dropped.

   It asks through the connector itself, so what is tried is what the copy sends. It writes nothing: a call that is
   neither a GET nor one of the POST that read (a search, a batch of records) is not sent. */

import { pathToFileURL } from "node:url";
import { z } from "zod";
import type { Env } from "../../../../server/connectors/contracts/_shapes.ts";
import { codeOf } from "../../../../server/connectors/errors.ts";
import { createHubspot } from "../index.ts";

type Fetch = NonNullable<NonNullable<Parameters<typeof createHubspot>[0]>["fetch"]>;

const KEY_NAME = "MOONSHINE_KEY_CRM_HUBSPOT";
const PAGE = 5; /* enough records to meet a deal with a company and a contact with a note */
const FIELDS_MAX = 80;

/* The parts of an address that are no id. Any other part is printed as "…". */
const ADDRESS_WORDS = new Set(
  "crm objects owners pipelines account-info details contacts companies deals 0-3 notes search batch read stages lists memberships".split(
    " "
  )
);
const addressOf = (path: string) =>
  path
    .split("/")
    .map(part => (part === "" || ADDRESS_WORDS.has(part) || /^\d{4}-\d{2}$/.test(part) ? part : "…"))
    .join("/");

/** A field's name, or "…" for one that could be a value: only letters, digits, "_" and "-", and no plain number. */
const nameOf = (name: string) => (/^[A-Za-z0-9_-]{1,40}$/.test(name) && !/^\d+$/.test(name) ? name : "…");

/** What the values at one place of a body have in common: their types, their fields, the shape of their items. */
type Shape = { types: Set<string>; fields: Map<string, Shape>; items: Shape | null };
const emptyShape = (): Shape => ({ types: new Set(), fields: new Map(), items: null });

function addTo(shape: Shape, value: z.infer<ReturnType<typeof z.json>>) {
  if (Array.isArray(value)) {
    shape.items ??= emptyShape();
    for (const item of value) addTo(shape.items, item);
  } else if (typeof value === "object" && value !== null) {
    shape.types.add("object");
    for (const [name, inner] of Object.entries(value).slice(0, FIELDS_MAX)) {
      const field = shape.fields.get(nameOf(name)) ?? emptyShape();
      shape.fields.set(nameOf(name), field);
      addTo(field, inner);
    }
  } else shape.types.add(value === null ? "empty" : typeof value === "string" ? "text" : typeof value);
}

function wordsOf(shape: Shape): string {
  const words = [...shape.types].filter(type => type !== "object");
  if (shape.types.has("object")) {
    const fields = [...shape.fields].map(([name, field]) => `${name}: ${wordsOf(field)}`);
    words.push(fields.length ? `{ ${fields.join(", ")} }` : "{}");
  }
  if (shape.items) words.push(`[${wordsOf(shape.items)}]`);
  return words.join(" or ");
}

/** The words HubSpot gives an error in capitals, and the names of the headers about its limits. */
function refusalWords(body: unknown, headers: Headers | undefined) {
  const parts: string[] = [];
  const word = z.string().regex(/^[A-Z_]{1,40}$/);
  const told = z.object({ category: word.optional().catch(undefined), errorType: word.optional().catch(undefined) });
  const { category, errorType } = told.safeParse(body).data ?? {};
  if (category) parts.push(`category ${category}`);
  if (errorType) parts.push(`errorType ${errorType}`);
  const limits = [...(headers?.keys() ?? [])].filter(name => /ratelimit|rate-limit|^retry-after$/i.test(name)).sort();
  if (limits.length) parts.push(`headers: ${limits.join(", ")}`);
  return parts.map(part => `; ${part}`).join("");
}

export async function checkShapes({
  env = process.env,
  fetch = globalThis.fetch,
  say = () => {}
}: {
  env?: Env;
  fetch?: Fetch;
  say?: (line: string) => void;
} = {}): Promise<{ ran: boolean }> {
  const key = env[KEY_NAME]?.trim();
  if (!key) {
    say(`not run: the live check needs a key in ${KEY_NAME}; nothing was called`);
    return { ran: false };
  }

  const printed: Set<string> = new Set();
  const tell = (line: string) => {
    if (printed.has(line)) return;
    printed.add(line);
    say(line.includes(key) ? "a line was left out: it held the key" : line);
  };

  let stopped = false; /* a wrong key or a limit: asking on would tell nothing more */
  let notesAsked = false;
  const watched: Fetch = async (address, init) => {
    const { pathname } = new URL(address);
    const method = init.method ?? "GET";
    if (method !== "GET" && !(method === "POST" && /\/(search|batch\/read)$/.test(pathname)))
      throw new Error("the live check only reads");
    if (stopped) throw new Error("the live check has stopped");
    if (pathname.endsWith("/notes/batch/read")) notesAsked = true;
    const start = `${method} ${addressOf(pathname)}`;
    let res: Awaited<ReturnType<Fetch>>;
    try {
      res = await fetch(address, init);
    } catch (e) {
      tell(`${start} no answer`);
      throw e;
    }
    stopped = res.status === 401 || res.status === 429;
    const body = z.json().safeParse(await res.json().catch(() => undefined));
    if (!body.success) tell(`${start} ${res.status} a body that is not JSON`);
    else {
      const shape = emptyShape();
      addTo(shape, body.data);
      const refusal = res.status >= 200 && res.status < 300 ? "" : refusalWords(body.data, res.headers);
      tell(`${start} ${res.status} ${wordsOf(shape)}${refusal}`);
    }
    return { status: res.status, headers: res.headers, json: async () => body.data };
  };

  /** One question to the connector: its answer, or null once the reason was told in a word. */
  async function ask<T>(what: string, question: () => Promise<T>): Promise<T | null> {
    if (stopped) return null;
    try {
      return await question();
    } catch (e) {
      tell(`${what}: failed, ${codeOf(e) ?? "for another reason"}`);
      return null;
    }
  }

  const c = createHubspot({ key, own: { page_size: PAGE }, fetch: watched });
  const answer = await c.connect.test({});
  tell(
    answer.state === "connected"
      ? `the connection test: connected${answer.account ? ", the account has a name or a number" : ", no name came"}${answer.testAccount ? ", a test account" : ""}`
      : `the connection test: failed, ${answer.code}${answer.missing ? `, missing ${answer.missing.join(", ")}` : ""}`
  );

  const people = (await ask("the people", () => c.listPeople({})))?.items ?? [];
  if (people.length)
    tell(`a contact says whether they opted out of e-mail: ${people.some(p => p.noEmail !== null) ? "yes" : "no"}`);
  await ask("a search", () => c.listPeople({ query: "a" }));
  for (const p of people) if (!notesAsked) await ask("a person", () => c.getPerson({ id: p.id }));
  if (!notesAsked && !stopped) tell("the notes: not asked, none of the first contacts has one");
  const lists = await ask("the lists", () => c.groups());
  if (lists) tell(`the lists say how many they hold: ${lists.some(l => l.people !== null) ? "yes" : "no"}`);
  const list = lists?.find(l => l.people) ?? lists?.[0];
  if (list) await ask("the people of a list", () => c.listPeople({ group: list.id }));
  await ask("the clients", () => c.listClients({}));
  const needs = (await ask("the needs", () => c.listNeeds({ state: "all" })))?.items ?? [];
  if (needs.length) {
    const linked = needs.find(n => n.client);
    tell(`a need has its client: ${linked ? "yes" : "no"}`);
    await ask("a need", () => c.getNeed({ id: (linked ?? needs[0]).id }));
  } else if (!stopped) tell("a need: not asked, none was read");
  /* The reference page of HubSpot writes the deals by their number, its guide by their name. */
  const byNumber = createHubspot({ key, own: { page_size: PAGE, object_need: "0-3" }, fetch: watched });
  await ask("the needs by their number", () => byNumber.listNeeds({ state: "all" }));
  return { ran: true };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await checkShapes({ say: line => console.log(line) });
