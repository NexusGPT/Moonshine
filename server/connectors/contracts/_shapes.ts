/* Shapes shared by the connector contracts. Every record shape is strict: a field the contract does not name
   is a wrong shape, so no connector can pass a person's protected part (server/connectors/protected.ts). */

import { z } from "zod";

export const id = z.string().min(1).max(200);
export const text = z.string();
export const maybeText = z.string().nullable();
export const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a day as YYYY-MM-DD");
export const isoTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "a time as YYYY-MM-DDThh:mm");
export const cursor = z.string().min(1).nullable();
export const page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), next: cursor }).strict();

/** One function of a contract, as contracts/<kind>.ts writes it. */
export type FunctionSpec = {
  required: boolean;
  input: z.ZodType;
  output: z.ZodType;
  words: string;
  from?: string;
  example: unknown;
  missing?: unknown;
};

/** A contract as it is written, with the exact type of each function: the types below are read from it. */
export const contract = <C extends { kind: string; functions: Record<string, FunctionSpec> }>(c: C) => c;

/** A contract's function as a connector writes it: a wrong field or a wrong answer is a type error. */
export type Call<F extends FunctionSpec> = (input: z.infer<F["input"]>) => Promise<z.infer<F["output"]>>;

/** What every connector has, whatever its kind (server/connectors/registry.ts). */
export type AnyConnector = {
  label: string;
  sample?: boolean;
  off?: boolean;
  noAccount?: boolean;
  /** shows how a connector is written: listed after the services a firm may really use */
  example?: boolean;
  /** the other parts the same key serves: connected with this one where nothing real is in use */
  alsoConnects?: string[];
  /** the service to start with: listed first, and opened where nothing real is in use. Its reasons, which its window shows */
  preferred?: string[];
  /** drawn on Connections and in the list of services; without one, its first letter is */
  logo?: WindowLogo;
  connect: {
    test: (input: ConnectTestInput) => Promise<ConnectTestOutput>;
    needsKey?: boolean | (() => Promise<boolean>);
  };
};

/** The connector of a contract C: its required functions, and the optional ones it has. */
export type ConnectorOf<C extends { functions: Record<string, FunctionSpec> }> = AnyConnector & {
  [K in keyof C["functions"] as C["functions"][K]["required"] extends true ? K : never]: Call<C["functions"][K]>;
} & { [K in keyof C["functions"] as C["functions"][K]["required"] extends true ? never : K]?: Call<C["functions"][K]> };

/** What the last test found, as a window reads it: the parts of connectTestOutput below, each only when it was said. */
export type TestFacts = Pick<ConnectTestFailed, "code" | "missing" | "read" | "retryAfter" | "mark"> &
  Pick<ConnectTestPassed, "testAccount" | "hidden"> & {
    /** the box the server refused before any test ran */
    field?: string;
  };
/** A group of people of the CRM, with its name there. */
export type WindowGroup = { id: string; label: string };
/** What a connector's own server functions answer its window: a state, a link, or the route's refusal. */
export type WindowAnswer = TestFacts & {
  state: string;
  reason?: string;
  /** whose account answered, after a test; null when the service answers and nobody is signed in there */
  account?: string | null;
  url?: string;
  /** the address a test e-mail went to */
  to?: string;
  on?: boolean;
  locked?: boolean;
  /** the groups of people a CRM offers to copy */
  groups?: (WindowGroup & { people: number | null })[];
  /** the group in use; null, or absent: everybody */
  group?: WindowGroup | null;
  /** the refusal of the app's own server, which asked nobody: its code and its field stand above as well */
  error?: { code?: string; message?: string; field?: string | null };
};
/** The Connect kit (public/app/_kit/connect-kit.js) as a window uses it. */
export type WindowField = {
  name: string;
  label: string;
  type: "text" | "url" | "email" | "number" | "secret";
  placeholder?: string;
  /** what the box holds when the window opens */
  value?: string;
  optional?: boolean;
  /** drawn on the line of the box before it */
  beside?: boolean;
  /** the number of the step that fills it */
  step?: number;
  help?: WindowHelp;
};
/** "Where do I find this?": what to do on the service's own page, and its address. With action, the words and a button to that
    page stand above the box, for what a person has to do first. */
export type WindowHelp = { words: string; url?: string; action?: string };
/** One act of a step. Its shape says the verb on screen; the copied text writes the verb out. */
export type WindowAct =
  /** a link to the service's own page, in a new tab */
  | { open: string; url: string }
  /** the names of its menus, in order */
  | { go: string[] }
  /** a button of the service */
  | { press: string }
  /** a box to tick in the service */
  | { tick: string }
  /** text to give to the service, exactly as it writes it. label: where it goes there. permission: a failed test can mark it */
  | { copy: string; label?: string; permission?: true }
  /** a few plain words */
  | { say: string };
