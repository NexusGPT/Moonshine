/* What a need asks for, as the messaging service's role holds it: its must-haves, what is important, and what is nice to have.
   The need keeps the ids of its criteria (cr.ids); their words are in x.spec, as the Criteria screen writes them: _add holds
   each criterion, and <id>.my what a person changed in it. */

import type { CritSpec } from "../../../src/screen-types-answers.ts";
import type { JobNeed } from "./stored-docs.ts";

const LINES = 20,
  LONGEST = 500;

/** The job title stands first: a role needs one must-have that is not only years or pay, and a need with no criteria has it alone. */
export function roleCriteria(title: string, need: JobNeed, spec: CritSpec | null | undefined) {
  const ids = new Set(need.cr?.ids),
    lines: { [part in "mustHaves" | "important" | "niceToHave"]: string[] } = {
      mustHaves: [title],
      important: [],
      niceToHave: []
    };
  for (const c of spec?._add ?? []) {
    if (!c || !ids.has(c.id)) continue;
    const e = spec?.[c.id],
      { name, def, must } = { ...c, ...(e && !Array.isArray(e) ? e.my : null) };
    const said = [name, def || c.what].map(x => String(x ?? "").trim()).filter(Boolean);
    const line = [...new Set(said)].join(": ").slice(0, LONGEST);
    if (line) lines[must ? "mustHaves" : c.importance === "nice" ? "niceToHave" : "important"].push(line);
  }
  const { mustHaves, important, niceToHave } = lines;
  return {
    mustHaves: mustHaves.slice(0, LINES),
    ...(important.length ? { important: important.slice(0, LINES) } : {}),
    ...(niceToHave.length ? { niceToHave: niceToHave.slice(0, LINES) } : {})
  };
}
