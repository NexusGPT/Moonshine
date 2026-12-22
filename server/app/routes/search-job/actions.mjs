/* POST /api/actions/start-search-job { needId }: starts (or returns) the background search of a need.
   Identity first (requireRole member: a partner passes), the contract's input check (never coerced), then the job. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { Database } from "../../db/database.mjs" */
import { requireRole } from "../../identity/index.mjs";
import { parseActionInput, ERROR_STATUS } from "../../../../src/contracts/index.mjs";
import { publish } from "../../stream/index.mjs";
import { NeedActionError } from "../../usecases/need/need-access.mjs";
import { startSearchJob, resumeOpenJobs, defaultSteps } from "../../jobs/search-score/index.mjs";

const LOG = "[app:search-job]";
const NAME = "start-search-job";

/** @type {Promise<unknown> | null} */
let resumed = null;
function resumeOnce(/** @type {Database} */ db) {
  if (!resumed) {
    resumed = resumeOpenJobs({ db, publish, steps: defaultSteps }).catch(e => {
      console.error(`${LOG} resume failed: ${e?.stack ?? e}`);
      resumed = null;
    });
  }
  return resumed;
}

const refusal = (
  /** @type {Ctx} */ ctx,
  /** @type {import("../../router.mjs").ErrorCode} */ code,
  /** @type {string} */ message,
  /** @type {string | null} */ field
) => {
  ctx.json(ERROR_STATUS[code] ?? 500, { ok: false, action: NAME, error: { code, message, field } });
  return undefined;
};

async function handler(/** @type {Ctx} */ ctx) {
  const me = await requireRole(ctx, "member");
  if (!me) return undefined;
  await resumeOnce(ctx.db);
  const parsed = parseActionInput(NAME, await ctx.readJson());
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.length ? String(issue.path[0]) : null;
    return refusal(ctx, "invalid", field ? `${field}: ${issue.message}` : issue.message, field);
  }
  try {
    return await startSearchJob({
      db: ctx.db,
      memberId: me.member.id,
      input: parsed.data,
      publish,
      steps: defaultSteps
    });
  } catch (e) {
    if (!(e instanceof NeedActionError)) throw e;
    return refusal(ctx, e.code, e.message, e.field ?? null);
  }
}

export const routes = [{ method: "POST", path: "/api/actions/start-search-job", handler }];
