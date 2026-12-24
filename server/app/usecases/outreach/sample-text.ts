/* Whether a text is the sample letter. With no AI connected the canned runner answers the first case of the step
   write-message for any person, a letter written to an invented one, and a page can have stored it as a step's own text. It
   is recognised from that case, read once, so a change of the case needs no change here. Only the first case counts: the
   canned runner answers no other as a sample, and the short messages of the others read like real ones. */

import { z } from "zod";
import { readStep } from "../../../ai/step.ts";

const Letter = z.object({
  input: z.object({ person: z.object({ firstName: z.string(), currentCompany: z.string().nullish() }) }),
  expected: z.object({ text: z.string() })
});
const plain = (text: string) => text.replace(/\s+/g, " ").trim();

/** What a text holds when it is the sample letter. */
function marksOfLetter(): string[] {
  const cases = readStep("write-message").cases;
  if (!cases.length) return [];
  const { input, expected } = Letter.parse(cases[0]);
  const { firstName, currentCompany } = input.person;
  /* the Sequences page stores a letter with the open person's first name and company as these placeholders */
  const swapped = (text: string) => {
    const named = firstName ? text.replaceAll(firstName, "{first}") : text;
    return currentCompany ? named.replaceAll(currentCompany, "{company}") : named;
  };
  const sentences = expected.text
    .split(/\n+|(?<=[.!?])\s+/)
    .map(plain)
    .filter(Boolean);
  const naming = sentences.filter(s => swapped(s) !== s);
  /* with the names swapped, the greeting and the sentence on the company are those of any real letter: only the run of
     sentences after the greeting, which keeps the invented role and sector, tells the sample one, even cut short */
  const opening = sentences.slice(1, sentences.findLastIndex(s => swapped(s) !== s) + 1).join(" ");
  const whole = plain(expected.text);
  return [whole, swapped(whole), ...naming, swapped(opening)].filter(Boolean);
}
let marks: string[] | undefined;

/** Whether this text is the letter the sample runner answers, whole or by a sentence that names its invented person or company. */
export function isSampleText(text: string | null | undefined): boolean {
  if (!text?.trim()) return false;
  marks ??= marksOfLetter();
  const asked = plain(text);
  return marks.some(mark => asked.includes(mark));
}
