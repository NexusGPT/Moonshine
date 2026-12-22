/* GET /api/stream, in the router's format (server/app/router.mjs header).
   Who the person is comes from `resolvePerson(ctx)`, injected: it returns a person id,
   or null for no identity (401 `unauthenticated`). */

import { STREAM_API } from "../../../src/contracts/index.mjs";
import { SID_RE } from "./constants.mjs";

const DIGITS = /^\d{1,16}$/;

/**
 * What the route reads of a request.
 * @typedef {{ req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, query: URLSearchParams, requestId: string, twin?: boolean, fail: (code: string, message: string, field?: string | null) => never }} StreamCtx
 * @param {{ hub: ReturnType<typeof import('./hub.mjs').createStreamHub>, resolvePerson: (ctx: StreamCtx) => string | null | Promise<string | null> }} deps
 */
export function createStreamRoutes({ hub, resolvePerson }) {
  async function handler(/** @type {StreamCtx} */ ctx) {
    const personId = await resolvePerson(ctx);
    if (!personId) ctx.fail("unauthenticated", "sign in to open the live stream");

    const sid = ctx.query.get("sid");
    if (!sid || !SID_RE.test(sid)) ctx.fail("invalid", "sid must be 8 to 128 letters, digits, - or _", "sid");

    // EventSource sends Last-Event-ID itself on reconnect; a fresh page passes ?lastEventId=.
    const raw = ctx.req.headers["last-event-id"] ?? ctx.query.get("lastEventId");
    let lastEventId = null;
    if (raw !== undefined && raw !== null && raw !== "") {
      if (!DIGITS.test(String(raw))) ctx.fail("invalid", "Last-Event-ID must be a whole number", "lastEventId");
      lastEventId = Number(raw);
    }

    hub.connect({ personId, sid, lastEventId, req: ctx.req, res: ctx.res, requestId: ctx.requestId });
    // The answer is the open stream: nothing is returned (router: "Write to res yourself").
  }
  return [{ method: "GET", path: STREAM_API, handler }];
}
