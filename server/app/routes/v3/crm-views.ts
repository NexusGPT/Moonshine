/* The saved views of the CRM for the People page: the optional views() and viewPeople() of the installation's CRM connector
   (server/connectors/contracts/crm.ts, docs/connectors/crm.md). Reads only: no route here writes a line or a document.

     GET  /api/v3/crm/views                       -> { views: [{ id, label }] }
          the views of the CRM connector; [] when it offers none (no views()). The connector did not load, failed or answered
          a wrong shape: { views: [], error: <code> }, so the page keeps its own views.
     GET  /api/v3/crm/view?id=<view>[&after=<cursor>]
                                                  -> { view: { id, label }, people: [{ id, name, headline, location, skills, positions }], next }
          one page of the people of one view; `next` (a cursor, or null at the last page) is passed back as `after`.
          A list line holds no mail and no history (the full person: GET /api/v3/crm/person).
          400 `invalid`: id missing or longer than 200 characters, after empty or longer than 500. 404 `not-found`: the connector
          offers no view of that id (or no views at all). 503 `unavailable`: the CRM did not answer or answered a wrong shape.

   Who may call: a signed-in person or the app's own token (401 otherwise); a person outside the app's group gets 403 (as crm.ts).
   Both are GET: they read only, so the origin rule of identity/gate.ts (a change only from the app's own pages) has nothing to refuse.
   Log lines: the route, a code and counts; never a name or a view's label. */

import type { Ctx } from "../../router.ts";
import type { CrmConnector, Person, View } from "../../../connectors/contracts/crm.ts";
/** What the routes use of the CRM connector. */
export type ViewsSource = Pick<CrmConnector, "label" | "views" | "viewPeople">;
import { faultOf } from "../../db/database.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { loadSettings } from "../../../settings/load.ts";
import { currentConnectors } from "../../../connectors/registry.ts";
import contract from "../../../connectors/contracts/crm.ts";

const BASE = "/api/v3/crm";
const LOG = "[app:v3-crm-views]";
const F = contract.functions;
export const LIMITS = Object.freeze({ id: 200, after: 500 });

/** The CRM connector of the installation, as the server's start loaded it (server/connectors/registry.ts). */
const fromSettings = async () => (await currentConnectors(loadSettings())).crm.connector;
let connectorOf: () => Promise<ViewsSource | null | undefined> = fromSettings;
/** Tests: the connector the routes use (a function answering it); null puts back the installation's. */
export function wireCrmViews(fn: (() => Promise<ViewsSource | null | undefined>) | null | undefined) {
  connectorOf = typeof fn === "function" ? fn : fromSettings;
}

async function caller(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read the views of the CRM");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

const log = (ctx: Ctx, route: string, code: string, counts: { [name: string]: number } = {}) =>
  console.info(
    `${LOG} req=${ctx.requestId} ${route}: ${code}${Object.entries(counts)
      .map(([k, v]) => ` ${k}=${v}`)
      .join("")}`
  );

/** The views of the connector checked by the contract: { connector, views } or { connector?, views: [], error }. */
async function viewsOf(
  ctx: Ctx,
  route: string
): Promise<{ connector?: ViewsSource | null; views: View[]; error?: string }> {
  let c: ViewsSource | null | undefined;
  try {
    c = await connectorOf();
  } catch (e) {
    log(ctx, route, "not-loaded");
    return { views: [], error: "unavailable" };
  }
  if (!c || typeof c.views !== "function") return { connector: c, views: [] };
  let out;
  try {
    out = await c.views({});
  } catch (e) {
    log(ctx, route, `views-${faultOf(e).code ?? "error"}`);
    return { connector: c, views: [], error: faultOf(e).code ?? "unavailable" };
  }
  const p = F.views.output.safeParse(out);
  if (!p.success) {
    log(ctx, route, "views-wrong-shape");
    return { connector: c, views: [], error: "unavailable" };
  }
  return { connector: c, views: p.data };
}

/** The query checked: { id, after } or ctx.fail("invalid"). */
function viewQuery(ctx: Ctx) {
  const id = ctx.query?.get?.("id");
  if (typeof id !== "string" || !id.trim()) ctx.fail("invalid", "id is the id of a view", "id");
  if (id.length > LIMITS.id) ctx.fail("invalid", `id is at most ${LIMITS.id} characters`, "id");
  const after = ctx.query.get("after");
  if (after !== null && (after === "" || after.length > LIMITS.after))
    ctx.fail("invalid", `after is the next of the page before, 1 to ${LIMITS.after} characters`, "after");
  return { id: id.trim(), after: after ?? undefined };
}

/** A person of a view as a list line: the contract's person with no mail and no history. */
const lineOf = ({ id, name, headline, location, skills, positions }: Person) => ({
  id,
  name,
  headline,
  location,
  skills,
  positions
});

export const routes = [
  {
    method: "GET",
    path: `${BASE}/views`,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const r = await viewsOf(ctx, "views");
      if (!r.error) log(ctx, "views", "ok", { views: r.views.length });
      return { views: r.views, ...(r.error ? { error: r.error } : {}) };
    }
  },
  {
    method: "GET",
    path: `${BASE}/view`,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const q = viewQuery(ctx);
      const r = await viewsOf(ctx, "view");
      if (r.error) ctx.fail("unavailable", "the CRM did not answer: try again in a moment");
      const view = r.views.find(v => v.id === q.id);
      if (!view || typeof r.connector?.viewPeople !== "function") {
        log(ctx, "view", "not-found");
        ctx.fail("not-found", "the CRM offers no view of this id", "id");
      }
      let out;
      try {
        out = await r.connector.viewPeople(q.after === undefined ? { id: view.id } : { id: view.id, after: q.after });
      } catch (e) {
        log(ctx, "view", faultOf(e).code ?? "error");
        if (faultOf(e).code === "not-found") ctx.fail("not-found", "the CRM offers no view of this id", "id");
        if (faultOf(e).code === "invalid") ctx.fail("invalid", "the CRM did not take this page cursor", "after");
        ctx.fail("unavailable", "the CRM did not answer: try again in a moment");
      }
      const p = F.viewPeople.output.safeParse(out);
      if (!p.success) {
        log(ctx, "view", "wrong-shape");
        ctx.fail("unavailable", "the CRM answered the people of the view in a wrong shape");
      }
      log(ctx, "view", "ok", { returned: p.data.items.length, more: p.data.next ? 1 : 0 });
      return { view, people: p.data.items.map(lineOf), next: p.data.next };
    }
  }
];
