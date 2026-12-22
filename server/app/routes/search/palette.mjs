/* GET /api/screens/palette?q=<text>&scope=all|people|needs|commands
   One search over needs, people and chats, limited to what the caller may see (usecases/search/search-palette.mjs). */

/** @import { Ctx } from "../../router.mjs" */
import { paletteReadSchema, PALETTE_SCOPES } from "../../../../src/contracts/screens/api-search.mjs";
import { searchPalette, readQuery } from "../../usecases/search/search-palette.mjs";
import { signedInMember, screenRead } from "./_screen.mjs";

export const MAX_QUERY = 200;

async function handler(/** @type {Ctx} */ ctx) {
  const memberId = await signedInMember(ctx);
  if (!memberId) return undefined;
  const raw = ctx.query.get("q") ?? "";
  if (raw.length > MAX_QUERY) ctx.fail("invalid", `the search text holds at most ${MAX_QUERY} characters`, "q");
  const scopeParam = ctx.query.get("scope");
  if (scopeParam !== null && !PALETTE_SCOPES.some(s => s === scopeParam))
    ctx.fail("invalid", `scope is one of ${PALETTE_SCOPES.join(", ")}`, "scope");
  const { text, scope } = readQuery(raw, scopeParam ?? undefined);
  const data = await searchPalette({ db: ctx.db, memberId, text, scope });
  return screenRead(ctx, "palette", paletteReadSchema, data);
}

export const routes = [{ method: "GET", path: "/api/screens/palette", handler }];
