/* The common chat interface over HTTP: the one many model providers answer (and local model servers too).
     POST <address>/chat/completions  { model, messages: [{ role, content }] }  -> { choices: [{ message: { content } }] }
     GET  <address>/models                                                      -> the provider's list of models (the key test)
   The key goes as "authorization: Bearer <key>". No log line, no error message holds the key, the address or a message.

   httpChat({ address, key, timeoutMs }) -> { complete({ model, messages }) -> { content }, models() -> true }
   Each throws ConnectorError: refused (401, 403, 404, another 4xx), rate-limited (429), unavailable (5xx, no answer in
   timeoutMs, nobody listening), invalid (a 200 without a message text). */

import { ConnectorError } from "../../../../server/connectors/errors.mjs";

/** One message of a chat. @typedef {{ role: string, content: string }} Message */
/** The chat object a runner is made over. @typedef {{ complete: (given: { model: string | undefined, messages: Message[] }) => Promise<{ content: string }> }} Chat */

export const TIMEOUT_MS = 60000;

function failFor(/** @type {number} */ status, /** @type {string} */ what) {
  if (status === 429)
    return new ConnectorError(
      "rate-limited",
      `the chat service asks to wait before the next call (${what}: ${status})`
    );
  if (status === 401 || status === 403)
    return new ConnectorError("refused", `the chat service refused the key (${what}: ${status})`);
  if (status >= 500) return new ConnectorError("unavailable", `the chat service did not answer (${what}: ${status})`);
  return new ConnectorError(
    "refused",
    `the chat service refused the request: check the model and the address (${what}: ${status})`
  );
}

/** @param {{ address: string, key: string, timeoutMs?: number }} given */
export function httpChat({ address, key, timeoutMs = TIMEOUT_MS }) {
  const base = String(address).replace(/\/+$/, "");
  async function call(
    /** @type {string} */ method,
    /** @type {string} */ p,
    /** @type {unknown} */ body,
    /** @type {string} */ what
  ) {
    let r;
    try {
      r = await fetch(base + p, {
        method,
        headers: {
          authorization: `Bearer ${key}`,
          accept: "application/json",
          ...(body ? { "content-type": "application/json" } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (e) {
      const late = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      throw new ConnectorError(
        "unavailable",
        late
          ? `the chat service gave no answer within ${Math.round(timeoutMs / 100) / 10} seconds (${what})`
          : `the chat service could not be reached (${what})`
      );
    }
    if (!r.ok) {
      await r.body?.cancel().catch(() => {});
      throw failFor(r.status, what);
    }
    try {
      return await r.json();
    } catch {
      throw new ConnectorError("invalid", `the chat service answered something that is not JSON (${what})`);
    }
  }
  return {
    async complete(/** @type {{ model: string | undefined, messages: Message[] }} */ { model, messages }) {
      const b = await call("POST", "/chat/completions", { model, messages }, "chat");
      const content = b?.choices?.[0]?.message?.content;
      if (typeof content !== "string")
        throw new ConnectorError("invalid", "the chat service answered no message text (chat)");
      return { content };
    },
    async models() {
      await call("GET", "/models", null, "models");
      return true;
    }
  };
}
