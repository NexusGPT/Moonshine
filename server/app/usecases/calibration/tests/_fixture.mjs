/* Test harness of api-calibration: a scratch database `zz_api_calibration_<pid>_<hex>` (created, migrated,
   loaded with seed state J2, dropped), invented people of one need, and the real router on a real HTTP server.
   Every person, company and line here is invented. */
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../../../db/index.mjs";
import { createAppRouter } from "../../../router.mjs";
import { loadState } from "../../../seed/index.mjs";
import { FACTORS } from "../../../../../src/contracts/index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../../migrations/run.mjs");
export const ROUTES = path.resolve(HERE, "../../../routes/calibration");
export const NOW = new Date("2026-12-03T10:00:00Z");
export const LENA = "member-lena";
export const NEED = "need-zz-cal";
export const SMALL_NEED = "need-zz-small";
export const CRIT = { studies: "crit-zz-studies", languages: "crit-zz-languages" };

/** Invented factor marks 0 to 4: person i, factor f, from a fixed linear congruential sequence. None null, so every factor can be informed. */
const MARKS = (() => {
  let x = 20261203;
  return Array.from({ length: 12 }, () =>
    FACTORS.map(() => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return Math.floor(x / 65536) % 5;
    })
  );
})();
export const markOf = (/** @type {number} */ i, /** @type {typeof FACTORS[number]} */ f) =>
  MARKS[i][FACTORS.indexOf(f)];
export const personId = (/** @type {string} */ need, /** @type {number} */ i) =>
  `${need}-p${String(i).padStart(2, "0")}`;

export async function scratch() {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is not set: these tests need postgres://app@127.0.0.1:54329/app_test");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("tests run on the local Postgres only");
  const name = `zz_api_calibration_${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const url = u.toString();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const m = spawnSync(process.execPath, [MIGRATE, "up"], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8"
  });
  if (m.status !== 0) throw new Error(`migrations failed: ${m.stderr}`);
  const db = createDatabase({ connectionString: url, applicationName: "app-api-calibration-test" });
  return {
    db,
    name,
    async drop() {
      await db.close();
      const a = new pg.Client({ connectionString: adminUrl });
      await a.connect();
      await a.query(`drop database if exists "${name}" with (force)`);
      await a.end();
    }
  };
}

/** Seed J2, then one need of Lena with `count` invented people, judged, each with a score computed with no level. */
export async function loadNeed(db, { need = NEED, count = 12, reset = true } = {}) {
  if (reset) await loadState("J2", { db, now: NOW, env: { APP_TWIN: "1" } });
  const at = NOW.toISOString();
  await db.query(
    `insert into need (id, client_text, client_id, unit, owner_member_id, deadline, status, decider, created_at, sample)
    values ($1, 'Invented client text for a contract manager.', null, null, $2, null, 'open', null, $3, true)`,
    [need, LENA, need === NEED ? at : "2026-12-01T09:00:00Z"]
  );
  for (const [factor, id] of Object.entries(CRIT)) {
    await db.query(
      `insert into criterion (id, need_id, text, priority, factor, origin, quote, confirmed_by_client, sample)
      values ($1, $2, $3, 'must-have', $4, 'added', null, false, true)`,
      [`${id}-${need}`, need, `Invented ${factor} criterion`, factor]
    );
  }
  for (let i = 0; i < count; i += 1) {
    const pid = personId(need, i);
    await db.query(
      `insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample)
      values ($1, $2, 'Testperson', 'Invented headline', $3::jsonb, null, $4::jsonb, $5::jsonb, $6::jsonb, null, $7, true)`,
      [
        pid,
        `Invented${i}`,
        JSON.stringify({ city: "Invented City", country: "BE" }),
        JSON.stringify([{ name: "French", level: null }]),
        JSON.stringify([
          {
            title: "Invented role",
            company: "Invented Company",
            location: null,
            startDate: "2020-01",
            endDate: null,
            description: null
          }
        ]),
        JSON.stringify(["Invented degree"]),
        at
      ]
    );
    const factorMarks = FACTORS.map(f => ({
      factor: f,
      mark: markOf(i, f),
      basisLine: `Invented line: ${f} mark ${markOf(i, f)}.`
    }));
    const marks = Object.values(CRIT).map(c => ({
      criterionId: `${c}-${need}`,
      status: "not stated",
      profileLine: null
    }));
    await db.query(
      `insert into evaluation (id, need_id, person_id, marks, traits, factor_marks, reason_line, computed_at, sample)
      values ($1, $2, $3, $4::jsonb, '[]'::jsonb, $5::jsonb, 'Invented reason.', $6, true)`,
      [`ev-${pid}`, need, pid, JSON.stringify(marks), JSON.stringify(factorMarks), at]
    );
  }
}

/** The real router (calibration routes only) on a real HTTP server, twin on. */
export async function serve(db) {
  const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
  if (router.report().failed.length) throw new Error(`route files failed: ${JSON.stringify(router.report().failed)}`);
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  const at = server.address();
  if (!at || typeof at === "string") throw new Error("the test server has no port");
  return {
    base: `http://127.0.0.1:${at.port}`,
    close: () =>
      new Promise(resolve => {
        server.closeAllConnections();
        server.close(() => resolve(undefined));
      })
  };
}

/** GET or POST as one person (the twin header names a Nexus identity). */
/** @param {string} base @param {string} method @param {string} pathname @param {{ as?: string, body?: unknown }} [options] */
export async function call(base, method, pathname, { as = LENA, body } = {}) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: { "x-app-test-person": as, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, sql: res.headers.get("x-app-sql") };
}

/** The invented member's rule: the person with more languages wins; a tie goes to more experience, then to A. */
export const ruleOfThumb = (/** @type {string} */ a, /** @type {string} */ b) => {
  const ia = Number(a.slice(-2));
  const ib = Number(b.slice(-2));
  const sa = markOf(ia, "languages") * 10 + markOf(ia, "experience");
  const sb = markOf(ib, "languages") * 10 + markOf(ib, "experience");
  return sa >= sb ? "a" : "b";
};
