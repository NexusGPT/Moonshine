/* The day a person first reached each step of a need, kept on the person beside the step itself. */
import type { NeedAdded, Person } from "../../../src/screen-types.ts";

/** Notes that the person stands at this step from now on. The first day stays; a step back forgets the days of the later steps, so a
    step picked by mistake leaves none. The steps in between are not guessed. */
export function reached(p: Pick<Person, "o01on">, needKey: string, step: number, now = new Date()) {
  const had = Object.entries(p.o01on?.[needKey] ?? {}).filter(([s]) => Number(s) <= step);
  p.o01on = { ...p.o01on, [needKey]: { [step]: now.toISOString(), ...Object.fromEntries(had) } };
}

/** The day a person was first selected for a need, or moved further at once; a person put in as selected before the days were kept has
    the day of the add. "" when no day is known. */
export function selectedOn(p: Pick<Person, "o01on">, needKey: string, add?: Partial<NeedAdded>): string {
  const days = Object.entries(p.o01on?.[needKey] ?? {})
    .filter(([s]) => Number(s) >= 1)
    .map(([, at]) => at);
  return days.sort()[0] ?? ((add?.s ?? 0) >= 1 ? (add?.at ?? "") : "");
}
