/* Contract tests of the team part, against the real router over real HTTP on a scratch database
   `zz_api_team_<pid>_<hex>` this file creates, migrates, seeds with state J12 and drops.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/routes/team/*.test.mjs'
   DATABASE_URL only names the server: nothing is written to that database itself. Every value typed here is invented. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../../db/index.mjs";
import { createAppRouter } from "../../router.mjs";
import { loadState } from "../../seed/index.mjs";
import { RULE_REASONS } from "../../domain/ranking/constants.mjs";
import {
  teamReadSchema,
  teamsReadSchema,
  memberReadSchema,
  rulesReadSchema
} from "../../../../src/contracts/screens/api-team.mjs";
import { readTeam } from "../../usecases/team/read-team.mjs";
import { readTeams } from "../../usecases/team/read-teams.mjs";
import { readMember } from "../../usecases/team/read-member.mjs";
import { readRules } from "../../usecases/team/read-rules.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.mjs");
const PARTNER = "partner-helene";
const member = "member-ruben";
const OTHER_TEAM_MEMBER = "member-joris";
const HOME_TEAM = "team-harbour";
const OTHER_TEAM = "team-delta";
const BRAM = "person-bram";

let adminUrl, scratchName, db, server, base;

/** @param {string} who */
const as = who => ({ "x-app-test-person": who });
/** @param {string} method @param {string} pathname @param {string | null | undefined} who @param {unknown} [body] */
async function call(method, pathname, who, body) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: { ...(who ? as(who) : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, sql: res.headers.get("x-app-sql") };
}
const act = (name, who, body) => call("POST", `/api/actions/${name}`, who, body);
const screen = (id, who, qs = "") => call("GET", `/api/screens/${id}${qs}`, who);
const count = async (table, where = "true", params = []) =>
  Number((await db.query(`select count(*)::int as n from ${table} where ${where}`, params)).rows[0].n);

/** The Monday after today, in the database's calendar. */
const nextMonday = async () =>
  (await db.query("select to_char(current_date + (8 - extract(isodow from current_date)::int), 'YYYY-MM-DD') as d"))
    .rows[0].d;
const yesterday = async () => (await db.query("select to_char(current_date - 1, 'YYYY-MM-DD') as d")).rows[0].d;

/** A db port that counts the statements one read runs. */
const counting = () => {
  let n = 0;
  return {
    port: {
      query: (t, p) => {
        n += 1;
        return db.query(t, p);
      }
    },
    n: () => n
  };
};

