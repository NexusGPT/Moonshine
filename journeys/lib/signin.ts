/* Runner part L3: a page signed in as a cast account (docs/TEST-PLAN.md, "The shared cast").

     signIn(page, account, { way?, password?, url?, stay? })  -> { account, name, email, way: "real" | "fixture" }; the page then shows Home (stay: true leaves it)
     signOut(page, { url? })
   The REAL way is the default: the sign-in connector's own addresses (the library under /api/auth/*: sign-in/email,
   and sign-up/email for the first account of an empty installation, then the Welcome address
   POST /api/welcome/first-team), through the page's own browser context, so its cookie jar keeps the session.
   A later account (R1, R2) is invited first by the first account on the Team side (POST /api/actions/add-member with
   the e-mail), then signs up through the same library address with the invitation code add-member answers once.
   The FIXTURE way is used only for a cast person the real sign-in cannot make: today L1, a second team lead, because an
   invitation makes a member and never a team lead (server/app/usecases/team/add-member.ts). It plants the
   person's member row (the cast name) and membership in the first team, then POST /api/test/sign-in with a fixture
   identity of journeys/fixtures/app/identities.json (the test identity: APP_TWIN=1 and MOONSHINE_TEST_HOOKS=1, this
   machine only). Each such use is listed in CAST below with its reason.
   Every name, e-mail and password here is invented. */

import { plantFor } from "./plant.ts";

export const CAST = {
  A0: {
    name: "Noor Example",
    email: "noor@example.com",
    way: "real",
    note: "the first account: administrator and team lead"
  },
  A5: {
    name: "Rhea Example",
    email: "rhea@example.com",
    way: "real",
    note: "the first account of an agency's own installation (its own copy)"
  },
  R1: {
    name: "Ilse Marvent",
    email: "ilse@example.com",
    way: "real",
    invite: true,
    fixture: "member-lena",
    role: "member",
    note: "a recruiter: invited by A0 on the Team side (add-member), then the real sign-up"
  },
  R2: {
    name: "Jodie Varn",
    email: "jodie@example.com",
    way: "real",
    invite: true,
    fixture: "member-ruben",
    role: "member",
    note: "a recruiter (the colleague): as R1"
  },
  L1: {
    name: "Bram Tollen",
    email: "bram@example.com",
    way: "fixture",
    fixture: "partner-helene",
    role: "partner",
    reason:
      "a second team lead: an invitation makes a member (add-member.ts, role member), never a team lead, and no other path makes one"
  }
};
export const PASSWORD = "invented-password-of-the-journeys-7c2e";
export const FIRST_TEAM = "Invented agency team";
export const HOME = "/app/ui/index.html";

const baseOf = (page, fallback) => {
  try {
    const u = new URL(page.url());
    if (u.protocol === "http:") return u.origin;
  } catch {
    /* about:blank */
  }
  return fallback;
};

type Answer = {
  message?: string;
  code?: string;
  data?: { team?: { id?: string } };
  error?: { message?: string; code?: string };
  once?: { code?: string };
};

async function post(request, base, path, body) {
  const r = await request.post(`${base}${path}`, {
    data: body,
    headers: { origin: base, "content-type": "application/json" },
    failOnStatusCode: false
  });
  let json: Answer | null = null;
  try {
    json = await r.json();
  } catch {
    json = null;
  }
  return { status: r.status(), json };
}

/** A0 (the first account, team lead) invites who.email into A0's team: sign-in, the team read, add-member. Its own
    cookie jar (plain fetch), so the page's context keeps no A0 session. A 409 "already invited" is accepted. */
