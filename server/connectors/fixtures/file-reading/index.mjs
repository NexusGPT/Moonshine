/* The fixture file-reading connector (invented test connector): it reads plain text files only and answers
   a fixed invented text for the other types. */
/** @import { FileReadingConnector } from "../../contracts/file-reading.mjs" */

/** @type {FileReadingConnector} */
const connector = {
  label: "Fixture file reading",
  connect: { test: async () => ({ state: "connected" }) },
  read: async ({ type, base64 }) =>
    type === "txt"
      ? { text: Buffer.from(base64, "base64").toString("utf8"), pages: null }
      : { text: "Invented text of an invented document.", pages: 1 }
};
export default connector;
