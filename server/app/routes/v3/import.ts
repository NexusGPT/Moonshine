/* The import of people from a CSV file (server/app/usecases/import/). The browser sends the text of the file, twice; it is never kept.

     POST /api/v3/import/check  { text, columns? }  -> what the file would add (src/contracts/import.ts ImportCheck). Nothing is added.
            With no columns, each one goes where its heading or its values say
     POST /api/v3/import        { text, columns, expect }  -> { id, added }: everybody is added, or nobody. 409 with a new
            ImportCheck, and nobody added, when they are not `expect` people any more

   Any signed-in person of the group, as for adding someone by hand; never the app's own token, which nobody stands behind.
   A file that cannot be imported at all is 400 on the field "text", with words made for the person.
   One log line for an add: its id and its counts, never a name nor the name of the file. */

import type { Ctx } from "../../router.ts";
import { importBody, importCheckBody } from "../../../../src/contracts/import.ts";
import { ensureCrmCopy } from "../../crm-copy/schema.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { addPeople } from "../../usecases/import/add.ts";
import { FileRefusal, checkFile } from "../../usecases/import/check.ts";
import { bodyOf } from "../_body.ts";

const BASE = "/api/v3/import";
/** 5 MB of a file: its accents and its quotes take more room on the way. */
const bodyLimit = 8 * 1024 * 1024;

async function person(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" || !c.userId) ctx.fail("unauthenticated", "sign in to import people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c.userId;
}
/** What reading the file gives, or its refusal in words. */
async function reading<T>(ctx: Ctx, read: () => Promise<T>): Promise<T> {
  await ensureCrmCopy(ctx.db);
  try {
    return await read();
  } catch (e) {
    if (e instanceof FileRefusal) ctx.fail("invalid", e.message, "text");
    throw e;
  }
}

export const routes = [
  {
    method: "POST",
    path: `${BASE}/check`,
    bodyLimit,
    handler: async (ctx: Ctx) => {
      await person(ctx);
      const body = await bodyOf(ctx, importCheckBody);
      return (await reading(ctx, () => checkFile(ctx.db, body))).answer;
    }
  },
  {
    method: "POST",
    path: BASE,
    bodyLimit,
    handler: async (ctx: Ctx) => {
      const who = await person(ctx);
      const body = await bodyOf(ctx, importBody);
      const said = await reading(ctx, () => addPeople(ctx.db, body));
      if ("changed" in said) {
        ctx.json(409, said.changed);
        return null;
      }
      const { done, check } = said;
      console.log(
        `[import] req=${ctx.requestId} user=${who} import=${done.id} added=${done.added} here=${check.here.n} unread=${check.unread.n}`
      );
      return done;
    }
  }
];
