/* The sample tells one story: each of the ten people has the same title, jobs, education, skills and languages in the
   people search's profile (connectors/people-search/sample/people.json with sample/roster.json), the planted profile of the
   need (data.json and x.found.0.json), the sample CRM and the page's own sample (public/app/ui/copy-sample.ts); each title
   names data work, for a need of a data engineer; and the CRM's copy of the need says the need's title and place.
   Invented data only. Run: node --test sample/state/sample-story.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (file: string) => JSON.parse(readFileSync(path.join(ROOT, file), "utf8"));
const roster = read("sample/roster.json").people;
const search = read("connectors/people-search/sample/people.json").people;
const data = read("sample/state/data.json").d;
const found = read("sample/state/x.found.0.json").d;
const added = read("sample/state/x.needs.json").d[0].added;
const crm = read("connectors/crm/sample/data/people.json").people;
const copy = readFileSync(path.join(ROOT, "public/app/ui/copy-sample.ts"), "utf8");

test("each person's title, jobs, education, skills and languages are the same in every part of the sample", () => {
  for (const r of roster) {
    const s = search[r.id],
      p = data.people.find((x: { roster: string }) => x.roster === r.id),
      f = found[p.id].person,
      c = crm[r.id];
    const jobs = [
      [r.headline, r.company, s.since],
      ...s.past.map((j: { title: string; company: string; from: string }) => [j.title, j.company, j.from])
    ];
    for (const planted of [p, f]) {
      assert.equal(planted.headline, r.headline, `${r.id}: the headline`);
      assert.equal(planted.current, `${r.headline} at ${r.company}`, `${r.id}: the current job`);
      assert.deepEqual(
        planted.positions.map((j: { title: string; company: string; from: number }) => [j.title, j.company, j.from]),
        jobs.map(([t, co, from]) => [t, co, Number(String(from).slice(0, 4))]),
        `${r.id}: the jobs`
      );
      assert.deepEqual(
        planted.education.map((e: { field: string; school: string }) => [e.field, e.school]),
        s.education.map((e: { field: string; school: string }) => [e.field, e.school]),
        `${r.id}: the education`
      );
      assert.deepEqual(planted.skills, s.skills, `${r.id}: the skills`);
      assert.deepEqual(
        planted.languages.map((l: { nameText: string }) => l.nameText),
        s.speaks.map((l: string[]) => l[0]),
        `${r.id}: the languages`
      );
    }
    assert.deepEqual(
      c.positions.map((j: { title: string; company: string; from: string }) => [j.title, j.company, j.from]),
      jobs,
      `${r.id}: the CRM's jobs`
    );
    assert.ok(
      copy.includes(`"${r.id}"`) && copy.includes(`"${r.headline}"`),
      `${r.id}: the page's own sample has the title`
    );
    assert.match(r.headline, /\b(data|reporting)\b/i, `${r.id}: the title names data work`);
  }
});

test("what the AI found on each person agrees with their own profile, and gives the score planted", () => {
  const POINTS: Record<string, number> = { met: 10, probable: 7, not_stated: 3, not_met: 0 };
  const w = read("sample/state/x.model.json").d.w;
  const passes: string[] = [];
  for (const p of data.people) {
    const seen: Array<{ criterion: string; status: string; evidence: string }> = p.evaluation;
    const profile = JSON.stringify([p.summary, p.positions.map((j: { description: string }) => j.description)]);
    assert.deepEqual(found[p.id].person.evaluation, seen, `${p.name}: the found record says the same`);
    for (const e of seen)
      assert.ok(
        e.status === "not_stated" || profile.includes(e.evidence),
        `${p.name}, ${e.criterion}: the quoted line`
      );
    const status = Object.fromEntries(seen.map(e => [e.criterion, e.status]));
    const language = p.skills.includes("SQL") && p.skills.includes("Python"); /* c2: SQL and one programming language */
    assert.equal(status.c2, language ? "met" : "not_met", `${p.name}: SQL and a programming language`);
    const points = POINTS[status.c3] * w.c3 + POINTS[status.c5] * w.c5;
    assert.equal(p.score, Math.round(points / 10), `${p.name}: the score`);
    assert.equal(found[p.id].person.score, p.score);
    assert.equal(
      added.find((a: { id: string }) => a.id === `id:${p.id}`).sc,
      p.score,
      `${p.name}: the score in the need`
    );
    if (status.c1 !== "not_met" && status.c2 !== "not_met") passes.push(p.name);
  }
  assert.deepEqual(passes, ["Ysolde Vantreck", "Corwin Halbeck", "Tobiah Quellmar", "Elric Mavendor"]);
});

test("the CRM's copy of the need says the need's title and place", () => {
  const need = data.need;
  const request = read("sample/crm/requests.json").requests.find(
    (x: { crmId: string }) => x.crmId === "need-brivane-1"
  );
  const own = read("connectors/crm/sample/data/clients.json")
    .clients.flatMap((c: { requests: Array<{ id: string }> }) => c.requests)
    .find((x: { id: string }) => x.id === "need-brivane-1");
  assert.equal(request.title, need.title);
  assert.equal(own.title, need.title);
  /* the people search's list of places knows Belgium, not its cities but Antwerp and Brussels (public/app/ui/lists.ts): the
     request's place is the one a first search can use, its text names the need's town */
  assert.equal(request.place, "Belgium");
  for (const d of [request.description, own.description]) assert.match(d, /\bGhent\b/);
  assert.match(need.text, /\bGhent\b/);
  assert.equal(request.description, own.description);
  assert.match(request.description, /three years/);
  assert.match(request.description, /Dutch and English/);
});

test("each client the demo's needs name is one of the clients its CRM lists, with those needs open", () => {
  const demo = readFileSync(path.join(ROOT, "public/app/_data/data.ts"), "utf8"),
    crmClients = readFileSync(path.join(ROOT, "public/app/ui/copy-sample-clients.ts"), "utf8"),
    clients = [...new Set([...demo.matchAll(/^ {10}"client": "([^"]+)"/gm)].map(m => m[1]))];
  assert.equal(clients.length, 3);
  for (const c of clients) assert.ok(crmClients.includes(`"${c}"`), `${c} is a client of the sample CRM`);
  for (const [, title] of demo.matchAll(/^ {10}"need": "([^"]+)"/gm))
    assert.ok(crmClients.includes(`"${title}"`), `${title} is an open request there`);
});
