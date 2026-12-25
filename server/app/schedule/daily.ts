/* Whether the CRM is copied each day on this installation, for the sentence that promises it. The jobs of the timer run by themselves;
   with the connector "caller" somebody outside has to start them, and only their calls show that they do. */

const FROM_OUTSIDE = "caller";
/** A little more than a day: a scheduler may call the job once a day. */
const DAY_MS = 26 * 3_600_000;
let alone = false;
let ranAt: number | null = null;

/** The scheduled jobs were started, with the connector of this name; null: they were stopped. */
export const jobsStarted = (connector: string | null) => {
  alone = connector !== null && connector !== FROM_OUTSIDE;
};
/** The copy's job ran, whoever started it. */
export const copyJobRan = (now: Date) => {
  ranAt = now.getTime();
};
export const copiesDaily = (now: Date) => alone || (ranAt !== null && now.getTime() - ranAt < DAY_MS);
