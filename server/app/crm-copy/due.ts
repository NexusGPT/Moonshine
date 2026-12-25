/* When a copy asks the CRM again by itself after an outage or a call limit. Pure: whole seconds in, whole seconds out. */

const MINUTE = 60;
/** The waits after each failure in a row, in seconds. The first three pass within the page: most outages do. The later ones grow to
    an hour, because the CRM's call limit is shared with the agency's other tools. */
const WAITS = [2, 10, 30, 5 * MINUTE, 15 * MINUTE, 30 * MINUTE, 60 * MINUTE];
/** The longest wait a copy sits out. A longer one pauses it, and the schedule goes on with it. */
export const IN_PLACE = 60;

/** The seconds to wait after the nth failure in a row (from 1), never fewer than the service asks. */
export const nextTry = (tries: number, retryAfter = 0) =>
  Math.max(WAITS[Math.min(tries, WAITS.length) - 1], Math.ceil(retryAfter));
