/* The AI's reading of a person against the criteria of a need: one call per person (POST ai/score-person, the step judge-profile),
   one verdict per criterion with the profile line behind it. The verdicts are the only source of a score; weights, the order of the
   must-haves and the total are worked out from them in data.js, so a changed weight asks for nothing.
   Kept on the person: p.verdicts[<need>] = { sig, at, of: { <criterion id>: { status, ev } } }. sig is made of the criteria and the
   profile as sent: a changed criterion or profile is read again, the same one never twice. An answer replayed from the AI's sample
   cases is about somebody else and is never kept. No name, picture or contact detail is sent. */

/** @typedef {"met" | "probable" | "not_stated" | "not_met"} Status */
/** @typedef {{ status: Status, ev: string }} Verdict */
/** @typedef {{ sig: string, at: string, of: Record<string, Verdict> }} Reading */
/** @typedef {{ id: string, name?: string, def?: string, must?: boolean }} Criterion */
/** @typedef {{ id?: unknown, verdicts?: Record<string, Reading>, [field: string]: unknown }} Person */
/** @typedef {{ sample?: boolean, scores?: Array<{ status?: string, evidence?: string[] }> }} Answer */
/** @typedef {{ person: Record<string, unknown>, needTitle: string, criteria: Array<{ name: string, type: "hard" | "soft" }> }} Ask */

const SENT = [
  "headline",
  "summary",
  "location",
  "years_total",
  "positions",
  "education",
  "certifications",
  "skills",
  "languages"
];
/** @type {Record<string, Status>} */
const STATUS = { met: "met", likely: "probable", "not stated": "not_stated", "not met": "not_met" };
const AT_ONCE = 4;
/** Beside an empty ring: why a person has no score yet. */
export const UNREAD = "No score yet: the AI is reading this person against the criteria.";
export const NOAI = "No score: the AI reads and scores people. Connect one on Connections.";

/** What a criterion asks, in one text: its name, and its definition when that says more. @param {Criterion} c */
const textOf = c => {
  const name = String(c.name ?? "").trim(),
    def = String(c.def ?? "").trim();
  return def && def !== name ? `${name}: ${def}` : name;
};
/** @param {Person} p */
const profileOf = p => Object.fromEntries(SENT.filter(k => p[k] != null && p[k] !== "").map(k => [k, p[k]]));
/** A short stable hash (FNV-1a, 32 bits). @param {string} s */
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}
/** The signature last made for a person, with the values it was made of: a screen asks for it at every cell it draws.
    @type {WeakMap<Person, { of: unknown[], criteria: string, sig: string }>} */
const LAST = new WeakMap();
/** @param {Person} p @param {Criterion[]} criteria */
export function signature(p, criteria) {
  const asks = criteria.map(c => `${c.id}\t${textOf(c)}\t${c.must ? 1 : 0}`).join("\n"),
    of = SENT.map(k => p[k]),
    last = LAST.get(p);
  if (last && last.criteria === asks && last.of.every((v, i) => v === of[i])) return last.sig;
  const sig = hash(`${asks}\n${JSON.stringify(profileOf(p))}`);
  LAST.set(p, { of, criteria: asks, sig });
  return sig;
}

/** The verdict on one criterion, or null while the person is not read against these criteria as they are now.
    @param {Person} p @param {string} need @param {Criterion[]} criteria @param {string} id @returns {Verdict | null} */
export function verdictOf(p, need, criteria, id) {
  const r = p.verdicts?.[need];
  return r && r.sig === signature(p, criteria) ? (r.of[id] ?? null) : null;
}

/** A quoted line as it is kept: a long job description is cut at a word. @param {string} line */
const short = line => (line.length > 300 ? `${line.slice(0, 300).replace(/\s+\S*$/, "")} …` : line);

/** The verdicts of an answer, or null when it is no reading of this person (a sample, or not one verdict per criterion).
    @param {Answer | null | undefined} a @param {Criterion[]} criteria @returns {Record<string, Verdict> | null} */
export function verdictsFrom(a, criteria) {
  const scores = a?.scores ?? [];
  if (!a || a.sample === true || scores.length !== criteria.length) return null;
  /** @type {Record<string, Verdict>} */
  const of = {};
  for (const [i, c] of criteria.entries()) {
    const status = STATUS[scores[i].status ?? ""];
    if (!status) return null;
    of[c.id] = { status, ev: short(scores[i].evidence?.[0] ?? "") };
  }
  return of;
}

/** Reads people against a need in the background, a few at a time, each one once per page for the same criteria and profile.
    @param {{ ask: (body: Ask) => Promise<Answer>, read: (p: Person) => void, now?: () => Date }} o read: the person has new verdicts
    @returns {(people: Person[], need: { key: string, title: string }, criteria: Criterion[]) => Promise<void>} */
export function profileReader({ ask, read, now = () => new Date() }) {
  const asked = new Set();
  /** @type {Array<() => Promise<void>>} */
  const queue = [];
  let running = 0;
  /** @type {Array<() => void>} */
  let idle = [];
  const pump = () => {
    while (running < AT_ONCE && queue.length) {
      running++;
      queue
        .shift()?.()
        .finally(() => {
          running--;
          pump();
        });
    }
    if (!running && !queue.length) {
      for (const done of idle) done();
      idle = [];
    }
  };
  return (people, need, criteria) => {
    const list = criteria.filter(c => textOf(c));
    if (list.length)
      for (const p of people) {
        const sig = signature(p, list),
          key = `${p.id}|${need.key}|${sig}`;
        if (asked.has(key) || p.verdicts?.[need.key]?.sig === sig) continue;
        asked.add(key);
        queue.push(async () => {
          try {
            const of = verdictsFrom(
              await ask({
                person: profileOf(p),
                needTitle: need.title,
                criteria: list.map(c => ({ name: textOf(c), type: c.must ? "hard" : "soft" }))
              }),
              list
            );
            if (!of) return;
            p.verdicts = { ...p.verdicts, [need.key]: { sig, at: now().toISOString(), of } };
            read(p);
          } catch (e) {
            console.info(`[app verdicts] ${p.id}: ${e}`);
          }
        });
      }
    return new Promise(done => {
      idle.push(() => done());
      pump();
    });
  };
}

/** @type {Record<Status, string>} */
const SAID = { met: "Met", probable: "Likely", not_stated: "Not stated", not_met: "Not met" };
/** The reading of a criterion in one or two words, as every screen says it: r is the answer of X.model.read.
    @param {{ status: Status, pending?: boolean }} r */
export const saidOf = r => (r.pending ? "Not read yet" : SAID[r.status]);

/** Where a person stands on the must-haves: 0 none is open, 1 one is to check (the profile does not say), 2 one is failed.
    @param {Array<Status | undefined>} musts */
export const mustRank = musts => (musts.includes("not_met") ? 2 : musts.includes("not_stated") ? 1 : 0);

/** A name for a criterion typed as a sentence: its first words. The sentence itself stays the description the AI reads. @param {string} text */
export const nameOf = text => {
  const w = String(text).split(/[,.;]/)[0].trim().split(/\s+/).slice(0, 5).join(" ");
  return w ? w[0].toUpperCase() + w.slice(1) : "New criterion";
};
