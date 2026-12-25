/* SAMPLE: what each invented profile says on the page's fifth criterion, "Negotiation", which the data's own readings leave out. */
import type { Person } from "../../../src/screen-types.ts";

const LED = "Led the price negotiation with the main suppliers.",
  COURSE = "Negotiation Essentials, Lindhaven University.",
  SAID: { [id: string]: string } = {
    "sample-1": LED,
    "sample-2": LED,
    "sample-4": COURSE,
    "sample-5": COURSE,
    "sample-7": LED,
    "sample-8": LED,
    "sample-10": LED
  };

export function readFifth(people: Person[], criterion: string) {
  for (const p of people) {
    const evidence = SAID[String(p.id)] ?? "";
    if (p.evaluation && !p.evaluation.some(e => e.criterion === criterion))
      p.evaluation.push({ criterion, status: evidence ? "met" : "not_stated", evidence });
  }
}