async function inviteByFirstAccount(base, who) {
  const call = async (method, path, body, cookie?) => {
    const r = await fetch(`${base}${path}`, {
      method,
      headers: { origin: base, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    let json: Answer | null = null;
    try {
      json = await r.json();
    } catch {
      json = null;
    }
    return { status: r.status, json, cookies: r.headers.getSetCookie ? r.headers.getSetCookie() : [] };
  };
  const a0 = CAST.A0;
  const s = await call("POST", "/api/auth/sign-in/email", { email: a0.email, password: PASSWORD });
  if (s.status !== 200)
    throw new Error(
      `app.signIn: the first account could not sign in to invite ${who.email} (${s.status}): sign A0 in once first`
    );
  const cookie = s.cookies.map(c => c.split(";")[0]).join("; ");
  const t = await call("GET", "/api/screens/team", null, cookie);
  const teamId = t.json?.data?.team?.id;
  if (!teamId)
    throw new Error(`app.signIn: the first account's team was not read (GET /api/screens/team answered ${t.status})`);
  const add = await call(
    "POST",
    "/api/actions/add-member",
    { name: who.name, email: who.email, teamId, industries: [] },
    cookie
  );
  if (add.status !== 200 && add.status !== 409)
    throw new Error(
      `app.signIn: add-member refused the invitation of ${who.email} (${add.status}: ${add.json?.error?.message ?? "no message"})`
    );
  await call("POST", "/api/auth/sign-out", {}, cookie);
  // the invitation code, answered once by add-member (once.code); the sign-up sends it in its body ("code")
  return add.json?.once?.code ?? null;
}

/** The first account A0 on an empty installation, through plain fetch (its own cookies): sign-up, then the Welcome team. */
async function firstAccountByFetch(base) {
  const a0 = CAST.A0;
  const go = async (path, body, cookie?) =>
    fetch(`${base}${path}`, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body)
    });
  const up = await go("/api/auth/sign-up/email", { email: a0.email, password: PASSWORD, name: a0.name });
  if (up.status !== 200) throw new Error(`app.signIn: the first account's sign-up was refused (${up.status})`);
  const cookie = (up.headers.getSetCookie ? up.headers.getSetCookie() : []).map(c => c.split(";")[0]).join("; ");
  const team = await go("/api/welcome/first-team", { teamName: FIRST_TEAM }, cookie);
  if (team.status !== 200) throw new Error(`app.signIn: the Welcome address refused the first team (${team.status})`);
  await go("/api/auth/sign-out", {}, cookie);
}

/** The real way: sign in; on an empty installation, sign up the first account and make its team. */
async function realSignIn(request, base, who, password) {
  const tried = await post(request, base, "/api/auth/sign-in/email", { email: who.email, password });
  if (tried.status === 200) return;
  let open = await (await request.get(`${base}/api/welcome`, { failOnStatusCode: false })).json().catch(() => ({}));
  if (open?.firstAccountOpen === true && who.invite && password === PASSWORD) {
    // an invited cast person on an empty installation: the first account (A0) is made first, in a cookie jar of its own,
    // so the invited person never becomes the administrator
    await firstAccountByFetch(base);
    open = { firstAccountOpen: false };
  }
  if (open?.firstAccountOpen === true && password === PASSWORD) {
    const up = await post(request, base, "/api/auth/sign-up/email", { email: who.email, password, name: who.name });
    if (up.status !== 200)
      throw new Error(
        `app.signIn: the sign-up was refused (${up.status}: ${up.json?.message ?? up.json?.code ?? "no message"})`
      );
    const team = await post(request, base, "/api/welcome/first-team", { teamName: FIRST_TEAM });
    if (team.status !== 200)
      throw new Error(
        `app.signIn: the Welcome address refused the first team (${team.status}: ${team.json?.error?.message ?? "no message"})`
      );
    return;
  }
  if (password === PASSWORD && open?.firstAccountOpen === false && tried.status !== 200) {
    // a cast person with no account on a taken installation: a sign-up needs an invitation. The first account (A0, the
    // team lead) invites the e-mail on the Team side, through the app's own address POST /api/actions/add-member
    // (server/app/usecases/team/add-member.ts: with an e-mail the member row waits as the pending invitation), then the
    // person signs up through the library's own address.
    const code = who.invite ? await inviteByFirstAccount(base, who) : null;
    const up = await post(request, base, "/api/auth/sign-up/email", {
      email: who.email,
      password,
      name: who.name,
      ...(code ? { code } : {})
    });
    if (up.status === 200) return;
    throw new Error(
      `app.signIn: the sign-in was refused (${tried.status}) and the sign-up was refused (${up.status}: ${up.json?.message ?? up.json?.code ?? "no message"})`
    );
  }
  throw new Error(
    `app.signIn: the sign-in was refused (${tried.status}: ${tried.json?.message ?? tried.json?.code ?? "no message"})`
  );
}

/** The fixture way: the cast person's member row in the first team, then the test identity. */
async function fixtureSignIn(request, base, who, databaseUrl) {
  if (!databaseUrl) throw new Error("app.signIn: the fixture way needs the app's database (only the run's own app)");
  const db = plantFor(databaseUrl);
  try {
    let team = (await db.sql("select id from team where not sample order by id limit 1"))[0]?.id;
    if (!team) {
      // the first account makes the first team, through the real way, in a request context of its own
      await realSignIn(request, base, CAST.A0, PASSWORD);
      team = (await db.sql("select id from team where not sample order by id limit 1"))[0]?.id;
      await post(request, base, "/api/auth/sign-out", {});
    }
    if (!team) throw new Error("app.signIn: no first team to join");
    const memberId = `member-cast-${who.key}`;
    await db.sql(
      "insert into member (id, identity, identity_kind, name, unit, sample) values ($1, $2, 'nexus', $3, null, false) on conflict (id) do nothing",
      [memberId, who.fixture, who.name]
    );
    await db.sql(
      "insert into membership (id, member_id, team_id, role, effective_from, sample) values ($1, $2, $3, $4, current_date, false) on conflict (id) do nothing",
      [`mem-cast-${who.key}`, memberId, team, who.role]
    );
  } finally {
    await db.close();
  }
  const r = await post(request, base, "/api/test/sign-in", { identity: who.fixture });
  if (r.status !== 200)
    throw new Error(
      `app.signIn: the test identity refused ${who.key} (${r.status}: ${r.json?.error?.message ?? "the app runs without APP_TWIN=1 and MOONSHINE_TEST_HOOKS=1?"})`
    );
}

export function signInPart({ appUrl, databaseUrl }) {
  const signIn = async (
    page,
    account,
    {
      way,
      password = PASSWORD,
      url,
      stay = false
    }: { way?: string; password?: string; url?: string; stay?: boolean } = {}
  ) => {
    const cast = CAST[account];
    if (!cast) throw new Error(`app.signIn: no cast account ${account} (accounts: ${Object.keys(CAST).join(", ")})`);
    const who = { ...cast, key: account };
    const base = url ?? baseOf(page, appUrl);
    const use = way ?? cast.way;
    const request = page.context().request;
    if (use === "real") await realSignIn(request, base, who, password);
    else await fixtureSignIn(request, base, who, base === appUrl ? databaseUrl : null);
    // as after a person's own sign-in, the page lands on Home (the specs go on from there: "else page.goto(Home)")
    if (!stay) await page.goto(`${base}${HOME}`);
    return { account, name: cast.name, email: cast.email, way: use };
  };
  const signOut = async (page, { url }: { url?: string } = {}) => {
    const base = url ?? baseOf(page, appUrl);
    await post(page.context().request, base, "/api/auth/sign-out", {});
    await page.context().clearCookies();
  };
  return { signIn, signOut };
}
