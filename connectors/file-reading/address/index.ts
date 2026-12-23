/* The File reading connector "address" (kind "file-reading", guide docs/connectors/file-reading.md): a file reader
   service at an address this installation names turns one file into text. The call itself is lib/index.ts
   (parseFile: one POST of the raw bytes, ocr off, a time limit, a log line of codes and numbers only); this file fits
   it to the contract (server/connectors/contracts/file-reading.ts).

   create({ settings, env }) answers the connector:
     read({ name, type, base64 })  -> { text, pages: null }   a "txt" file is decoded here and never sent; a "pdf" or
                                      "docx" file goes to the reader under the name "file.<type>" only (never the
                                      stored name, which may hold a person's name). The reader answers no page count:
                                      pages is null.
     connect.test({ key? })        -> { state: "connected" } | { state: "failed", reason }   sends a small invented
                                      text file; any answer in the reader's own words proves the address and the token.
   The two settings come from the environment at each call: APP_FILE_PARSER_URL (the address) and
   APP_FILE_PARSER_TOKEN (the token). A key typed in the Connect window wins over the environment's token
   (keyFor of server/connectors/keys.ts). A reason never holds the address or the token. */

import { parseFile, URL_VAR, TOKEN_VAR, TIMEOUT_MS, OWN_CODES } from "./lib/index.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { keyFor } from "../../../server/connectors/keys.ts";
import contract from "../../../server/connectors/contracts/file-reading.ts";

import type { Given } from "../../../server/connectors/contracts/_shapes.ts";
import type { ErrorCode } from "../../../server/connectors/errors.ts";

const NOT_SET = `the file reader is not set: set ${URL_VAR} (its address, http or https) and ${TOKEN_VAR} (its token) on the server, or type the token here`;
const TEST_FILE = Buffer.from("Invented text of an invented file, sent to test the connection.\n");

/** The code of lib/index.ts -> [the error word of errors.mjs, the words]. */
const ERRORS: { [code: string]: [ErrorCode, string] } = {
  "not-set": ["not-connected", NOT_SET],
  refused: ["refused", "the file reader refused the token"],
  late: ["unavailable", `the file reader did not answer within ${TIMEOUT_MS / 1000} seconds`],
  unreachable: ["unavailable", `the file reader's address did not answer: check ${URL_VAR}`],
  malformed: ["unavailable", `the address answered, but not as the file reader does: check ${URL_VAR}`],
  "not-found": ["unavailable", `the address has no file reader: check ${URL_VAR}`],
  busy: ["rate-limited", "the file reader is busy: try again in a moment"],
  internal: ["unavailable", "the file reader failed on its side"],
  timeout: ["unavailable", "the file reader took too long on this file"],
  "ocr-failed": ["unavailable", "the file reader could not read the scan"],
  empty: ["invalid", "the file is empty"],
  "bad-request": ["invalid", "the file reader refused the request"],
  "too-big": ["invalid", "the file is too big for the file reader"],
  unsupported: ["invalid", "the file reader does not read this type of file"],
  "needs-ocr": ["invalid", "the file is a scan with no text in it, and reading scans is off"],
  unreadable: ["invalid", "the file reader could not read this file"]
};
/** The codes that say no file reader took the token at the address; any other code is the reader's own answer. */
const NO_READER = Object.freeze([...OWN_CODES, "not-found"]);
const errorOf = (code: string) => ERRORS[code] ?? ["unavailable", "the file reader answered an unknown refusal"];

export default function create({
  settings = null,
  env = process.env,
  fetch
}: Given & { fetch?: typeof globalThis.fetch } = {}) {
  const deps = (e: import("../../../server/connectors/contracts/_shapes.ts").Env) =>
    fetch ? { env: e, fetch } : { env: e };
  return {
    label: "File reader at an address",
    connect: {
      async test({ key }: { key?: string } = {}) {
        const token = keyFor({ typed: key, env: env[TOKEN_VAR] }).key;
        const r = await parseFile(
          { bytes: TEST_FILE, name: "file.txt" },
          deps({ [URL_VAR]: env[URL_VAR], [TOKEN_VAR]: token ?? "" })
        );
        if (r.ok || !NO_READER.includes(r.code)) return { state: "connected" };
        return { state: "failed", reason: errorOf(r.code)[1] };
      }
    },

    async read(input: unknown) {
      const p = contract.functions.read.input.safeParse(input);
      if (!p.success) throw new ConnectorError("invalid");
      const { type, base64 } = p.data;
      const bytes = Buffer.from(base64, "base64");
      if (type === "txt") return { text: bytes.toString("utf8").replace(/^﻿/, ""), pages: null };
      const r = await parseFile({ bytes, name: `file.${type}` }, deps(env));
      if (r.ok) return { text: r.text, pages: null };
      const [code, words] = errorOf(r.code);
      throw new ConnectorError(code, words);
    }
  };
}
