/* The rule guessed for a criterion of the sample data, from its key words or the words of its name. Words alone are no rule, so only
   invented people are ever scored on one (data.js GUESS): with real people, or with an AI connected, the AI writes the rule instead
   (rules-write.js) and until then the criterion is not scored. This file holds no test data. */

/** @typedef {{ name?: string, keys?: string[], must?: boolean }} Criterion */
/** @typedef {(...words: string[]) => unknown} Group a group of words, one of which is enough */
/** @typedef {(pairs: Array<[number, number]>) => unknown} Steps */

const STOPW = new Set("a an the of in on at to for and or with years year experience equivalent".split(" "));

/** @param {Criterion} c @param {Group} group @param {Steps} steps */
export function guessRule(c, group, steps) {
  const name = String(c.name ?? "").toLowerCase(),
    words = c.keys?.length
      ? c.keys
      : name.split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOPW.has(w) && !/^\d+$/.test(w)),
    years = Number(/(\d+)\s*years?/.exec(name)?.[1]) || 0;
  if (!c.must)
    return {
      parts: [
        {
          kind: "calc",
          measure: "found",
          secs: [],
          groups: words.map(w => group(w)),
          steps: steps([
            [0, 0],
            [1, 5],
            [2, 8],
            [3, 10]
          ])
        }
      ]
    };
  /* a must-have needs every word of its own name ("Fluent English" is not "fluent" alone); other key words are other names for it */
  const own = words.every(w => name.includes(w.toLowerCase())),
    groups = own ? words.map(w => group(w)) : [group(...words)];
  return {
    parts: [
      years
        ? { kind: "calc", measure: "years", groups, join: "and", min: years }
        : { kind: "calc", measure: "flag", secs: [], groups, join: "and", min: 1 }
    ]
  };
}
