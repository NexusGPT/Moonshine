/* The Welcome of an empty installation (use case: usecases/settings/welcome.ts).

   GET  /api/welcome             open before a sign-in (allow list of identity/gate.ts): { signIn: { way, label, start },
                                 firstAccountOpen, signUpCode: "setup" | "invitation" | null,
                                 signUpClosed: the one sentence of every refused sign-up,
                                 sample: whether the sample agency is offered, only where the settings name the CRM it is
                                 made for }. No record, no person.
   POST /api/welcome/first-team  the first account, signed in through the sign-in connector (its own address
                                 /api/auth/sign-up/email made the account; the connector makes the first account the
                                 administrator and refuses later ones without an invitation).
                                 Body { teamName, start } strict; start is "own" (when left out) or "sample".
                                 Only the connector's administrator, only while the installation holds no person:
                                 member + team + membership "partner" (team lead). With "sample", the sample agency
                                 (scripts/seed-sample.ts writeSample) in the same transaction: both or neither.
                                 401 no session, 403 not the administrator, 409 the first team exists, a second click or
                                 an installation that holds records already, 422 no sample with this CRM, 400 a bad body. */

import type { Ctx } from "../../router.ts";
import { z } from "zod";
import { ERROR_STATUS } from "../../../../src/contracts/index.ts";
import { resolveCaller } from "../../identity/index.ts";
import { unauthenticatedWords } from "../../identity/gate.ts";
import { loadSettings } from "../../../settings/load.ts";
import { signInInUse, accountOfRequest } from "../../identity/signin.ts";
import { SettingsRefusal } from "../../usecases/settings/index.ts";
import {
  createFirstTeam,
  firstAccountOpen,
  SAMPLE_NOT_WITH_THIS_CRM,
  SAMPLE_TOO_LATE
} from "../../usecases/settings/welcome.ts";
import { SIGN_UP_CLOSED } from "../../identity/invitations.ts";
import { listenPlan } from "../../identity/listen.ts";
import { seedsFor, writeSample } from "../../../../scripts/seed-sample.ts";

export const TEAM_NAME_MAX = 120;
export const NOT_ADMINISTRATOR = "Only the administrator of this installation creates its first team.";
/** The body of the first team. A caller that names no start gets own data: nothing invented is written unasked. */
export const firstTeamBody = z
  .object({
    teamName: z.string().trim().min(1, "teamName is empty").max(TEAM_NAME_MAX),
    start: z.enum(["own", "sample"]).default("own")
  })
  .strict();

const fail = (ctx: Ctx, code: import("../../router.ts").ErrorCode, message: string, field: string | null = null) => {
  ctx.json(ERROR_STATUS[code], { error: { code, message, field } });
  return undefined;
};

async function read(ctx: Ctx) {
  const s = signInInUse();
  const start =
    s && typeof s.connector.start === "function" ? await s.connector.start({ returnTo: "/app/ui/index.html" }) : null;
  const open = await firstAccountOpen(ctx.db);
  /* Which code a sign-up of this installation needs (hardening): the setup code for the first account of a start that
     listens beyond this machine, none for the first account on this machine only, an invitation code for every later one. */
  /* Asked of the accounts themselves (the sign-in library's table "user", step 0008), as the connector asks: between the
     first sign-up and the first team, firstAccountOpen is still true but a sign-up already needs an invitation. */
  const anyAccount = (await ctx.db.query('select exists (select 1 from "user") as taken')).rows[0].taken;
  const code = anyAccount ? "invitation" : listenPlan(process.env, 0).wide ? "setup" : null;
  /* label (round 2): the name the sign-in connector in use declares for itself ("Continue with <label>"), of that connector
     only: no other connector's name or label reaches a caller with no session. */
  const label = s && typeof s.connector.label === "string" ? s.connector.label : null;
  return {
    signIn: { way: s?.name ?? null, label, start },
    firstAccountOpen: open,
    signUpCode: code,
    signUpClosed: SIGN_UP_CLOSED,
    sample: seedsFor(loadSettings())
  };
}

async function firstTeam(ctx: Ctx) {
  const caller = await resolveCaller(ctx);
  if (!caller.userId) return fail(ctx, "unauthenticated", unauthenticatedWords(loadSettings().product.name));
  const account = await accountOfRequest(ctx.req);
  if (!account || account.administrator !== true) return fail(ctx, "forbidden", NOT_ADMINISTRATOR);
  const parsed = firstTeamBody.safeParse(await ctx.readJson());
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.length
      ? String(issue.path[0])
      : issue.code === "unrecognized_keys"
        ? (issue.keys[0] ?? null)
        : null;
    return fail(
      ctx,
      "invalid",
      issue.code === "unrecognized_keys"
        ? `${field}: this field cannot be set`
        : `${field ?? "input"}: ${issue.message}`,
      field
    );
  }
  const { teamName, start } = parsed.data;
  if (start === "sample" && !seedsFor(loadSettings())) return fail(ctx, "refused", SAMPLE_NOT_WITH_THIS_CRM, "start");
  const identity = caller.userId;
  const name = String(account.name || "").trim() || String(account.email || identity).split("@")[0];
  try {
    const { team, sample } = await ctx.db.transaction(async tx => {
      const team = await createFirstTeam(tx, { identity, name, teamName });
      if (start === "own") return { team, sample: null };
      const sample = await writeSample(tx);
      /* thrown, so the team goes too: the administrator chooses again with nothing half made */
      if (!sample.wrote) throw new SettingsRefusal("conflict", SAMPLE_TOO_LATE, "start");
      return { team, sample };
    });
    console.log(
      `[welcome] req=${ctx.requestId} first team start=${start}${sample ? ` documents=${sample.wrote} people=${sample.people} clients=${sample.companies} requests=${sample.requests}` : ""}`
    );
    return team;
  } catch (e) {
    if (e instanceof SettingsRefusal) return fail(ctx, e.code, e.message, e.field);
    throw e;
  }
}

export const routes = [
  { method: "GET", path: "/api/welcome", handler: read },
  { method: "POST", path: "/api/welcome/first-team", handler: firstTeam }
];
