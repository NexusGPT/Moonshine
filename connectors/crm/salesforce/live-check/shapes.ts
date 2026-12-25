#!/usr/bin/env node
/* The live check of the Salesforce connector: what a real account answers, as shapes. It runs ONLY with a key in the
   environment, "<address>|<consumer key>|<consumer secret>":
     node connectors/crm/salesforce/live-check/shapes.ts          (MOONSHINE_KEY_CRM_SALESFORCE holds the key)
   Without one it calls nothing and says so. It runs the connector's own test, asks for the description of the person object, then
   reads one page of people as the copy does, so it makes about twelve calls, and it only reads: the token request and GETs, anything else is stopped here.

   What it prints can be pasted: for each call the method, the path, the status, the names and types of the fields and the
   error word. Never a value, an address, a key, a token or a sentence of Salesforce. Where the connector rests on a guide
   that is not Salesforce's, it says whether the guide was right:
     the error words of a refused token, and which of the two known sentences came with invalid_grant
     whether Organization may be read, and whether its edition is written "Developer Edition"
     which form of the address was typed, as the token request shows if it was turned into the right one
     whether the description of an object shows each field the copy reads, and the two it does without when they are hidden */

import { pathToFileURL } from "node:url";
import { z } from "zod";
import { createSalesforce, OBJECTS, OPTIONAL, tokenMarkOf } from "../index.ts";

type Fetch = NonNullable<NonNullable<Parameters<typeof createSalesforce>[0]>["fetch"]>;

const NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,79}$/;
const WORD_RE = /^[A-Za-z_]{1,60}$/;
/* the words looked for in a sentence that is not known: enough to correct the connector, and none can be a value */
const HINTS = [
  "user",
  "run as",
  "domain",
  "client",
  "secret",
  "credentials",
  "enabled",
  "inactive",
  "expired",
  "scope"
];
const ADDRESS_FORMS: [string, RegExp][] = [
  ["Lightning", /\.lightning\.force\.com(?![^/])/i],
  ["Setup", /\.my\.salesforce-setup\.com(?![^/])/i],
  ["my.salesforce.com", /\.my\.salesforce\.com(?![^/])/i]
];

const tokenError = z.object({ error: z.string(), error_description: z.string().optional() });
const restErrors = z.array(z.object({ errorCode: z.string() })).min(1);
const orgPage = z.object({ records: z.array(z.object({ Name: z.unknown(), OrganizationType: z.unknown() })).min(1) });
const described = z.object({
  fields: z.array(z.object({ name: z.string(), relationshipName: z.string().nullish() }))
});

const wordIn = (word: string) => (WORD_RE.test(word) ? word : "(not a plain word)");

/** The names and types of a value, never the value; a list is told by its length and its first item. */
export function shapeOf(value: unknown, depth = 0): string {
  if (value === null) return "empty";
  if (typeof value === "string") return "text";
  if (typeof value === "boolean") return "yes/no";
  if (Array.isArray(value)) return `list of ${value.length}${value.length ? ` ${shapeOf(value[0], depth + 1)}` : ""}`;
  if (typeof value !== "object") return typeof value;
  if (depth > 4) return "object";
  const parts = Object.entries(value).map(
    ([name, v]) => `${NAME_RE.test(name) ? name : "(other name)"}: ${shapeOf(v, depth + 1)}`
  );
  return `{ ${parts.join(", ")} }`;
}

/** The method and path of a call, without its host; a query is told by the object it reads. */
function callOf(url: string, method: string) {
  const u = new URL(url);
  const from = / FROM (\w+)/.exec(u.searchParams.get("q") ?? "")?.[1];
  return `${method} ${u.pathname}${from ? ` (query on ${from})` : ""}`;
}

/** The error of a body, in words that hold nothing of the account. */
function errorIn(status: number, body: unknown) {
  if (status < 400) return "";
  const rest = restErrors.safeParse(body);
  if (rest.success) return `; errorCode ${rest.data.map(e => wordIn(e.errorCode)).join(", ")}`;
  const token = tokenError.safeParse(body);
  if (!token.success) return "; no error word";
  const { error, error_description: sentence } = token.data;
  const mark = tokenMarkOf(status, body);
  const known =
    mark === "run-as"
      ? `known sentence "no client credentials user enabled"`
      : mark === "address"
        ? `known sentence "request not supported on this domain"`
        : sentence === undefined
          ? "no sentence"
          : `another sentence, holding: ${HINTS.filter(w => sentence.toLowerCase().includes(w)).join(", ") || "no word looked for"}`;
  return `; error ${wordIn(error)}, ${known}; marks: ${mark ?? "nothing"}`;
}

