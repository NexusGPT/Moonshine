/* Signed choice 7, the rule a send must respect (api-outreach calls `contactBlock` before a send):
   - silence: the outgoing messages since the last incoming one; from `silenceCount` the thread warns;
   - refusal: a thread with status `refused` blocks a new message to that person until the "no"
     (the latest incoming message of that thread) + `noBlockMonths` months.
   The same computation runs inside the screen SQL (`contactSql` in read-sql.mjs); a test holds both equal. */

/** @param {string} iso @param {number} months */
export function addMonths(iso, months) {
  const d = new Date(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * @param {{ messages: { direction: "in" | "out", at: string }[], status: string }} thread
 * @param {{ silenceCount: number, noBlockMonths: number }} limits
 * @param {string} now ISO time
 */
export function contactState(thread, limits, now) {
  const sorted = [...thread.messages].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  let unanswered = 0;
  let lastIn = null;
  for (const m of sorted) {
    if (m.direction === "in") {
      unanswered = 0;
      lastIn = m.at;
    } else unanswered += 1;
  }
  let blockedUntil = null;
  if (thread.status === "refused" && lastIn) {
    const until = addMonths(lastIn, limits.noBlockMonths);
    if (Date.parse(until) > Date.parse(now)) blockedUntil = until;
  }
  return { unanswered, silenceWarning: unanswered >= limits.silenceCount, blockedUntil };
}

/**
 * Whether a new message to one person may leave, over every thread of that person.
 * @param {import("../../db/database.mjs").Queryable} db @param {{ personId: string, now: string, limits: { silenceCount: number, noBlockMonths: number } }} input
 * @returns {Promise<{ blocked: boolean, blockedUntil: string | null, silenceWarning: boolean }>}
 */
export async function contactBlock(db, { personId, now, limits }) {
  /** @type {import("../../db/database.mjs").Rows<{ status: string, messages: { direction: "out" | "in", at: string }[] }>} */
  const { rows } = await db.query(
    `select t.status, coalesce(json_agg(json_build_object('direction', m.direction, 'at', m.at) order by m.at)
              filter (where m.id is not null), '[]'::json) as messages
       from thread t left join message m on m.thread_id = t.id
      where t.person_id = $1 group by t.id, t.status`,
    [personId]
  );
  let blockedUntil = null;
  let silenceWarning = false;
  for (const r of rows) {
    const s = contactState(
      { status: r.status, messages: r.messages.map(m => ({ ...m, at: new Date(m.at).toISOString() })) },
      limits,
      now
    );
    if (s.blockedUntil && (!blockedUntil || s.blockedUntil > blockedUntil)) blockedUntil = s.blockedUntil;
    silenceWarning ||= s.silenceWarning;
  }
  return { blocked: blockedUntil !== null, blockedUntil, silenceWarning };
}
