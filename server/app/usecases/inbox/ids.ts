/* Ids derived from the natural key, so a repeated delivery lands on the same rows and writes nothing. */
import { createHash } from "node:crypto";

const h = (...parts: string[]) => createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 24);

/** One thread per account, person and channel. */
export const threadIdFor = (connectionId: string, personId: string, channel: string) =>
  `thr-${h(connectionId, personId, channel)}`;
/** One message per account and Unipile id (the unique key message_connection_provider_message_id_key). */
export const messageIdFor = (connectionId: string, providerMessageId: string) =>
  `msg-${h(connectionId, providerMessageId)}`;
/** One source row per incoming thread. */
export const sourceIdFor = (threadId: string) => `src-${h(threadId)}`;