export async function checkShapes({
  env = process.env,
  fetch = globalThis.fetch,
  say = () => {}
}: {
  env?: import("../../../../server/connectors/contracts/_shapes.ts").Env;
  fetch?: Fetch;
  say?: (line: string) => void;
} = {}): Promise<{ ran: boolean }> {
  const key = env.MOONSHINE_KEY_CRM_SALESFORCE?.trim();
  if (!key) {
    say("not run: this check needs a key in MOONSHINE_KEY_CRM_SALESFORCE; nothing was called");
    return { ran: false };
  }
  const address = env.MOONSHINE_SALESFORCE_URL || null;
  const parts = key.split("|");
  const typed = (parts.length > 2 ? parts[0] : address) ?? "";
  say(`address typed: ${ADDRESS_FORMS.find(([, re]) => re.test(typed))?.[0] ?? "another"} form`);

  let session: { origin: string; authorization: string } | null = null;
  let organization = "not asked";
  /* the connector's own calls, told as they pass */
  const told: Fetch = async (url, init) => {
    const method = init.method ?? "GET";
    const call = callOf(url, method);
    if (method !== "GET" && !(method === "POST" && new URL(url).pathname === "/services/oauth2/token"))
      throw new Error("this check only reads");
    const authorization = new Headers(init.headers).get("authorization");
    if (authorization) session = { origin: new URL(url).origin, authorization };
    let res: Awaited<ReturnType<Fetch>>;
    try {
      res = await fetch(url, init);
    } catch {
      say(`${call} -> no answer`);
      throw new Error("no answer");
    }
    const { status } = res;
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      say(`${call} -> ${status}; no JSON body`);
      return { status, json: async () => null };
    }
    say(`${call} -> ${status} ${shapeOf(body)}${errorIn(status, body)}`);
    if (call.endsWith("(query on Organization)")) {
      const org = orgPage.safeParse(body);
      const edition = org.success ? org.data.records[0].OrganizationType : null;
      organization = !org.success
        ? "not readable"
        : `readable; edition written "Developer Edition": ${edition === "Developer Edition" ? "yes" : "no"}`;
    }
    return { status, json: async () => body };
  };

  const c = createSalesforce({ address, key, fetch: told });
  const answer = await c.connect.test({});
  say(`account: ${organization}`);
  if (session) await describePerson(told, session, say);
  if (answer.state === "connected") {
    say(`the test: connected; test account: ${answer.testAccount ? "yes" : "not said"}`);
    const page = await c.listPeople({}).catch(() => null);
    say(`a page of people: ${page ? "read" : "not read"}`);
  } else
    say(
      [
        "the test: failed",
        `code ${answer.code ?? "none"}`,
        `marks ${answer.mark ?? "nothing"}`,
        `missing ${answer.missing?.join(", ") || "nothing"}`,
        `read ${answer.read?.join(", ") || "nothing"}`
      ].join("; ")
    );
  return { ran: true };
}

/** Whether the description of the person object shows each field the copy reads. */
async function describePerson(
  told: Fetch,
  { origin, authorization }: { origin: string; authorization: string },
  say: (line: string) => void
) {
  const { object, fields } = OBJECTS.person;
  try {
    const res = await told(`${origin}/services/data/v68.0/sobjects/${object}/describe`, {
      headers: { authorization, accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(10000)
    });
    const seen = described.safeParse(await res.json());
    if (!seen.success) return say(`${object}: its description could not be read`);
    const names = new Set(seen.data.fields.flatMap(f => [f.name, f.relationshipName]));
    const hidden = Object.values(fields).filter(f => !names.has(f.split(".")[0]));
    say(`${object}: fields of the copy its description does not show: ${hidden.join(", ") || "none"}`);
    for (const field of Object.values(OPTIONAL.person))
      say(`${object}: ${field} can be read: ${names.has(field) ? "yes" : "no"}`);
  } catch {
    say(`${object}: its description could not be read`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await checkShapes({ say: (line: string) => console.log(line) });
