/* What is left to set up on this installation, for "Get set up" on Home (public/app/ui/setup-card.ts).
   GET  /api/v3/setup               the administrator -> SetupAnswer (src/contracts/setup.ts), any other signed-in person ->
          { admin: false, copy }, for the one line of Home about the CRM: figures only, as GET /api/v3/crm-sync answers them too.
            steps         crm: a real CRM is connected and was copied whole once, whatever a later copy did
                          (crm-copy/whole-copy.ts); search, messaging, ai: a real service is connected; need: a need of
                          their own was made
            skipped       the parts the agency does without, while they are not connected
            parts         each service: the word of its card, the account, its logo and the logos to pick from
            copy          how the copy of the CRM stands (crm-copy/engine.ts), null when no CRM is connected
            fromFile      how many people of an imported file are here
            sample        the sample agency's records are still there
   PUT  /api/v3/setup/skip          the administrator, { part: "crm" | "ai-steps" } -> { ok, skipped }: the agency does without
          that part; skipped is what the next GET answers. Nothing undoes it but connecting the part.
   POST /api/v3/setup/clear-sample  the administrator -> { ok, cleared }: the sample's own records are deleted, its lines in the
          CRM copy too, and its services answer no more (usecases/setup/clear-sample.ts). Nothing a person made is. It cannot be
          undone. */

import { readdirSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { CopyState, SetupAnswer, SetupPart, Skippable } from "../../../../src/contracts/setup.ts";
import { currentConnectors, installed, tryConnector } from "../../../connectors/registry.ts";
import { loadSettings, ROOT } from "../../../settings/load.ts";
import type { Settings } from "../../../settings/schema.ts";
import { copyForMember } from "../../crm-copy/copy-state.ts";
import { copyNow } from "../../crm-copy/engine.ts";
import { ensureCrmCopy, ensureState } from "../../crm-copy/schema.ts";
import { NOT_OF_A_FILE } from "../../crm-copy/sources.ts";
import type { Rows } from "../../db/database.ts";
import type { Ctx as RouterCtx } from "../../router.ts";
import { readCards, STATE_WORDS } from "../../usecases/connections/connector-keys.ts";
import { clearSample, type Docs, holdsSample } from "../../usecases/setup/clear-sample.ts";
import { skipPart, skippedParts } from "../../usecases/setup/start.ts";
import { bodyOf, objectOf } from "../_body.ts";
import { adminOf, reader, writer } from "./connections.ts";

export type AppDb = import("../../usecases/connections/connector-choice.ts").Db & {
  configured?: boolean;
  transaction: import("../../db/database.ts").Database["transaction"];
};
export type Ctx = {
  db: AppDb;
  requestId: string;
  fail: (code: string, message: string, field?: string | null) => never;
};
const usable = (ctx: RouterCtx) => {
  if (!ctx.db || ctx.db.configured === false) ctx.fail("unavailable", "this server has no database");
};

/** Done: a real service, connected. */
export const stepDone = (connector: { sample?: boolean }, card: { state: string } | undefined) =>
  connector.sample !== true && card?.state === "connected";

/** The four services of "Get set up", in its order. */
export const PARTS = ["crm", "people-search", "messaging", "ai-steps"] as const;
type Part = (typeof PARTS)[number];
type Logo = NonNullable<SetupPart["logo"]>;
type Logos = { [kind in Part]: Logo[] };
/** What is read of a card of Connections (usecases/connections/connector-keys.ts). */
type Card = {
  kind: string;
  state: string;
  account?: string | null;
  testAccount?: boolean;
  logo?: Logo;
};

/** The logos of the connectors in one kind's folder that can really be used: not a sample, not an example to copy. */
async function logosIn(kind: Part, settings: Settings) {
  const names = readdirSync(path.join(ROOT, "connectors", kind)).filter(name => installed(kind, name));
  const loaded = await Promise.all(names.sort().map(name => tryConnector(kind, name, { settings })));
  return loaded.flatMap(({ loaded: c }) =>
    c?.connector.logo && !c.connector.sample && !c.connector.example ? [c.connector.logo] : []
  );
}
let logos: Promise<Logos> | null = null;
/** The logos of the services to pick from. Read once: it loads every connector, and the folders do not change while the server runs. */
export function logosOf(settings: Settings): Promise<Logos> {
  logos ??= (async () => ({
    crm: await logosIn("crm", settings),
    "people-search": await logosIn("people-search", settings),
    messaging: await logosIn("messaging", settings),
    "ai-steps": await logosIn("ai-steps", settings)
  }))();
  return logos;
}

/** The administrator's answer, from what was read. */
export function setupOf(given: {
  connectors: { [kind in Part]: { connector: { sample?: boolean } } };
  cards: Card[];
  docs: Docs;
  skipped: Skippable[];
  copy: CopyState | null;
  fromFile: number;
  logos: Logos;
}): Extract<SetupAnswer, { admin: true }> {
  const { connectors, cards, docs, copy } = given;
  const card = (kind: Part) => cards.find(c => c.kind === kind);
  const real = (kind: Part) => stepDone(connectors[kind].connector, card(kind));
  const part = (kind: Part): SetupPart => {
    const c = card(kind);
    return {
      state: c?.state ?? STATE_WORDS.none,
      account: c?.account ?? null,
      testAccount: c?.testAccount === true,
      logo: c?.logo ?? null,
      logos: given.logos[kind]
    };
  };
  return {
    admin: true,
    steps: {
      crm: real("crm") && !!copy?.whole,
      search: real("people-search"),
      messaging: real("messaging"),
      ai: real("ai-steps"),
      need: (docs["x.needs"] ?? []).some(n => n && n.seed !== "sample")
    },
    skipped: given.skipped.filter(kind => !real(kind)),
    parts: {
      crm: part("crm"),
      "people-search": part("people-search"),
      messaging: part("messaging"),
      "ai-steps": part("ai-steps")
    },
    copy,
    fromFile: given.fromFile,
    sample: holdsSample(docs)
  };
}

/** The services, the cards of Connections, and the copy of the CRM when a real one is connected. */
async function servicesNow(ctx: RouterCtx) {
  await ensureState(ctx.db);
  const settings = loadSettings();
  const connectors = await currentConnectors(settings);
  const cards = await readCards({ db: ctx.db, connectors });
  const crm = cards.find(c => c.kind === "crm");
  const real = connectors.crm.connector.sample !== true,
    now = real && (crm?.state === STATE_WORDS.connected || crm?.state === STATE_WORDS.failed);
  const read = now ? await copyNow(ctx.db) : null;
  /* a key that failed its test says nothing of the copy, but that the copy was refused stays true */
  const copy = stepDone(connectors.crm.connector, crm) || read?.state === "refused" ? read : null;
  return { settings, connectors, cards, copy };
}

/** What a member's Home says of the copy. */
export const memberSetup = (copy: CopyState | null): Extract<SetupAnswer, { admin: false }> => ({
  admin: false,
  copy: copy && copyForMember(copy)
});

/** Everything the answer needs, read for an administrator. */
async function setupNow(ctx: RouterCtx) {
  const { settings, connectors, cards, copy } = await servicesNow(ctx);
  const { rows } = await ctx.db.query(
    "select key, coalesce(value->'d', value) as doc from app_state where key = any($1::text[])",
    [["x.needs", "data"]]
  );
  const docs: Docs = Object.fromEntries(rows.map(r => [r.key, r.doc]));
  await ensureCrmCopy(ctx.db);
  const {
    rows: [file]
  }: Rows<{ n: number }> = await ctx.db.query(
    `select count(*)::int as n from crm_person where removed_at is null and not (${NOT_OF_A_FILE})`
  );
  return setupOf({
    connectors,
    cards,
    docs,
    skipped: await skippedParts(ctx.db),
    copy,
    fromFile: file.n,
    logos: await logosOf(settings)
  });
}

/** The body of a skip: one of the two parts an agency can do without. */
export const skipBodySchema = z.preprocess(
  objectOf,
  z.strictObject(
    { part: z.enum(["crm", "ai-steps"], { error: 'part is "crm" or "ai-steps"' }) },
    { error: "send { part }, and nothing else" }
  )
);

export const routes = [
  {
    method: "GET",
    path: "/api/v3/setup",
    handler: async (ctx: RouterCtx): Promise<SetupAnswer> => {
      const { admin } = adminOf(await reader(ctx));
      usable(ctx);
      return admin ? setupNow(ctx) : memberSetup((await servicesNow(ctx)).copy);
    }
  },
  {
    method: "PUT",
    path: "/api/v3/setup/skip",
    handler: async (ctx: RouterCtx) => {
      const who = await writer(ctx);
      usable(ctx);
      const { part } = await bodyOf(ctx, skipBodySchema);
      await ensureState(ctx.db);
      await skipPart(ctx.db, { part, by: who, now: new Date() });
      console.log(`[app:setup] req=${ctx.requestId} user=${who} skipped ${part}`);
      return { ok: true, skipped: (await setupNow(ctx)).skipped };
    }
  },
  {
    method: "POST",
    path: "/api/v3/setup/clear-sample",
    handler: async (ctx: RouterCtx) => {
      const who = await writer(ctx);
      usable(ctx);
      await ensureState(ctx.db);
      const r = await clearSample(ctx.db, who);
      console.log(`[app:setup] req=${ctx.requestId} user=${who} cleared the sample (${r.cleared} documents)`);
      return { ok: true, ...r };
    }
  }
];
