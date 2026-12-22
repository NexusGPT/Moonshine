/* What is left to set up on this installation, for the checklist of Home (public/app/ui/setup-card.js).
   GET  /api/v3/setup               the administrator -> { admin: true, steps: { search, messaging, need }, sample }
          search, messaging: the part has a real service that is connected; need: a need of their own was made;
          sample: the sample agency's records are still there. Any other signed-in person -> { admin: false }.
   POST /api/v3/setup/clear-sample  the administrator -> { ok, cleared }: the sample's own records are deleted
          (usecases/setup/clear-sample.mjs), nothing a person made. It cannot be undone. */

/** @import { Ctx as RouterCtx } from "../../router.mjs" */
import { loadSettings } from "../../../settings/load.mjs";
import { currentConnectors } from "../../../connectors/registry.mjs";
import { ensureState } from "../../crm-copy/schema.mjs";
import { readCards } from "../../usecases/connections/connector-keys.mjs";
import { clearSample, holdsSample } from "../../usecases/setup/clear-sample.mjs";
import { adminOf, reader, writer } from "./connections.mjs";

/** @typedef {import("../../usecases/connections/connector-choice.mjs").Db & { configured?: boolean, transaction: <T>(fn: (tx: import("../../usecases/setup/clear-sample.mjs").Tx) => Promise<T>) => Promise<T> }} AppDb */
/** @typedef {{ db: AppDb, requestId: string, fail: (code: string, message: string, field?: string | null) => never }} Ctx */
/** @param {RouterCtx} ctx */
const usable = ctx => {
  if (!ctx.db || ctx.db.configured === false) ctx.fail("unavailable", "this server has no database");
};

export const routes = [
  {
    method: "GET",
    path: "/api/v3/setup",
    handler: async (/** @type {RouterCtx} */ ctx) => {
      if (!adminOf(await reader(ctx)).admin) return { admin: false };
      usable(ctx);
      await ensureState(ctx.db);
      const connectors = await currentConnectors(loadSettings());
      const cards = await readCards({ db: ctx.db, connectors });
      const real = (/** @type {string} */ kind) =>
        connectors[kind].connector.sample !== true && cards.find(c => c.kind === kind)?.state === "connected";
      const { rows } = await ctx.db.query(
        "select key, coalesce(value->'d', value) as doc from app_state where key = any($1::text[])",
        [["x.needs", "data"]]
      );
      /** @type {import("../../usecases/setup/clear-sample.mjs").Docs} */
      const docs = Object.fromEntries(rows.map(r => [r.key, r.doc]));
      const needs = docs["x.needs"] ?? [];
      return {
        admin: true,
        steps: {
          search: real("people-search"),
          messaging: real("messaging"),
          need: needs.some(n => n && n.seed !== "sample")
        },
        sample: holdsSample(docs)
      };
    }
  },
  {
    method: "POST",
    path: "/api/v3/setup/clear-sample",
    handler: async (/** @type {RouterCtx} */ ctx) => {
      const who = await writer(ctx);
      usable(ctx);
      await ensureState(ctx.db);
      const r = await clearSample(ctx.db, who);
      console.log(`[app:setup] req=${ctx.requestId} user=${who} cleared the sample (${r.cleared} documents)`);
      return { ok: true, ...r };
    }
  }
];