describe("api-team", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl, "DATABASE_URL is not set: these tests need the local Postgres");
    assert.ok(["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname), "tests run on the local Postgres only");
    scratchName = `zz_api_team_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(adminUrl);
    u.pathname = `/${scratchName}`;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratchName}"`);
    await admin.end();
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: u.toString() },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    db = createDatabase({ connectionString: u.toString(), applicationName: "app-api-team-test" });
    await loadState("J12", { db, now: new Date(), env: { APP_TWIN: "1" } });
    const router = await createAppRouter({ db, twin: true, roots: [HERE] });
    assert.deepEqual(router.report().failed, [], "every team route file loads");
    server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  });

  after(async () => {
    if (server)
      await new Promise(resolve => {
        server.closeAllConnections();
        server.close(resolve);
      });
    if (db) await db.close();
    if (!scratchName) return;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratchName}" with (force)`);
    const left = await admin.query("select count(*)::int as n from pg_database where datname = $1", [scratchName]);
    await admin.end();
    assert.equal(left.rows[0].n, 0, "no scratch database of this part is left");
  });

  it("no identity: every read and action answers 401", async () => {
    for (const s of ["team", "teams", "member", "rules"]) assert.equal((await screen(s, null)).status, 401, s);
    assert.equal((await act("create-team", null, {})).status, 401);
  });

  it("the four screen reads answer their schema, each with ONE statement for its data", async () => {
    /** @type {[string, import("zod").ZodType, string][]} */
    const reads = [
      ["team", teamReadSchema, ""],
      ["teams", teamsReadSchema, ""],
      ["member", memberReadSchema, `?member=${member}`],
      ["rules", rulesReadSchema, ""]
    ];
    for (const [id, schema, qs] of reads) {
      const r = await screen(id, PARTNER, qs);
      assert.equal(r.status, 200, `${id}: ${JSON.stringify(r.body)}`);
      assert.ok(schema.safeParse(r.body).success, `${id} matches ScreenRead<${id}>`);
      assert.equal(r.sql, "2", `${id}: the identity statement plus one statement for the screen`);
    }
    /** @type {[string, (p: Parameters<typeof readTeam>[0]) => Promise<unknown>][]} */
    const runs = [
      ["team", p => readTeam(p, HOME_TEAM)],
      ["teams", p => readTeams(p, HOME_TEAM)],
      ["member", p => readMember(p, member)],
      ["rules", p => readRules(p)]
    ];
    for (const [name, run] of runs) {
      const c = counting();
      await run(c.port);
      assert.equal(c.n(), 1, `${name}: one statement`);
    }
  });

  it("team, teams and member carry what the drawings and journeys read", async () => {
    const team = (await screen("team", PARTNER)).body.data;
    assert.equal(team.team.name, "Team Harbour");
    assert.equal(team.team.partner.name, "Hélène Ter Borcht");
    assert.equal(team.viewer.canEdit, true);
    const ruben = team.members.find(m => m.memberId === member);
    assert.equal(ruben.name, "Ruben Oostkamp");
    assert.deepEqual(
      ruben.industries.map(i => i.industry),
      ["Rail"]
    );
    assert.equal(ruben.accounts.total, 3);
    assert.equal(ruben.week.interviewTarget, 5);
    assert.ok(!team.members.some(m => m.memberId === OTHER_TEAM_MEMBER), "a member of another team is not in My team");
    const memberView = (await screen("team", member)).body.data;
    assert.equal(memberView.viewer.canEdit, false, "a member reads the team, never edits");
    const other = (await screen("team", PARTNER, `?t=${OTHER_TEAM}`)).body.data;
    assert.equal(other.viewer.canEdit, false, "another team opens read only");
    assert.ok(other.members.some(m => m.memberId === OTHER_TEAM_MEMBER));
    assert.equal((await screen("team", PARTNER, "?t=team-none")).status, 404);
    const teams = (await screen("teams", PARTNER)).body.data;
    const harbour = teams.teams.find(t => t.id === HOME_TEAM);
    assert.equal(harbour.partner.name, "Hélène Ter Borcht");
    assert.equal(harbour.mine, true);
    assert.ok(teams.teams.some(t => t.id === OTHER_TEAM));
    assert.equal(teams.totals.teams, teams.teams.length);
    const memberScreen = (await screen("member", PARTNER, `?member=${member}`)).body.data;
    assert.equal(memberScreen.member.name, "Ruben Oostkamp");
    assert.equal(memberScreen.member.team.id, HOME_TEAM);
    assert.ok(memberScreen.moveTargets.some(t => t.id === OTHER_TEAM));
    assert.ok(!memberScreen.moveTargets.some(t => t.id === HOME_TEAM));
  });

  it("a member is refused on each partner action, with the reason, and nothing is written", async () => {
    const tables = ["member", "membership", "member_industry", "alert", "rule_of_contact", "team", "client", "entity"];
    const before = await Promise.all(tables.map(t => count(t)));
    /** @type {[string, unknown, string][]} */
    const cases = [
      [
        "save-member-industry",
        { memberId: member, industry: "Shipping", focus: null },
        "Only a partner changes the team."
      ],
      [
        "move-membership",
        { memberId: member, teamId: OTHER_TEAM, role: "member", effectiveFrom: await nextMonday() },
        "Only a partner changes the team."
      ],
      [
        "add-member",
        { name: "Ada Brouwersveld", nexusIdentity: "ada.zz@invented.invalid", teamId: HOME_TEAM, industries: [] },
        "Only a partner changes the team."
      ],
      ["remind-alert", { memberId: member, kind: "remind" }, "Only a partner changes the team."],
      [
        "add-rule-of-contact",
        {
          target: { kind: "person", personId: BRAM },
          reason: "Asked not to be contacted",
          scope: "firm",
          teamId: null
        },
        "Only a partner changes rules."
      ],
      ["create-team", { name: "Team Zz", entityId: "ent-main", partnerId: null }, "Only a partner changes the team."],
      [
        "add-client",
        { name: "Zz Invented Works", unit: "Zz", decider: null, ownClient: true },
        "Only a partner changes the team."
      ],
      ["update-client", { clientId: "client-zz", decider: "Zz" }, "Only a partner changes the team."],
      ["remove-client", { clientId: "client-zz" }, "Only a partner changes the team."]
    ];
    for (const [name, body, reason] of cases) {
      const r = await act(name, member, body);
      assert.equal(r.status, 403, name);
      assert.deepEqual(r.body, { error: { code: "forbidden", message: reason, field: null } }, name);
    }
    assert.deepEqual(await Promise.all(tables.map(t => count(t))), before, "no row written by a refused action");
  });

  it("a partner edits a member's industries; the same word again changes the focus, not a second row", async () => {
    const r = await act("save-member-industry", PARTNER, { memberId: member, industry: "Energy", focus: null });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.ok, true);
    assert.deepEqual(
      r.body.changes.map(c => [c.field, c.before, c.after]),
      [["industry", null, "Energy"]]
    );
    const read = async () => (await screen("member", PARTNER, `?member=${member}`)).body.data.member.industries;
    assert.deepEqual((await read()).map(i => i.industry).sort(), ["Energy", "Rail"]);
    const again = await act("save-member-industry", PARTNER, {
      memberId: member,
      industry: "energy",
      focus: "Offshore wind"
    });
    assert.equal(again.status, 200);
    assert.equal(await count("member_industry", "member_id = $1", [member]), 2);
    assert.equal((await read()).find(i => i.industry === "Energy").focus, "Offshore wind");
    const foreign = await act("save-member-industry", PARTNER, {
      memberId: OTHER_TEAM_MEMBER,
      industry: "Energy",
      focus: null
    });
    assert.equal(foreign.status, 403, "a partner changes only their own team");
    assert.equal(
      (await act("save-member-industry", PARTNER, { memberId: member, industry: "", focus: null })).status,
      400
    );
  });

  it("a partner moves a member from an effective date; the member stays in the team until then", async () => {
    const monday = await nextMonday();
    const past = await act("move-membership", PARTNER, {
      memberId: member,
      teamId: OTHER_TEAM,
      role: "member",
      effectiveFrom: await yesterday()
    });
    assert.equal(past.status, 422);
    assert.equal(past.body.error.field, "effectiveFrom");
    const r = await act("move-membership", PARTNER, {
      memberId: member,
      teamId: OTHER_TEAM,
      role: "member",
      effectiveFrom: monday
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const ruben = (await screen("team", PARTNER)).body.data.members.find(m => m.memberId === member);
    assert.ok(ruben, "still in My team before the effective date");
    assert.deepEqual(ruben.moving, { teamId: OTHER_TEAM, teamName: "Team Delta", effectiveFrom: monday });
    assert.equal(await count("membership", "member_id = $1", [member]), 2, "the old membership stays: a history");
    assert.equal(
      (
        await act("move-membership", PARTNER, {
          memberId: member,
          teamId: OTHER_TEAM,
          role: "member",
          effectiveFrom: monday
        })
      ).status,
      409
    );
  });

  let pendingId;
  it("a partner adds a pending member to their team; a taken identity and another team are refused", async () => {
    const before = await count("member");
    const r = await act("add-member", PARTNER, {
      name: "Ada Brouwersveld",
      nexusIdentity: "ada.brouwersveld@invented.invalid",
      teamId: HOME_TEAM,
      industries: ["Energy", "energy", "Rail"]
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    pendingId = r.body.changes.find(c => c.record === "member").id;
    assert.equal(await count("member"), before + 1);
    const team = (await screen("team", PARTNER)).body.data;
    const ada = team.members.find(m => m.memberId === pendingId);
    assert.equal(ada.pending, true);
    assert.equal(team.totals.pending, 1);
    assert.deepEqual(ada.industries.map(i => i.industry).sort(), ["Energy", "Rail"]);
    const member = (await screen("member", PARTNER, `?member=${pendingId}`)).body.data.member;
    assert.equal(member.pending, true);
    assert.equal(member.nexusIdentity, "ada.brouwersveld@invented.invalid");
    const dup = await act("add-member", PARTNER, {
      name: "Ada Twee",
      nexusIdentity: "ada.brouwersveld@invented.invalid",
      teamId: HOME_TEAM,
      industries: []
    });
    assert.equal(dup.status, 409);
    const foreign = await act("add-member", PARTNER, {
      name: "Ada Drie",
      nexusIdentity: "ada.drie@invented.invalid",
      teamId: OTHER_TEAM,
      industries: []
    });
    assert.equal(foreign.status, 403);
    assert.equal(await count("member"), before + 1);
  });

  it("a remind writes exactly one alert, for that member, naming the partner", async () => {
    const before = await count("alert");
    const r = await act("remind-alert", PARTNER, { memberId: pendingId, kind: "remind" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(await count("alert"), before + 1);
    const a = (await db.query("select member_id, kind, target, read from alert where id = $1", [r.body.changes[0].id]))
      .rows[0];
    assert.deepEqual(a, {
      memberId: pendingId,
      kind: "remind",
      target: { record: "member", id: PARTNER },
      read: false
    });
    const ada = (await screen("team", PARTNER)).body.data.members.find(m => m.memberId === pendingId);
    assert.equal(ada.lastRemindedAt, r.body.at);
    assert.equal((await act("remind-alert", PARTNER, { memberId: pendingId, kind: "reply" })).status, 400);
    assert.equal((await act("remind-alert", PARTNER, { memberId: OTHER_TEAM_MEMBER, kind: "remind" })).status, 403);
    assert.equal(await count("alert"), before + 1);
  });

  it("a partner writes a rule of contact; it shows with the reason and who set it; twice is refused", async () => {
    const rulesBefore = (await screen("rules", PARTNER)).body.data;
    assert.equal(rulesBefore.clientRule.text, RULE_REASONS.atClient);
    assert.ok(rulesBefore.addable.some(p => p.id === BRAM));
    const body = {
      target: { kind: "person", personId: BRAM },
      reason: "Asked on 12 November not to be contacted again",
      scope: "firm",
      teamId: null
    };
    const r = await act("add-rule-of-contact", PARTNER, body);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const rules = (await screen("rules", member)).body.data;
    const row = rules.rules.find(x => x.target.kind === "person" && x.target.personId === BRAM);
    assert.equal(row.target.name, "Bram Lievensdaele");
    assert.equal(row.reason, body.reason);
    assert.equal(row.setBy.name, "Hélène Ter Borcht");
    assert.equal(rules.viewer.canEdit, false, "a member reads the rules only");
    assert.ok(!rules.addable.some(p => p.id === BRAM));
    assert.equal((await act("add-rule-of-contact", PARTNER, body)).status, 409);
    assert.equal(
      (await act("add-rule-of-contact", PARTNER, { ...body, scope: "team", teamId: OTHER_TEAM })).status,
      403
    );
    assert.equal(
      (await act("add-rule-of-contact", PARTNER, { ...body, target: { kind: "person", personId: "person-none" } }))
        .status,
      404
    );
  });

  it("a partner creates a team with 0 members; entities are read only", async () => {
    const entities = await count("entity");
    const teams = (await screen("teams", PARTNER)).body.data;
    assert.ok(teams.entities.length > 0);
    assert.ok(teams.partners.some(p => p.memberId === PARTNER));
    const r = await act("create-team", PARTNER, {
      name: "Team Zz Invented",
      entityId: teams.entities[0].id,
      partnerId: PARTNER
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const after = (await screen("teams", PARTNER)).body.data.teams.find(t => t.name === "Team Zz Invented");
    assert.equal(after.members, 0);
    assert.equal(after.partner.name, "Hélène Ter Borcht");
    assert.equal((await screen("team", PARTNER)).body.data.team.id, HOME_TEAM, "the partner keeps their own team");
    assert.equal(
      (await act("create-team", PARTNER, { name: "team zz invented", entityId: teams.entities[0].id, partnerId: null }))
        .status,
      409
    );
    const unknown = await act("create-team", PARTNER, {
      name: "Team Zz Other",
      entityId: "ent-zz-unknown",
      partnerId: null
    });
    assert.equal(unknown.status, 404);
    assert.equal(await count("entity"), entities, "no action creates an entity");
  });

  it("a partner adds, edits and removes a client of the unit's list; removal is a state change that can be undone", async () => {
    const unit = (await screen("team", PARTNER)).body.data.viewer.unit;
    assert.ok(unit, "the partner has a unit");
    const added = await act("add-client", PARTNER, { name: "Zz Invented Works", unit, decider: null, ownClient: true });
    assert.equal(added.status, 200, JSON.stringify(added.body));
    const id = added.body.changes[0].id;
    const clientRow = async () => (await screen("rules", PARTNER)).body.data.clientRule.clients.find(c => c.id === id);
    assert.equal((await clientRow()).ownClient, true);
    assert.equal(
      (await act("add-client", PARTNER, { name: "zz invented works", unit, decider: null, ownClient: true })).status,
      409
    );
    assert.equal(
      (
        await act("add-client", PARTNER, {
          name: "Zz Elsewhere",
          unit: `${unit} other`,
          decider: null,
          ownClient: true
        })
      ).status,
      403
    );
    const edited = await act("update-client", PARTNER, { clientId: id, decider: "Zz Decider" });
    assert.equal(edited.status, 200, JSON.stringify(edited.body));
    assert.equal((await clientRow()).decider, "Zz Decider");
    const rows = await count("client");
    const removed = await act("remove-client", PARTNER, { clientId: id });
    assert.equal(removed.status, 200, JSON.stringify(removed.body));
    assert.equal(await count("client"), rows, "the row is never deleted");
    assert.equal((await clientRow()).ownClient, false);
    assert.equal((await act("remove-client", PARTNER, { clientId: id })).status, 409);
    const back = await act("update-client", PARTNER, { clientId: id, ownClient: true });
    assert.equal(back.status, 200);
    assert.equal((await clientRow()).ownClient, true, "the removal is undone");
    assert.equal(
      (await act("update-client", PARTNER, { clientId: id })).status,
      400,
      "an edit changes at least one field"
    );
  });
});
