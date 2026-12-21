/* Unipile's two calls into Moonshine. No person signs these: each address carries a token Moonshine signed. */

import {
  applyStateReport,
  checkToken,
  testConnection,
  CONNECTIONS,
  ConnectionsError
} from "../../usecases/connections/index.mjs";
import { deps, ports } from "./_deps.mjs";
import { failWith, isoNow } from "./_http.mjs";
import { productName } from "../../../settings/load.mjs";

const WHY = {
  CREDENTIALS: "the sign-in is no longer valid, sign in again",
  PERMISSIONS: "the access was withdrawn, sign in again",
  ERROR: "the sync stopped on an error",
  STOPPED: "the sync stopped",
  CONNECTING: "the account is still connecting",
  DELETED: "the account was removed at Unipile"
};
const text = v => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

function requireToken(ctx, purpose, subject) {
  const secretSet = text(deps.env[CONNECTIONS.NOTIFY_SECRET_VAR]);
  if (!secretSet)
    return ctx.fail(
      "unavailable",
      `Unipile is not configured: the environment variable ${CONNECTIONS.NOTIFY_SECRET_VAR} is not set`
    );
  if (!checkToken(purpose, subject, ctx.query.get("t"), deps.env))
    return ctx.fail("forbidden", `This callback address was not signed by ${productName()}`);
  return true;
}

/** The test that runs by itself after a sign-in (J7.2). Its result is a test line; a throw is logged. */
function selfTest(db, memberId, connectionId) {
  deps.lastSelfTest = testConnection(db, { memberId, connectionId, now: deps.now(), env: deps.env }, ports()).catch(
    err => {
      console.error(`${CONNECTIONS.LOG} self test after sign-in connection=${connectionId}: ${err?.message ?? err}`);
      return null;
    }
  );
  return deps.lastSelfTest;
}

export const routes = [
  {
    method: "POST",
    path: CONNECTIONS.NOTIFY_PATH,
    handler: async ctx => {
      const connectionId = text(ctx.query.get("c"));
      if (!connectionId) return ctx.fail("invalid", "The callback address names no account", "c");
      requireToken(ctx, "notify", connectionId);
      const body = await ctx.readJson();
      const status = text(body?.status);
      const accountId = text(body?.account_id);
      if (status !== "CREATION_SUCCESS" && status !== "RECONNECTED")
        return ctx.fail("invalid", `Unknown sign-in status ${status}`, "status");
      if (!accountId) return ctx.fail("invalid", "The sign-in report has no account id", "account_id");
      try {
        const r = await applyStateReport(
          ctx.db,
          {
            connectionId,
            storeAccountId: accountId,
            state: "connected",
            reason: null,
            at: isoNow(deps.now()),
            expectMemberId: text(body?.name) ?? ""
          },
          ports()
        );
        if (r.rows.length === 0) throw new ConnectionsError("not-found", "No such account", "c");
        if (r.refused) throw new ConnectionsError("forbidden", "The sign-in report names another member", "name");
        selfTest(ctx.db, r.rows[0].memberId, connectionId);
        return { ok: true, changed: r.changed.length };
      } catch (err) {
        return failWith(ctx, err);
      }
    }
  },
  {
    method: "POST",
    path: CONNECTIONS.STATUS_PATH,
    handler: async ctx => {
      requireToken(ctx, "status", "account-status");
      const body = await ctx.readJson();
      const accountId = text(body?.AccountStatus?.account_id);
      const word = text(body?.AccountStatus?.message);
      if (!accountId) return ctx.fail("invalid", "The status report has no account id", "account_id");
      if (!word) return ctx.fail("invalid", "The status report has no status", "message");
      const state = CONNECTIONS.STATUS_WORDS[word] ?? "out of date";
      const reason = state === "connected" ? null : `${word}: ${WHY[word] ?? "Unipile reports an unknown status"}`;
      const r = await applyStateReport(
        ctx.db,
        { messagingAccountId: accountId, state, reason, at: isoNow(deps.now()) },
        ports()
      );
      return { ok: true, accounts: r.rows.length, changed: r.changed.length };
    }
  }
];
