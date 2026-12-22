// Ids of the rows this part writes: a prefix, the time in ms (13 digits, so a later id sorts after),
// then random hex. A later answer on the same pair and the same second then wins its tie (latestAnswers).
import { randomBytes } from "node:crypto";

export const newId = (prefix: string, now: Date) =>
  `${prefix}-${String(now.getTime()).padStart(13, "0")}-${randomBytes(4).toString("hex")}`;
