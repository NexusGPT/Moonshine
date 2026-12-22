/* Ids derived from the natural key, so a repeated delivery lands on the same rows and writes nothing. */
import { createHash } from "node:crypto";

const h = (/** @type {string[]} */ ...parts) =>
  createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 24);

/** One thread per account, person and channel. */
export const threadIdFor = (
  /** @type {string} */ connectionId,
  /** @type {string} */ personId,
  /** @type {string} */ channel
) => `thr-${h(connectionId, personId, channel)}`;
/** One message per account and Unipile id (the unique key message_connection_provider_message_id_key). */
export const messageIdFor = (/** @type {string} */ connectionId, /** @type {string} */ providerMessageId) =>
  `msg-${h(connectionId, providerMessageId)}`;
/** One source row per incoming thread. */
export const sourceIdFor = (/** @type {string} */ threadId) => `src-${h(threadId)}`;
