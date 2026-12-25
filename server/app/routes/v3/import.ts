/* The import of people from a CSV file (server/app/usecases/import/). The browser sends the text of the file, twice; it is never kept.
   Its name is, for a day.

     POST /api/v3/import/check  { text, columns? }  -> what the file would add (src/contracts/import.ts ImportCheck). Nothing is added.
            With no columns, each one goes where its heading or its values say
     POST /api/v3/import        { text, columns, expect, file }  -> { id, added, optOuts }: everybody is added, or nobody. 409 with a new
            ImportCheck, and nobody added, when they are not `expect` people any more. An opt-out of someone already here is kept too
     GET  /api/v3/import/last   -> { last }: the last import this person can still undo, for a day (LastImport), or null
     POST /api/v3/import/undo   { id }  -> { removed, stay, left }: by who made it or an administrator (usecases/import/undo.ts)

   Any signed-in person of the group, as for adding someone by hand; never the app's own token, which nobody stands behind.
   A file that cannot be imported at all is 400 on the field "text", with words made for the person.
   One log line for an add: its id and its counts, never a name nor the name of the file. */

import type { Ctx } from "../../router.ts";
import { type LastImport, importBody, importCheckBody, undoBody } from "../../../../src/contracts/import.ts";
import { ensureCrmCopy } from "../../crm-copy/schema.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { addPeople } from "../../usecases/import/add.ts";
import { FileRefusal, checkFile } from "../../usecases/import/check.ts";
import { UndoRefusal, lastImport, undoImport } from "../../usecases/import/undo.ts";
import { bodyOf } from "../_body.ts";
import { adminOf } from "./connections.ts";

const BASE = "/api/v3/import";
/** 5 MB of a file: its accents and its quotes take more room on the way. */
const bodyLimit = 8 * 1024 * 1024;

async function person(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" || !c.userId) ctx.fail("unauthenticated", "sign in to import people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return { by: c.userId, admin: adminOf(c).admin };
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
      const { by } = await person(ctx);
      const body = await bodyOf(ctx, importBody);
      const said = await reading(ctx, () => addPeople(ctx.db, { ...body, by }));
      if ("changed" in said) {
        ctx.json(409, said.changed);
        return null;
      }
      const { done, check } = said;
      console.log(
        `[import] req=${ctx.requestId} user=${by} import=${done.id} added=${done.added} here=${check.here.n} opt-outs=${done.optOuts} unread=${check.unread.n}`
      );
      return done;
    }
  },
  {
    method: "GET",
    path: `${BASE}/last`,
    handler: async (ctx: Ctx): Promise<{ last: LastImport | null }> => ({
      last: await lastImport(ctx.db, await person(ctx))
    })
  },
  {
    method: "POST",
    path: `${BASE}/undo`,
    handler: async (ctx: Ctx) => {
      const who = await person(ctx);
      const { id } = await bodyOf(ctx, undoBody);
      await ensureCrmCopy(ctx.db);
      try {
        const said = await undoImport(ctx.db, { id, ...who });
        console.log(
          `[import] req=${ctx.requestId} user=${who.by} undone=${id} removed=${said.removed} stay=${said.stay}`
        );
        return said;
      } catch (e) {
        if (e instanceof UndoRefusal) ctx.fail(e.code, e.message, "id");
        throw e;
      }
    }
  }
];