export type WindowStep = {
  /** the section's name on the service's page: in the copied text only */
  section?: string;
  acts: WindowAct[];
};
/** What a person does at the service, step by step. who: "For a ..."; whoElse is added to it in the copied text. */
export type WindowSteps = { title: string; who: string; whoElse?: string; list: WindowStep[] };
/** A logo as its paths, each with its colour; or one line drawn in the colour of the text. */
export type WindowLogo = { box: string; paths?: string[][]; line?: string };
/** Everybody, or one group of the CRM: the words as the service says them, and the two calls. */
export type WindowChoice = {
  title: string;
  all: string;
  one: string;
  /** when to choose a group */
  hint: string;
  /** in the box while nothing is picked, and while the groups are read */
  pick: string;
  reading: string;
  /** the CRM has no group */
  none: string;
  /** who leaves when another group is chosen */
  narrower: string;
  noAnswer: string;
  /** what to do about a missing permission */
  permissionHint: string;
  /** asked only once a group is wanted */
  read: () => Promise<WindowAnswer>;
  save: (id: string | null) => Promise<WindowAnswer>;
};
export type WindowKit = {
  frame: (given: {
    title: string;
    brand?: { colour?: string };
    onClose?: () => void;
    /** room for steps beside the boxes */
    wide?: boolean;
  }) => {
    el: HTMLElement;
    body: HTMLElement;
    /** where the boxes, the button and the result go beside the steps; the body itself in a window that is not wide */
    side: HTMLElement;
    close: () => void;
  };
  keyBox: (given: { label: string; last4?: string; help?: WindowHelp; step?: number }) => {
    el: HTMLElement;
    value: () => string;
  };
  fields: (
    list: WindowField[],
    given?: { last4?: string; fresh?: boolean }
  ) => {
    el: HTMLElement;
    focus: () => void;
    values: () => Record<string, string>;
    typed: () => boolean;
    missing: () => string | null;
  };
  steps: (given: WindowSteps) => {
    el: HTMLElement;
    /** marks a step red, and one of its permissions or named acts; no argument clears every mark */
    mark: (step?: number, item?: string) => void;
    /** permissions read with success get the plain green check */
    read: (permissions: string[]) => void;
    /** the number of the step that holds this permission */
    stepOf: (permission: string) => number | null;
    text: () => string;
  };
  /** Where a test that failed shows, between the boxes and the button: one sentence with its icon, and what it marks. set draws
      the answer of a test, or the state the window opens on; an answer that is no failure draws nothing. */
  failed: (given: {
    /** the service's name, for the sentence */
    service: string;
    steps?: ReturnType<WindowKit["steps"]>;
    boxes: { el: HTMLElement };
    /** what each mark of this connector points at: a box by its name, or a step and one of its acts; words replace the usual
        sentence */
    marks?: { [mark: string]: { box?: string; step?: number; item?: string; words?: string } };
    /** said in place of "Missing: ..." when what is missing was missing at the last test already: a service that takes a
        moment to give a permission says so here */
    stillMissing?: string;
  }) => { el: HTMLElement; set: (answer: Partial<WindowAnswer>) => void; clear: () => void };
  /** The account that was reached, in place of the steps and the boxes, with "Copy now". again: puts back what the body held,
      for "Use another key", which shows when the window opened on a service in use. choice: which people are copied, asked above
      the button. hidden: by its name, what it costs that the service keeps a thing from this key, and what to do. */
  connected: (
    answer: Pick<WindowAnswer, "account" | "testAccount" | "hidden" | "group">,
    given: { again: () => void; choice?: WindowChoice; hidden?: { [name: string]: string } }
  ) => { el: HTMLElement; focus: () => void };
  pack: (values: string[]) => string;
  testButton: (onTest: () => Promise<void>) => { el: HTMLElement };
  stateLine: (
    state?: string,
    words?: string
  ) => { el: HTMLElement; set: (state: string, words?: string) => void; say: (words: string, good?: boolean) => void };
  cost: (text: string) => { el: HTMLElement };
  /** one tile per option, its logo or its first letter; an empty question when the title of the window asks it */
  pick: <O extends { label: string; logo?: WindowLogo }>(
    question: string,
    options: O[],
    onPick: (o: O) => void
  ) => { el: HTMLElement };
  action: (text: string, onPress: () => unknown, leads?: boolean) => { el: HTMLElement };
  row: (...els: HTMLElement[]) => { el: HTMLElement };
  good: (text: string) => { el: HTMLElement };
};
/** What leaves once the CRM of this window is copied: the people of another CRM, named by its label, and the sample. Absent when nothing does. */
export type Leaves = { former?: string; sample?: true };
/** What connect-kit-answers.js draws with: parts of connect-kit.js, made for one window. */
export type KitTools = {
  ctx: {
    name: string;
    brand?: { name?: string };
    state?: { state?: string; leaves?: Leaves; copied?: boolean };
    services?: { name: string; label: string; logo?: WindowLogo }[];
    mayType?: boolean;
    done?: (answer: { result: "connected"; next: "copy"; told?: true }) => void;
  };
  el: <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    attrs?: { [name: string]: string } | null,
    ...kids: (Node | string | null)[]
  ) => HTMLElementTagNameMap[K];
  icon: (name: "key" | "lock" | "cloud" | "clock" | "alert" | "check" | "flask" | "copy") => Element;
  logoOf: (logo: WindowLogo) => Element;
  letter: (label: string) => Element;
  action: WindowKit["action"];
  /** the boxes on screen */
  boxes: () => { name: string; input: HTMLInputElement }[];
  last: {
    failed: boolean;
    trial: boolean;
    /** a test of this window connected the service */
    passed: boolean;
    /** the seconds the service asked to wait */
    wait: number;
    /** the box the failure on screen marks, which has the focus */
    box: HTMLInputElement | null;
    /** takes the failure away; null in a window with no place for one */
    clear: (() => void) | null;
    /** writes the main button again */
    label: () => void;
  };
};
/** What a window is opened with (docs/connectors/connect-window.md). */
export type WindowCtx = {
  state: TestFacts & { state?: string; last4?: string; reason?: string; account?: string; leaves?: Leaves } & {
    /** the group of people in use */
    group?: WindowGroup;
    /** false: nobody of this CRM is in the lists yet, so nobody can leave them */
    copied?: boolean;
  };
  brand: { colour?: string };
  call: (path: string, body: object) => Promise<WindowAnswer>;
  /** false for a member, who tests what an administrator set up */
  mayType?: boolean;
  /** set up already, here or on the server: it can be tested as it is */
  kept?: boolean;
  /** next: the page that opened the window starts the copy, and says there how it goes; told: the window said that the sample leaves with it */
  done: (
    answer:
      | { result: "connected"; next?: "copy"; told?: true }
      | { result: "closed" }
      | { result: "failed"; reason: string }
  ) => void;
};
/** The default export of a connector's connect-window.js. */
export type Mount = (kit: WindowKit, ctx: WindowCtx) => { el: HTMLElement; body: HTMLElement; close: () => void };

