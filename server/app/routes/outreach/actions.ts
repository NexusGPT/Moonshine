/* Actions of the outreach part: write-message-draft, approve-message-draft, send-message.
   Thin: who is calling, the contract's input check, the use case, then the stream events AFTER the
   write succeeded. Answer: ActionResult { ok, action, at, changes, undoId, screens } or
   { ok: false, action, error } with the error's status. */

import type { Ctx, ErrorCode } from "../../router.ts";
import type { Database } from "../../db/database.ts";
import type { ActionNameKey } from "../../../../src/contracts/index.ts";
/** What the use case is given beside the input: who asks, when, and the ports. */
export type Who = { memberId: string; teamId: string | null; now: Date } & typeof ports;
export type Refusal = { code: ErrorCode; message: string; field: string | null };
import { requireRole } from "../../identity/index.ts";
import { faultOf } from "../../db/database.ts";
import { publish } from "../../stream/index.ts";
import { loadSettings } from "../../../settings/load.ts";
import { currentConnectors } from "../../../connectors/registry.ts";
import { ACTIONS, ERROR_STATUS, parseActionInput } from "../../../../src/contracts/index.ts";
import { writeDrafts } from "../../usecases/outreach/write-drafts.ts";
import { approveDrafts } from "../../usecases/outreach/approve-drafts.ts";
import { sendDrafts } from "../../usecases/outreach/send-drafts.ts";
import { knownError } from "../../usecases/outreach/errors.ts";
import { messagingSend } from "../../usecases/outreach/messaging.ts";
import { writeMessageStep } from "../../usecases/outreach/write-step.ts";

const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

const messaging = async () => (await currentConnectors(loadSettings())).messaging.connector;

/** The ports, read at call time. writeMessage: the AI step write-message (write-step.ts). send: the messaging connector
    the settings name, as the server's start loaded it (server/connectors/registry.ts). live: whether that connector sends
    for real now; one without live() never does. */
const ports = {
  writeMessage: (input: Parameters<typeof writeMessageStep>[0]) => writeMessageStep(input),
  send: messagingSend(messaging),
  live: async () => (await (await messaging()).live?.({}))?.live === true
};

function action<N extends ActionNameKey>(
  name: N,
  run: (
    db: Database,
    input: import("zod").output<(typeof ACTIONS)[N]["input"]>,
    who: Who
  ) => Promise<{ events?: { event: string; payload: object }[]; changes: { record: string; id: string }[] }>
) {
  return async (ctx: Ctx) => {
    const me = await requireRole(ctx, "member");
    if (!me) return;
    const refuse = (error: Refusal) => ctx.json(ERROR_STATUS[error.code] ?? 500, { ok: false, action: name, error });
    let body;
    try {
      body = await ctx.readJson();
    } catch (e) {
      return refuse({ code: "invalid", message: faultOf(e).message ?? "", field: null });
    }
    const parsed = parseActionInput(name, body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return refuse({
        code: "invalid",
        message: `${issue.path.join(".") || "input"}: ${issue.message}`,
        field: issue.path[0] === undefined ? null : String(issue.path[0])
      });
    }
    const who = { memberId: me.member.id, teamId: me.team?.id ?? null, now: new Date(), ...ports };
    let out;
    try {
      out = await run(ctx.db, parsed.data, who);
    } catch (err) {
      const known = knownError(err);
      if (!known) throw err;
      console.error(`[app:outreach] req=${ctx.requestId} ${name} ${known.code}: ${known.message}`);
      return refuse(known);
    }
    for (const e of out.events ?? []) publish(me.member.id, e);
    for (const c of out.changes.filter(
      (x, i, all) => all.findIndex(y => y.record === x.record && y.id === x.id) === i
    )) {
      publish(me.member.id, {
        event: "record.changed",
        payload: { record: c.record, id: c.id, screens: [...ACTIONS[name].screens] }
      });
    }
    return {
      ok: true,
      action: name,
      at: stamp(),
      changes: out.changes,
      undoId: null,
      screens: [...ACTIONS[name].screens]
    };
  };
}

export const routes = [
  { method: "POST", path: "/api/actions/write-message-draft", handler: action("write-message-draft", writeDrafts) },
  {
    method: "POST",
    path: "/api/actions/approve-message-draft",
    handler: action("approve-message-draft", approveDrafts)
  },
  { method: "POST", path: "/api/actions/send-message", handler: action("send-message", sendDrafts) }
];
