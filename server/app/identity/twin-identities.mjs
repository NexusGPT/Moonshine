/* The six test people of the twin, read once from journeys/fixtures/app/identities.json and
   checked against the contract (twinIdentitiesResponseSchema). Twin only: the hosted app never
   calls this, and the file need not exist in the image. */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { twinIdentitiesResponseSchema } from "../../../src/contracts/index.mjs";
import { ApiError } from "../router.mjs";
import { faultOf } from "../db/database.mjs";
import { TWIN_IDENTITIES_FILE } from "./constants.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** @type {import('zod').infer<typeof twinIdentitiesResponseSchema> | null} */
let cached = null;

/**
 * @returns {Promise<import('zod').infer<typeof twinIdentitiesResponseSchema>>}
 * @throws {ApiError} `unavailable` when the file is missing or breaks the contract
 */
export async function loadTwinIdentities() {
  if (cached) return cached;
  const file = path.join(REPO, TWIN_IDENTITIES_FILE);
  let parsed;
  try {
    parsed = twinIdentitiesResponseSchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch (e) {
    console.error(`[identity] test identities unreadable: ${faultOf(e).message}`);
    throw new ApiError(
      "unavailable",
      `the test identities ${TWIN_IDENTITIES_FILE} cannot be read: ${faultOf(e).message}`
    );
  }
  cached = parsed;
  return cached;
}

/** The fixture person with this id, or null. */
export async function findTwinIdentity(/** @type {string} */ id) {
  const { people } = await loadTwinIdentities();
  return people.find(p => p.id === id) ?? null;
}
