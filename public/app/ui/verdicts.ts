/* The AI's reading of a person against the criteria of a need: one call per person (POST ai/score-person, the step judge-profile),
   one verdict per criterion with the profile line behind it. The verdicts are the only source of a score; weights, the order of the
   must-haves and the total are worked out from them in data.ts, so a changed weight asks for nothing.
   Kept on the person: p.verdicts[<need>] = { sig, at, of: { <criterion id>: { status, ev } } }. sig is made of the criteria and the
   profile as sent: a changed criterion or profile is read again, the same one never twice. An answer replayed from the AI's sample
   cases is about somebody else and is never kept. No name, picture or contact detail is sent. */

export type Status = "met" | "probable" | "not_stated" | "not_met";
export type Verdict = { status: Status; ev?: string };
export type Reading = { sig: string; at: string; of: Record<string, Verdict> };
export type Criterion = { id: string; name?: string; def?: string; must?: boolean };
export type Person = Partial<import("../../../src/screen-types.ts").Person>;
export type Answer = { sample?: boolean; scores?: Array<{ status?: string; evidence?: string[] }> };
export type Ask = import("../../../src/screen-types-answers.ts").ScorePersonBody;

const SENT: (keyof Person)[] = [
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
const STATUS: Record<string, Status> = {
  met: "met",
  likely: "probable",
  "not stated": "not_stated",
  "not met": "not_met"
};
const AT_ONCE = 4;
/** Under the pointer, where a score is not there yet: the AI is at it, or it is the sample agency's, which reads nobody. */
export const UNREAD = "No score yet: the AI is reading this person against the criteria.";
export const NOAI = "No score: the AI reads and scores people. Connect one on Connections.";
/** The place of a score that is not there. why "": one line above the list says it for everybody, so the ring is only empty. */
export const noScore = (
  size = 34,
  why = "No score yet. Scores appear when the assessment criteria of this need are confirmed."
) =>
  why
    ? `<span data-noscore data-tip="${why}" style="display:inline-grid;place-items:center;width:${size}px;height:${size}px;color:var(--sub);font-weight:500">–</span>`
    : `<span data-noscore role="img" aria-label="No score" style="display:inline-block;flex:none;width:${size}px;height:${size}px;border:1.5px dashed var(--faint);border-radius:50%"></span>`;

/** What a criterion asks, in one text: its name, and its definition when that says more. */
const textOf = (c: Criterion) => {
  const name = String(c.name ?? "").trim(),
    def = String(c.def ?? "").trim();
  return def && def !== name ? `${name}: ${def}` : name;
};
const profileOf = (p: Person) => Object.fromEntries(SENT.filter(k => p[k] != null && p[k] !== "").map(k => [k, p[k]]));
/** A short stable hash (FNV-1a, 32 bits). */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}
/** The signature last made for a person, with the values it was made of: a screen asks for it at every cell it draws. */
const LAST: WeakMap<Person, { of: unknown[]; criteria: string; sig: string }> = new WeakMap();
export function signature(p: Person, criteria: Criterion[]) {
  const asks = criteria.map(c => `${c.id}\t${textOf(c)}\t${c.must ? 1 : 0}`).join("\n"),
    of = SENT.map(k => p[k]),
    last = LAST.get(p);
  if (last && last.criteria === asks && last.of.every((v, i) => v === of[i])) return last.sig;
  const sig = hash(`${asks}\n${JSON.stringify(profileOf(p))}`);
  LAST.set(p, { of, criteria: asks, sig });
  return sig;
}

/** The verdict on one criterion, or null while the person is not read against these criteria as they are now. */
export function verdictOf(p: Person, need: string, criteria: Criterion[], id: string): Verdict | null {
  const r = p.verdicts?.[need];
  return r && r.sig === signature(p, criteria) ? (r.of[id] ?? null) : null;
}

/** A quoted line as it is kept: a long job description is cut at a word. */
const short = (line: string) => (line.length > 300 ? `${line.slice(0, 300).replace(/\s+\S*$/, "")} …` : line);

/** The verdicts of an answer, or null when it is no reading of this person (a sample, or not one verdict per criterion). */
export function verdictsFrom(a: Answer | null | undefined, criteria: Criterion[]): Record<string, Verdict> | null {
  const scores = a?.scores ?? [];
  if (!a || a.sample === true || scores.length !== criteria.length) return null;
  const of: Record<string, Verdict> = {};
  for (const [i, c] of criteria.entries()) {
    const status = STATUS[scores[i].status ?? ""];
    if (!status) return null;
    of[c.id] = { status, ev: short(scores[i].evidence?.[0] ?? "") };
  }
  return of;
}

/**
 * Reads people against a need in the background, a few at a time, each one once per page for the same criteria and profile.
 * @param o read: the person has new verdicts
 */
export function profileReader<P extends Person>({
  ask,
  read,
  now = () => new Date()
}: {
  ask: (body: Ask) => Promise<Answer | null>;
  read: (p: P) => void;
  now?: () => Date;
}): (people: P[], need: { key: string; title: string }, criteria: Criterion[]) => Promise<void> {
  const asked = new Set();
  const queue: Array<() => Promise<void>> = [];
  let running = 0;
  let idle: Array<() => void> = [];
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

const SAID: Record<Status, string> = { met: "Met", probable: "Likely", not_stated: "Not stated", not_met: "Not met" };
/** The reading of a criterion in one or two words, as every screen says it: r is the answer of X.model.read. Nothing while nobody
    reads it: the line at the head of the list says that once. */
export const saidOf = (r: { status: Status; pending?: boolean; ev?: string }) =>
  r.pending ? (r.ev ? "Not read yet" : "") : SAID[r.status];

/** Where a person stands on the must-haves: 0 none is open, 1 one is to check (the profile does not say), 2 one is failed. */
export const mustRank = (musts: Array<Status | undefined>) =>
  musts.includes("not_met") ? 2 : musts.includes("not_stated") ? 1 : 0;

/** A name for a criterion typed as a sentence: its first words. The sentence itself stays the description the AI reads. */
export const nameOf = (text: string) => {
  const w = String(text).split(/[,.;]/)[0].trim().split(/\s+/).slice(0, 5).join(" ");
  return w ? w[0].toUpperCase() + w.slice(1) : "New criterion";
};
