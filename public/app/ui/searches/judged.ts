/* What a found person's record says beside their career: when they were born, and how the people search itself judged them. */
import type { Person, PersonPrivate } from "../../../../src/screen-types.ts";
import { str } from "./base.ts";
import { MONTHS, first } from "./contact.ts";

/** the gender and the birth year a record gives, and the whole date for the hint */
export function bornOf(v: PersonPrivate | null) {
  const m = str(v?.birthDate).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/),
    year = m?.[1] || (v?.birthYear ? String(v.birthYear) : "");
  return {
    text: [first(str(v?.gender)), year ? `born ${year}` : ""].filter(Boolean).join(" · "),
    date: m?.[2] ? `Born ${m[3] ? `${Number(m[3])} ` : ""}${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ""
  };
}

const VERDICT: { [k: string]: { text: string; tone: "good" | "bad" | "warn"; icon: string } } = {
  met: { text: "Met", tone: "good", icon: "check" },
  not_met: { text: "Not met", tone: "bad", icon: "x" },
  not_shown: { text: "Not mentioned", tone: "warn", icon: "circle-help" }
};
/** the people search's own judgment of the person: never the app's score, never added to it. Null when it judged nothing */
export function fitOf(p: Pick<Person, "fit">) {
  const f = p.fit && typeof p.fit === "object" ? p.fit : null;
  if (!f) return null;
  const score = typeof f.score === "number" && Number.isFinite(f.score) ? Math.round(f.score) : null,
    reason = str(f.reason),
    checks = (Array.isArray(f.checks) ? f.checks : [])
      .filter(c => c && Object.hasOwn(VERDICT, c.verdict) && str(c.label))
      .map(c => ({
        ...VERDICT[c.verdict],
        verdict: c.verdict,
        label: str(c.label),
        hint: VERDICT[c.verdict].text + (str(c.evidence) ? `: ${str(c.evidence)}` : ""),
        preferred: c.field === "preference"
      }));
  return score == null && !reason && !checks.length ? null : { score, reason, checks };
}
