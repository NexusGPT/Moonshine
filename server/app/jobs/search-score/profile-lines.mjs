/* A contract person as the judge-profile task reads it: one fact per line, each starting with its part
   ("experience: …"), the form of the step judge-profile (ai-steps/judge-profile/). Work permit, origin and age are never
   written or guessed: the person has no such field, and none is derived. */

/** @param {Partial<import("./sources.mjs").SearchPerson>} p */
export function profileLines(p) {
  const lines = [];
  if (p.headline) lines.push(`headline: ${p.headline}`);
  if (p.location) {
    const place = [p.location.city, p.location.country].filter(Boolean).join(", ");
    if (place) lines.push(`location: ${place}`);
  }
  for (const e of p.experiences ?? []) {
    lines.push(
      `experience: ${e.title}, ${e.company}, ${e.startDate ?? "unknown"} to ${e.endDate ?? "present"}: ${e.description ?? ""}`.trimEnd()
    );
  }
  for (const s of p.education ?? []) lines.push(`education: ${s}`);
  for (const l of p.languages ?? []) lines.push(`language: ${l.name}${l.level ? ` (${l.level})` : ""}`);
  if (p.notice) lines.push(`notice: ${p.notice}`);
  for (const x of p.extraLines ?? []) lines.push(x);
  return lines;
}
