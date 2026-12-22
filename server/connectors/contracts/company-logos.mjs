/* The company-logos contract: find() answers a company's picture, or null. Guide: docs/connectors/company-logos.md. */

import { z } from "zod";
import { contract } from "./_shapes.mjs";

const spec = contract({
  kind: "company-logos",
  functions: {
    find: {
      required: true,
      input: z.object({ company: z.string().min(1), site: z.string().nullable().optional() }).strict(),
      output: z
        .object({
          picture: z
            .object({ type: z.enum(["png", "svg", "webp", "jpg"]), base64: z.string().min(1) })
            .strict()
            .nullable(),
          via: z.string().min(1)
        })
        .strict(),
      example: { company: "Brivane", site: null },
      words: "the logo of one company (picture null when none is found); via: where it came from, in words"
    }
  }
});
export default spec;

/** @typedef {import("./_shapes.mjs").ConnectorOf<typeof spec>} CompanyLogosConnector */
