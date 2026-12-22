/* The rules of the criteria that have none, written by the AI in the background (POST ai/write-formula, the one the Criteria screen's
   "Write the formula" uses): a criterion typed on a need, or drafted from its job text, has only its words, and words alone are no rule.
   Each criterion is asked for once per page, one at a time; one the AI does not answer stays without a rule and shows "Not scored". An
   answer replayed from the AI's sample cases is a rule for another sentence: never taken. */

/** @typedef {{ id: string, name?: string, def?: string, must?: boolean }} Criterion */
/** @typedef {{ parts: Array<{ key?: string }>, gate?: string, mix?: string, rules?: unknown[] }} Rule */
/** @typedef {{ available?: boolean, sample?: boolean, proposals?: Array<{ formula?: Rule }> }} Answer */

/** Why a person has no score yet, beside the empty ring. */
export const NORULE =
  "Not scored: its criteria have no rule yet. The AI writes one for each; without an AI, connect one on Connections.";
/** The reading of a criterion with no rule: it counts for nothing and fails nobody. @param {boolean} noAi */
export const unscored = noAi => ({
  v: 0,
  sure: 0,
  status: "not_stated",
  ev: `Not scored: no rule yet, ${noAi ? "connect an AI on Connections to write one" : "the AI is asked for one"}.`,
  computed: true
});

/** The rule of an answer, or null. A sentence with several demands gives several proposals: one criterion, so all of them hold.
    @param {Answer | null | undefined} a @returns {Rule | null} */
export function ruleFrom(a) {
  if (!a || a.available === false || a.sample === true) return null;
  const f = (a.proposals ?? []).flatMap(p => (p?.formula?.parts?.length ? [p.formula] : []));
  if (!f.length) return null;
  if (f.length === 1)
    return { parts: f[0].parts, gate: f[0].gate ?? "all", mix: f[0].mix ?? "avg", rules: f[0].rules ?? [] };
  return {
    parts: f.flatMap((x, i) => x.parts.map(p => (p.key ? { ...p, key: `${p.key}_${i + 1}` } : p))),
    gate: "all",
    mix: "avg",
    rules: []
  };
}

/** @param {{ todo: () => Criterion[], ask: (body: { text: string, kind: "must" | "nice" }) => Promise<Answer>, keep: (id: string, rule: Rule) => void }} o
    todo: the criteria that have no rule now. @returns {() => Promise<void>} asks for the rules of those not asked for yet, once the
    drawing that found them is over (called for every person and criterion drawn, it runs once) */
export function ruleWriter({ todo, ask, keep }) {
  const asked = new Set();
  /** @type {Promise<void> | null} */
  let running = null;
  const run = async () => {
    await new Promise(r => setTimeout(r, 0));
    for (const c of todo()) {
      const text = String(c.def || c.name || "").trim(),
        key = `${c.id}\n${text}`;
      if (!text || asked.has(key)) continue;
      asked.add(key);
      try {
        const rule = ruleFrom(await ask({ text, kind: c.must ? "must" : "nice" }));
        if (rule) keep(c.id, rule);
      } catch (e) {
        console.info(`[app rules] ${c.id}: ${e}`);
      }
    }
  };
  return () => (running ??= run().finally(() => (running = null)));
}
