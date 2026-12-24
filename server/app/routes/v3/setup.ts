/* What is left to set up on this installation, for the checklist of Home (public/app/ui/setup-card.ts).
   GET  /api/v3/setup               the administrator -> { admin: true, steps: { search, messaging, need }, sample }
          search, messaging: the part has a real service that is connected; need: a need of their own was made;
          sample: the sample agency's records are still there. Any other signed-in person -> { admin: false }.
   POST /api/v3/setup/clear-sample  the administrator -> { ok, cleared }: the sample's own records are deleted
          (usecases/setup/clear-sample.ts), nothing a person made. It cannot be undone. */

import type { Ctx as RouterCtx } from "../../router.ts";
import { loadSettings } from "../../../settings/load.ts";
import { currentConnectors } from "../../../connectors/registry.ts";
import { ensureState } from "../../crm-copy/schema.ts";
import { readCards } from "../../usecases/connections/connector-keys.ts";
import { clearSample, holdsSample } from "../../usecases/setup/clear-sample.ts";
import { adminOf, reader, writer } from "./connections.ts";

export type AppDb = import("../../usecases/connections/connector-choice.ts").Db & {
  configured?: boolean;
  transaction: <T>(fn: (tx: import("../../usecases/setup/clear-sample.ts").Tx) => Promise<T>) => Promise<T>;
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

export const routes = [
  {
    method: "GET",
    path: "/api/v3/setup",
    handler: async (ctx: RouterCtx) => {
      if (!adminOf(await reader(ctx)).admin) return { admin: false };
      usable(ctx);
      await ensureState(ctx.db);
      const connectors = await currentConnectors(loadSettings());
      const cards = await readCards({ db: ctx.db, connectors });
      const real = (kind: string) =>
        stepDone(
          connectors[kind].connector,
          cards.find(c => c.kind === kind)
        );
      const { rows } = await ctx.db.query(
        "select key, coalesce(value->'d', value) as doc from app_state where key = any($1::text[])",
        [["x.needs", "data"]]
      );
      const docs: import("../../usecases/setup/clear-sample.ts").Docs = Object.fromEntries(
        rows.map(r => [r.key, r.doc])
      );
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
