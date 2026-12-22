/* The fixture company-logos connector (invented test connector): one invented one-pixel picture for every
   company of sample/invented-names.json, none for the others. */
/** @import { CompanyLogosConnector } from "../../contracts/company-logos.mjs" */

import { readFileSync } from "node:fs";

const NAMES = new Set(
  JSON.parse(readFileSync(new URL("../../../../sample/invented-names.json", import.meta.url), "utf8")).names
);
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

/** @type {CompanyLogosConnector} */
const connector = {
  label: "Fixture company logos",
  connect: { test: async () => ({ state: "connected" }) },
  find: async ({ company }) => ({
    picture: NAMES.has(company) ? { type: "png", base64: PIXEL } : null,
    via: "the fixture's invented picture"
  })
};
export default connector;
