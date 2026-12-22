/* Shapes shared by the connector contracts. Every record shape is strict: a field the contract does not name
   is a wrong shape, so no connector can pass a person's protected part (server/connectors/protected.mjs). */

import { z } from "zod";

export const id = z.string().min(1).max(200);
export const text = z.string();
export const maybeText = z.string().nullable();
export const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a day as YYYY-MM-DD");
export const isoTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "a time as YYYY-MM-DDThh:mm");
export const cursor = z.string().min(1).nullable();
/** @template {z.ZodType} T @param {T} item */
export const page = item => z.object({ items: z.array(item), next: cursor }).strict();

/** One function of a contract, as contracts/<kind>.mjs writes it.
    @typedef {{ required: boolean, input: z.ZodType, output: z.ZodType, words: string, from?: string,
      example: unknown, missing?: unknown }} FunctionSpec */

/** A contract as it is written, with the exact type of each function: the types below are read from it.
    @template {{ kind: string, functions: Record<string, FunctionSpec> }} const C @param {C} c */
export const contract = c => c;

/** A contract's function as a connector writes it: a wrong field or a wrong answer is a type error.
    @template {FunctionSpec} F @typedef {(input: z.infer<F["input"]>) => Promise<z.infer<F["output"]>>} Call */

/** What every connector has, whatever its kind (server/connectors/registry.mjs).
    @typedef {{ label: string, sample?: boolean, off?: boolean, noAccount?: boolean,
      connect: { test: (input: ConnectTestInput) => Promise<ConnectTestOutput>, needsKey?: () => Promise<boolean> } }} AnyConnector */

/** The connector of a contract C: its required functions, and the optional ones it has.
    @template {{ functions: Record<string, FunctionSpec> }} C
    @typedef {AnyConnector
      & { [K in keyof C["functions"] as C["functions"][K]["required"] extends true ? K : never]: Call<C["functions"][K]> }
      & { [K in keyof C["functions"] as C["functions"][K]["required"] extends true ? never : K]?: Call<C["functions"][K]> }} ConnectorOf */

/** What a connector's own server functions answer its window: a state, a link, or the route's refusal.
    @typedef {{ state: string, reason?: string, url?: string, error?: { message?: string } }} WindowAnswer */
/** The Connect kit (public/app/_kit/connect-kit.js) as a window uses it.
    @typedef {{
      frame: (given: { title: string, brand?: { colour?: string }, onClose?: () => void }) => { el: HTMLElement, body: HTMLElement, close: () => void },
      keyBox: (given: { label: string, last4?: string }) => { el: HTMLElement, value: () => string },
      testButton: (onTest: () => Promise<void>) => { el: HTMLElement },
      stateLine: (state?: string, words?: string) => { el: HTMLElement, set: (state: string, words?: string) => void }
    }} WindowKit */
/** What a window is opened with (docs/connectors/connect-window.md).
    @typedef {{ state: { state?: string, last4?: string }, brand: { colour?: string },
      call: (path: string, body: object) => Promise<WindowAnswer>,
      done: (answer: { result: "connected" | "closed" } | { result: "failed", reason: string }) => void }} WindowCtx */
/** The default export of a connector's connect-window.js.
    @typedef {(kit: WindowKit, ctx: WindowCtx) => { el: HTMLElement, body: HTMLElement, close: () => void }} Mount */

/** A JSON value (what JSON.parse gives). @typedef {null | boolean | number | string | JsonList | JsonObject} Json */
/** @typedef {Json[]} JsonList */
/** @typedef {{ [key: string]: Json }} JsonObject */

/** The database as a connector asks it.
    @typedef {{ query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> }} Db */
/** The environment a connector reads. @typedef {Record<string, string | undefined>} Env */
/** The settings file as loaded (server/settings/load.mjs). @typedef {z.infer<typeof import("../../settings/schema.mjs").settingsSchema>} Settings */
/** A connector's own settings, connector_settings.<kind>.<name> of the settings file. @typedef {{ [name: string]: string | number | boolean }} Own */
/** The question the sign-in connector asks before it makes an account (server/app/identity/invitations.mjs).
    @typedef {((email: string, given?: { code?: string }) => Promise<boolean>) & {
      first?: (given?: { code?: string }) => Promise<boolean>,
      release?: (email: string) => Promise<void>,
      done?: (email: string, kind: string) => Promise<void> }} MayJoin */
/** What the registry hands a connector's create() (server/connectors/registry.mjs); a test gives a part of it.
    @typedef {{ settings?: object | null, own?: Own, mayJoin?: MayJoin | null, env?: Env, db?: import("../../app/db/database.mjs").Database | null, key?: string | null, typedKey?: (() => string) | null }} Given */

/* Every connector answers its Connect window's Test through connect.test({ key? }). */
export const connectTestInput = z.object({ key: z.string().optional() }).strict();
export const connectTestOutput = z.union([
  z.object({ state: z.literal("connected") }).strict(),
  z.object({ state: z.literal("failed"), reason: z.string().min(1) }).strict()
]);
/** @typedef {z.infer<typeof connectTestInput>} ConnectTestInput */
/** @typedef {z.infer<typeof connectTestOutput>} ConnectTestOutput */

export const position = z
  .object({ title: z.string(), company: maybeText, from: isoDay.nullable(), to: isoDay.nullable() })
  .strict();
export const language = z.object({ name: z.string(), level: maybeText }).strict();
