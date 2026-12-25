/* The limits and the words of a send, once. */

/** A person who said no is not written to for this many months. */
export const SAID_NO_MONTHS = 6;
/** 25 people at most per send. */
export const PER_SEND_MAX = 25;

export const SAY = {
  doNotContact: (reason: string) => `Do not contact: ${reason}`,
  saidNo: (day: string) => `Said no on ${day}: no message for ${SAID_NO_MONTHS} months`
};

/** SQL: a timestamptz as ISO UTC with Z, inside json_build_object (the db layer converts top-level columns only). */
export const ISO = (x: string) => `to_char(${x} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/** `now` minus `months` calendar months. */
export function monthsBefore(now: Date, months: number) {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString();
}
