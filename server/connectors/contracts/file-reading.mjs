/* The file-reading contract: read() turns a resume or a document into text. Guide: docs/connectors/file-reading.md. */

import { z } from "zod";
import { contract } from "./_shapes.mjs";

const spec = contract({
  kind: "file-reading",
  functions: {
    read: {
      required: true,
      input: z.object({ name: z.string().min(1), type: z.enum(["pdf", "docx", "txt"]), base64: z.string() }).strict(),
      output: z.object({ text: z.string(), pages: z.number().int().min(0).nullable() }).strict(),
      example: { name: "invented.txt", type: "txt", base64: Buffer.from("Invented resume text.").toString("base64") },
      words: "the text of one file; pages: the number of pages, or null when the type has none"
    }
  }
});
export default spec;

/** @typedef {import("./_shapes.mjs").ConnectorOf<typeof spec>} FileReadingConnector */
