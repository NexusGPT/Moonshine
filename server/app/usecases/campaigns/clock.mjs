import { CAMPAIGN_TIME_ZONE } from "../../../../src/contracts/screens/api-campaigns.mjs";

const parts = now =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: CAMPAIGN_TIME_ZONE,
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })
      .formatToParts(now)
      .map(p => [p.type, p.value])
  );

/** The day of `now` in Brussels, YYYY-MM-DD. */
export const brusselsDay = now => {
  const p = parts(now);
  return `${p.year}-${p.month}-${p.day}`;
};

/** Monday to Friday in Brussels (signed choice 9: campaigns run on weekdays). */
export const isWeekday = now => !["Sat", "Sun"].includes(parts(now).weekday);

/** Minutes since midnight in Brussels. */
export const brusselsMinutes = now => {
  const p = parts(now);
  return Number(p.hour) * 60 + Number(p.minute);
};

/** The time a schedule text names ("Weekdays at 08:30" -> 510); no time in the text: 0 (due all day). */
export function scheduleMinutes(schedule) {
  const m = /(\d{1,2}):(\d{2})/.exec(schedule ?? "");
  if (!m) return 0;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : 0;
}
