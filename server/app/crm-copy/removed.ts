/* A person or a client the CRM no longer lists, from that day on: out of the lists at once, shown under "Removed people" for 30 days,
   then erased (erase.ts), unless the agency still works with them (in-use.ts). */

const DAYS_KEPT = 30;
const DAY = 86400e3;

/** Removed before this moment: their 30 days are over. */
export const overBefore = (now: Date) => new Date(now.getTime() - DAYS_KEPT * DAY);
/** The days a line has left, the one under way counted; 0 once they are over and the job has yet to come by. */
export const daysLeft = (removedAt: string, now: Date) =>
  Math.max(0, Math.ceil((Date.parse(removedAt) - overBefore(now).getTime()) / DAY));

/** The line of a person was emptied since the CRM last dropped them, so only what protects them is left on it. One the CRM listed
    again and dropped again was filled in the meantime, and starts 30 new days. */
export const emptied = (alias = "") => {
  const p = alias && `${alias}.`;
  return `coalesce(${p}erased_at >= ${p}removed_at, false)`;
};
