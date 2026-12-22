/* The publish checks of one sequence, as a pure function so the editor read and the publish action
   give the same answer. A step with no text (J18.2 "Step 3 has no text. Fix it to publish."), no step at
   all, or a LinkedIn follow-up whose wait is outside 3 to 28 days (FIELD-FACTS A, drawing state invalid). */

import { DEFAULT_SEQUENCE, LINKEDIN_CHANNELS, SAY } from "./constants.ts";

export function publishProblems(
  steps: { number: number; channel: string; daysAfterPrevious: number; text: string }[],
  defaultDelayDays: number
) {
  if (steps.length === 0) return [{ step: null, field: "steps", message: SAY.noSteps }];
  const out = [];
  for (const s of [...steps].sort((a, b) => a.number - b.number)) {
    if (s.text.trim() === "") out.push({ step: s.number, field: "text", message: SAY.noText(s.number) });
    const wait = waitDays(s, defaultDelayDays);
    if (
      s.number > 1 &&
      LINKEDIN_CHANNELS.includes(s.channel) &&
      (wait < DEFAULT_SEQUENCE.minDays || wait > DEFAULT_SEQUENCE.maxDays)
    ) {
      out.push({ step: s.number, field: "daysAfterPrevious", message: SAY.linkedInDays(s.number, wait) });
    }
  }
  return out;
}

/** The days a step waits: its own, or the sequence default when it says 0; step 1 never waits. */
export const waitDays = (s: { number: number; daysAfterPrevious: number }, defaultDelayDays: number) =>
  s.number === 1 ? 0 : s.daysAfterPrevious > 0 ? s.daysAfterPrevious : defaultDelayDays;
