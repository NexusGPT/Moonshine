/* POST /api/actions/create-profile: a first sign-in creates its OWN Moonshine profile (the welcome screen,
   public/app/ui/screen-welcome.js). Use case: usecases/settings/create-profile.mjs.

   Who may call:
   - no identity                        -> 401 by the identity part (as every route);
   - outside the group                  -> 403 forbidden;
   - a caller Moonshine already holds a member row for (a member, a pending row, the probe-door person,
     a second click)                    -> 409 conflict "You already have a Moonshine profile.", nothing written;
   - a session person with no member row   -> the body { name, unit }, strict: any other key (a role, a partner
     flag, an id) is 400 naming it; name 1 to 120 characters after trimming.
   The Nexus user id comes from the session only. The write is one transaction; `record.changed` is published
   after the commit. The answer is the action envelope { ok: true, action, at, changes, undoId: null, screens }. */

/** @import { Ctx } from "../../router.mjs" */
import { faultOf } from "../../db/database.mjs";
/** @import { Database } from "../../db/database.mjs" */
import { z } from "zod";
import { ERROR_STATUS, changeSchema, screenIdSchema } from "../../../../src/contracts/index.mjs";
import { readPerson, requirePerson, ACCESS_NO_ACCESS } from "../../identity/index.mjs";
import { publish } from "../../stream/index.mjs";
import { SettingsRefusal } from "../../usecases/settings/index.mjs";
import { createProfile, CREATE_PROFILE_ACTION, ALREADY_HAS_PROFILE } from "../../usecases/settings/create-profile.mjs";
import { NO_ACCESS_MESSAGE } from "./_screen.mjs";

export const NAME_MAX = 120;
const SCREENS = ["home", "signin", "onboarding"];

export const createProfileInputSchema = z
  .object({
    name: z.string().trim().min(1, "name is empty").max(NAME_MAX, `name is longer than ${NAME_MAX} characters`),
    unit: z.string().trim().min(1, "unit is empty")
  })
  .strict();

/** The answer: the contract's success envelope, with this action's name (it is not in the shared ACTIONS list). */
const createProfileResultSchema = z
  .object({
    ok: z.literal(true),
    action: z.literal(CREATE_PROFILE_ACTION),
    at: z.string().datetime(),
    changes: z.array(changeSchema),
    undoId: z.null(),
    screens: z.array(screenIdSchema)
  })
  .strict();

function refuse(
  /** @type {Ctx} */ ctx,
  /** @type {import("../../router.mjs").ErrorCode} */ code,
  /** @type {string} */ message,
  /** @type {string | null} */ field = null
) {
  ctx.json(ERROR_STATUS[code], { ok: false, action: CREATE_PROFILE_ACTION, error: { code, message, field } });
  return undefined;
}

async function handler(/** @type {Ctx} */ ctx) {
  const p = await readPerson(ctx);
  if (!p) {
    await requirePerson(ctx); // no identity: the identity part answers 401 (no statement)
    return undefined;
  }
  if (p.access === ACCESS_NO_ACCESS) return refuse(ctx, "forbidden", NO_ACCESS_MESSAGE);
  if (p.member || !p.caller.userId) return refuse(ctx, "conflict", ALREADY_HAS_PROFILE);

  const parsed = createProfileInputSchema.safeParse(await ctx.readJson());
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.length
      ? String(issue.path[0])
      : issue.code === "unrecognized_keys"
        ? (issue.keys[0] ?? null)
        : null;
    const message =
      issue.code === "unrecognized_keys"
        ? `${field}: this field cannot be set`
        : `${field ?? "input"}: ${issue.message}`;
    return refuse(ctx, "invalid", message, field);
  }

  let done;
  try {
    done = await ctx.db.transaction(tx => createProfile(tx, p.caller.userId, parsed.data));
  } catch (e) {
    if (e instanceof SettingsRefusal) return refuse(ctx, e.code, e.message, e.field);
    throw e;
  }
  try {
    publish(done.memberId, {
      event: "record.changed",
      payload: { record: "member", id: done.memberId, screens: SCREENS }
    });
  } catch (e) {
    console.error(
      `[settings] req=${ctx.requestId} create-profile saved member ${done.memberId} but the live event failed: ${faultOf(e).message}`
    );
  }
  return createProfileResultSchema.parse({
    ok: true,
    action: CREATE_PROFILE_ACTION,
    at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    changes: done.changes,
    undoId: null,
    screens: SCREENS
  });
}

export const routes = [{ method: "POST", path: "/api/actions/create-profile", handler }];
