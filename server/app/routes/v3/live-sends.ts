/* Real sending, as Connections shows and changes it (server/connectors/live-sends.ts). A change is the administrator's:
     GET /api/v3/connections/live-sends          -> { on, by }: by "server" when the server's setting decides, and no screen can
     PUT /api/v3/connections/live-sends { on }   -> { on, by, sending }: turned off, what the service still sends by itself is paused
         there and then; sending: how many campaigns may still be sending */

import { z } from "zod";
import type { Ctx } from "../../router.ts";
import { keepLiveSends, liveSends } from "../../../connectors/live-sends.ts";
import { ensureState } from "../../crm-copy/schema.ts";
import { pauseAll } from "../../usecases/connections/pause-all.ts";
import { bodyOf } from "../_body.ts";
import { forgetDescribed } from "./boot.ts";
import { reader, writer } from "./connections.ts";

const bodySchema = z.object({ on: z.boolean({ error: "on is true or false" }) });

export const routes = [
  {
    method: "GET",
    path: "/api/v3/connections/live-sends",
    handler: async (ctx: Ctx) => {
      await reader(ctx);
      return liveSends({ db: ctx.db });
    }
  },
  {
    method: "PUT",
    path: "/api/v3/connections/live-sends",
    handler: async (ctx: Ctx) => {
      const who = await writer(ctx),
        { on } = await bodyOf(ctx, bodySchema);
      if ((await liveSends({ db: ctx.db })).by === "server")
        ctx.fail("refused", "real sending is set on the server: change APP_LIVE_SENDS there", "on");
      await ensureState(ctx.db);
      await keepLiveSends(ctx.db, on, who);
      forgetDescribed(); /* the next boot says whether the messaging service sends for real now */
      console.log(`[app:live-sends] req=${ctx.requestId} user=${who} real sending ${on ? "on" : "off"}`);
      return { on, by: "screen", sending: on ? 0 : await pauseAll(ctx.db) };
    }
  }
];