/** A JSON value (what JSON.parse gives). */
export type Json = null | boolean | number | string | JsonList | JsonObject;
export type JsonList = Json[];
export type JsonObject = { [key: string]: Json };

/** The database as a connector asks it. */
export type Db = { query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };
/** The environment a connector reads. */
export type Env = Record<string, string | undefined>;
/** The settings file as loaded (server/settings/load.ts). */
export type Settings = z.infer<typeof import("../../settings/schema.ts").settingsSchema>;
/** A connector's own settings, connector_settings.<kind>.<name> of the settings file. */
export type Own = { [name: string]: string | number | boolean };
/** The question the sign-in connector asks before it makes an account (server/app/identity/invitations.ts). */
export type MayJoin = ((email: string, given?: { code?: string }) => Promise<boolean>) & {
  first?: (given?: { code?: string }) => Promise<boolean>;
  release?: (email: string) => Promise<void>;
  done?: (email: string, kind: string) => Promise<void>;
};
/** What the registry hands a connector's create() (server/connectors/registry.ts); a test gives a part of it. */
export type Given = {
  settings?: object | null;
  own?: Own;
  mayJoin?: MayJoin | null;
  env?: Env;
  db?: import("../../app/db/database.ts").Database | null;
  key?: string | null;
  typedKey?: (() => string) | null;
};

/* Every connector answers its Connect window's Test through connect.test({ key? }). account: whose account answered, in words the
   Connections row shows ("Connected as noor@example.com"); never a key. testAccount: true when the service says it is one.
   code: which failure it is, a word of errors.ts. refused with missing is a permission that was not given; refused without it is
   a wrong key. Every part is optional: a connector that cannot tell says only its reason. */
export const connectTestInput = z.object({ key: z.string().optional() }).strict();
export const connectTestPassed = z
  .object({
    state: z.literal("connected"),
    /* null: the service answers, and nobody is signed in there */
    account: z.string().min(1).max(120).nullable().optional(),
    testAccount: z.boolean().optional(),
    /** what the service keeps from this key and the copy can do without, in its own names: the window says what that costs */
    hidden: z.array(z.string().min(1).max(80)).max(5).optional()
  })
  .strict();
export const connectTestFailed = z
  .object({
    state: z.literal("failed"),
    reason: z.string().min(1),
    code: z.enum(["refused", "rate-limited", "unavailable", "invalid", "not-connected"]).optional(),
    /** the permissions the service did not give, in its own names */
    missing: z.array(z.string().min(1).max(80)).max(20).optional(),
    /** the permissions that were read with success */
    read: z.array(z.string().min(1).max(80)).max(20).optional(),
    /** the seconds the service asks to wait */
    retryAfter: z.number().int().min(1).max(86400).optional(),
    /** the box or the step to mark, a name the connector's own window knows */
    mark: z
      .string()
      .regex(/^[a-z0-9-]{1,40}$/)
      .optional()
  })
  .strict();
export const connectTestOutput = z.union([connectTestPassed, connectTestFailed]);
export type ConnectTestInput = z.infer<typeof connectTestInput>;
type ConnectTestPassed = z.infer<typeof connectTestPassed>;
export type ConnectTestFailed = z.infer<typeof connectTestFailed>;
export type ConnectTestOutput = z.infer<typeof connectTestOutput>;

export const position = z
  .object({ title: z.string(), company: maybeText, from: isoDay.nullable(), to: isoDay.nullable() })
  .strict();
export const language = z.object({ name: z.string(), level: maybeText }).strict();
