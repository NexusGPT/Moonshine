/* When an alert reaches the person (J25.2: "alerts wait until morning").

   heldUntil({ at, kind, quietHours, timeZone })
   - In: the moment the alert was raised (ISO UTC), its kind, the person's quiet hours ({ from, to } "HH:MM",
     or null = none) and the person's time zone.
   - Computation: read `at` as a local wall time in the zone. It is quiet when the local time is in
     [from, to) (a window that crosses midnight, such as 19:00 to 08:00, wraps). A kind of AT_ONCE_KINDS, no
     quiet hours, or from = to is never held.
   - Out: null (it arrives at once), or the ISO UTC moment of the next local `to` after `at`: the morning hour. */

import { AT_ONCE_KINDS } from "./constants.mjs";
import { localParts, localToMs, nextDay, clockMinutes, isoSeconds } from "./clock.mjs";

/** @param {{ at: string, kind: string, quietHours: { from: string, to: string } | null, timeZone: string }} args @returns {string | null} */
export function heldUntil({ at, kind, quietHours, timeZone }) {
  if (!quietHours || AT_ONCE_KINDS.includes(kind)) return null;
  const from = clockMinutes(quietHours.from);
  const to = clockMinutes(quietHours.to);
  if (from === to) return null;
  const ms = Date.parse(at);
  const p = localParts(ms, timeZone);
  const now = p.hour * 60 + p.minute;
  const wraps = from > to;
  const quiet = wraps ? now >= from || now < to : now >= from && now < to;
  if (!quiet) return null;
  // The morning hour is today when the local time is before `to`, else the next day (a wrapping window, late evening).
  const day = now < to ? { year: p.year, month: p.month, day: p.day } : nextDay(p);
  return isoSeconds(localToMs({ ...day, hour: Math.floor(to / 60), minute: to % 60 }, timeZone));
}

/** The moment an alert shows to the person: its own time, or the morning hour when held. */
export const arrivesAt = (/** @type {Parameters<typeof heldUntil>[0]} */ args) => heldUntil(args) ?? args.at;
