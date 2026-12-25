/* What the people search in use says of itself, and is told, outside a search. Both are free, for every signed-in person:
     GET  /api/v3/people-search/balance                   -> { credits }: what its account has left; null when it does not say
     POST /api/v3/people-search/feedback { ids, fits }    -> { ok }: whether people its searches found fit (null: taken back), so
          the next pages look for more like the ones who do. The verdict only, never a reason. Told of the last search that found
          each one; a person of another service, or of no search, is left out. Whoever ran the search: a need is the whole
          agency's, and a colleague may skip whom another found; the answer does not say whether one was found.
          It is a hint: a failure is logged and changes nothing here. */

import { z } from "zod";
import type { Ctx } from "../../router.ts";
import type { Rows } from "../../db/database.ts";
import { bodyOf } from "../_body.ts";
import { reader } from "./connections.ts";
import { connectorOf } from "./people-search.ts";
import { RUN_PREFIX, type Run } from "./people-run.ts";
import { failOf } from "../../found/people-connector.ts";

const bodySchema = z.object({
  ids: z.array(z.string().min(1).max(200)).min(1).max(100),
  fits: z.boolean().nullable()
});

export const routes = [
  {
    method: "GET",
    path: "/api/v3/people-search/balance",
    handler: async (ctx: Ctx) => {
      await reader(ctx);
      const { connector } = await connectorOf(ctx);
      if (typeof connector.balance !== "function") return { credits: null };
      try {
        return await connector.balance({});
      } catch (err) {
        console.error(`[app:people-service] req=${ctx.requestId} balance answered ${failOf(err).code}`);
        return { credits: null };
      }
    }
  },
  {
    method: "POST",
    path: "/api/v3/people-search/feedback",
    handler: async (ctx: Ctx) => {
      await reader(ctx);
      const { ids, fits } = await bodyOf(ctx, bodySchema);
      const { connector, name } = await connectorOf(ctx);
      if (typeof connector.feedback !== "function") return { ok: true };
      const { rows }: Rows<{ value: Pick<Run, "searches"> }> = await ctx.db.query(
        `select value from app_state
         where left(key, length($1)) = $1 and value->>'source' = $2 and value->'searches' is not null
           and jsonb_exists_any(value->'ids', $3::text[])
         order by value->>'at'`,
        [RUN_PREFIX, name, ids]
      );
      const last = new Map(
        rows.flatMap(r => (r.value.searches ?? []).flatMap(s => s.ids.map((id): [string, string] => [id, s.id])))
      );
      for (const id of new Set(ids)) {
        const search = last.get(id);
        if (!search) continue;
        try {
          await connector.feedback({ search, id, fits });
        } catch (err) {
          console.error(`[app:people-service] req=${ctx.requestId} feedback answered ${failOf(err).code}`);
        }
      }
      return { ok: true };
    }
  }
];
