import { localParts } from "../settings/clock.mjs";

/** @param {number} n */
const pad = n => String(n).padStart(2, "0");

/** The day of `now` in a time zone, YYYY-MM-DD. @param {Date} now @param {string} zone */
export const dayIn = (now, zone) => {
  const p = localParts(now.getTime(), zone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
};

/** Monday to Friday in a time zone (signed choice 9: campaigns run on weekdays). @param {Date} now @param {string} zone */
export const isWeekday = (now, zone) => ![0, 6].includes(new Date(dayIn(now, zone)).getUTCDay());

/** Minutes since midnight in a time zone. @param {Date} now @param {string} zone */
export const minutesIn = (now, zone) => {
  const p = localParts(now.getTime(), zone);
  return p.hour * 60 + p.minute;
};

/** The time a schedule text names ("Weekdays at 08:30" -> 510); no time in the text: 0 (due all day). */
/** @param {string | null | undefined} schedule */
export function scheduleMinutes(schedule) {
  const m = /(\d{1,2}):(\d{2})/.exec(schedule ?? "");
  if (!m) return 0;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : 0;
}
