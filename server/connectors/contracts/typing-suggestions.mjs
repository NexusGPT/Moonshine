/* The typing-suggestions contract: suggest() answers up to ten words for a field being typed.
   Guide: docs/connectors/typing-suggestions.md. */

import { z } from "zod";
import { contract } from "./_shapes.mjs";

const spec = contract({
  kind: "typing-suggestions",
  functions: {
    suggest: {
      required: true,
      input: z.object({ field: z.string().min(1), text: z.string() }).strict(),
      output: z.object({ suggestions: z.array(z.string().min(1)).max(10) }).strict(),
      example: { field: "titles", text: "plan" },
      words: "up to ten suggestions for the text typed in a field"
    }
  }
});
export default spec;

/** @typedef {import("./_shapes.mjs").ConnectorOf<typeof spec>} TypingSuggestionsConnector */
