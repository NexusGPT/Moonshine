/* The ai-autocomplete typing-suggestions connector (kind "typing-suggestions", name "ai-autocomplete"): Intent-1 of
   ai-autocomplete.com reads the sentence typed in the Search start box and suggests words for a field. The service's
   client, its settings and its key rules: lib/autocomplete.ts. Contract: server/connectors/contracts/typing-suggestions.ts
   (guide docs/connectors/typing-suggestions.md).

   create({ env, key?, fetch?, timeoutMs? }) answers the connector:
     suggest({ field, text })                                   -> { suggestions }   (the contract; no key: none, no call)
     readSentence({ text, identified?, session?, language? })   -> { source, fields, identified, session }
                                                                   (optional; the core route POST /api/v3/autocomplete asks it)
     connect.test({ key? })                                     -> { state: "connected" } | { state: "failed", reason }
   Tested on recorded, invented replies (recorded/replies.json) and a stand-in on 127.0.0.1: ai-autocomplete.test.ts. */

import { createClient } from "./lib/autocomplete.ts";

/* the mark of its site */
const LOGO = {
  box: "146.3 172.8 731.4 731.4",
  paths: [
    ["#0b1670", "M146 172H878V905H146Z"],
    ["#ffffff", "M323 433H439L512 555L586 433H702L586 607L705 783H591L512 663L435 783H319L439 607Z"],
    ["#a8eeff", "M451 355a61 61 0 1 0 122 0a61 61 0 1 0-122 0Z"]
  ]
};

export default function create({
  env = process.env,
  key: kept = null,
  fetch = null,
  timeoutMs
}: import("../../../server/connectors/contracts/_shapes.ts").Given & {
  fetch?: typeof globalThis.fetch | null;
  timeoutMs?: number;
} = {}) {
  const client = createClient({ env, key: kept, fetch, ...(timeoutMs ? { timeoutMs } : {}) });
  return {
    label: "ai-autocomplete.com",
    logo: LOGO,
    connect: { test: ({ key }: { key?: string } = {}) => client.test(key) },
    suggest: (input: { field?: unknown; text?: unknown } | undefined) => client.suggest(input),
    readSentence: (
      input: { text?: unknown; identified?: unknown; session?: unknown; language?: unknown } | undefined
    ) => client.readSentence(input)
  };
}
