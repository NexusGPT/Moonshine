// Warning mark: a colleague wrote to the person in the current calendar month. A mark, never a removal.
import { WARNING_KINDS, WARNING_TEXTS } from "../constants.mjs";

/**
 * The calendar month of a moment in a time zone, as "YYYY-MM".
 * @param {string | Date} at
 * @param {string} timeZone an IANA zone, e.g. "Europe/Brussels"
 */
export const monthIn = (at, timeZone) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(
    new Date(at)
  );
  const get = (/** @type {string} */ t) => parts.find(p => p.type === t)?.value;
  return `${get("year")}-${get("month")}`;
};

/**
 * In: the person's messages, each `{ at, direction, memberId }` (memberId = the member whose connection carried it,
 * resolved by the caller from `message.connectionId`), the viewing member's id, now, and the viewer's time zone.
 * Computation: the outgoing messages (any send mode) by a member other than the viewer whose month, in that
 * time zone, equals the month of now. The latest one names the mark.
 * Out: null, or `{ kind, text, memberId, at }`.
 * @param {{ messages: { at: string, direction: 'in' | 'out', memberId: string | null }[], viewerMemberId: string, now: string, timeZone: string }} input
 */
export const colleagueMessageThisMonth = ({ messages, viewerMemberId, now, timeZone }) => {
  const month = monthIn(now, timeZone);
  const hits = messages
    .filter(
      m =>
        m.direction === "out" &&
        m.memberId !== null &&
        m.memberId !== viewerMemberId &&
        monthIn(m.at, timeZone) === month
    )
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  if (hits.length === 0) return null;
  return {
    kind: WARNING_KINDS.colleagueMessage,
    text: WARNING_TEXTS.colleagueMessage,
    memberId: hits[0].memberId,
    at: hits[0].at
  };
};
