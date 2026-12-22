/* The ai-autocomplete typing-suggestions connector (kind "typing-suggestions", name "ai-autocomplete"): Intent-1 of
   ai-autocomplete.com reads the sentence typed in the Search start box and suggests words for a field. The service's
   client, its settings and its key rules: lib/autocomplete.mjs. Contract: server/connectors/contracts/typing-suggestions.mjs
   (guide docs/connectors/typing-suggestions.md).

   create({ env, fetch?, timeoutMs? }) answers the connector:
     suggest({ field, text })                                   -> { suggestions }   (the contract; no key: none, no call)
     readSentence({ text, identified?, session?, language? })   -> { source, fields, identified, session }
                                                                   (optional; the core route POST /api/v3/autocomplete asks it)
     connect.test({ key? })                                     -> { state: "connected" } | { state: "failed", reason }
   Tested on recorded, invented replies (recorded/replies.json) and a stand-in on 127.0.0.1: ai-autocomplete.test.mjs. */

import { createClient } from "./lib/autocomplete.mjs";

/** @param {import("../../../server/connectors/contracts/_shapes.mjs").Given & { fetch?: typeof globalThis.fetch | null, timeoutMs?: number }} [given] */
export default function create({ env = process.env, fetch = null, timeoutMs } = {}) {
  const client = createClient({ env, fetch, ...(timeoutMs ? { timeoutMs } : {}) });
  return {
    label: "ai-autocomplete.com",
    connect: { test: (/** @type {{ key?: string }} */ { key } = {}) => client.test(key) },
    suggest: (/** @type {{ field?: unknown, text?: unknown } | undefined} */ input) => client.suggest(input),
    readSentence: (
      /** @type {{ text?: unknown, identified?: unknown, session?: unknown, language?: unknown } | undefined} */ input
    ) => client.readSentence(input)
  };
}
