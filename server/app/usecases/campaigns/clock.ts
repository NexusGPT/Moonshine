import { localParts } from "../../../../src/zone-clock.ts";

const pad = (n: number) => String(n).padStart(2, "0");

/** The day of `now` in a time zone, YYYY-MM-DD. */
export const dayIn = (now: Date, zone: string) => {
  const p = localParts(now.getTime(), zone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
};

/** Monday to Friday in a time zone. */
export const isWeekday = (now: Date, zone: string) => ![0, 6].includes(new Date(dayIn(now, zone)).getUTCDay());

/** Minutes since midnight in a time zone. */
export const minutesIn = (now: Date, zone: string) => {
  const p = localParts(now.getTime(), zone);
  return p.hour * 60 + p.minute;
};
