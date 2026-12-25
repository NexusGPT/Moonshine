/* The day a person first reached each step of a need, kept on the person beside the step itself. */
import type { Person } from "../../../src/screen-types.ts";

/** Notes that the person stands at this step from now on. The first day stays; a step back forgets the days of the later steps, so a
    step picked by mistake leaves none. The steps in between are not guessed. */
export function reached(p: Pick<Person, "o01on">, needKey: string, step: number, now = new Date()) {
  const had = Object.entries(p.o01on?.[needKey] ?? {}).filter(([s]) => Number(s) <= step);
  p.o01on = { ...p.o01on, [needKey]: { [step]: now.toISOString(), ...Object.fromEntries(had) } };
}
