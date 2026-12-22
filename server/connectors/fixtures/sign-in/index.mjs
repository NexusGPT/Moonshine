/* The fixture sign-in connector (invented test connector): one invented person, one invented password,
   sessions in memory. Never used outside tests. */
/** @import { SignInConnector } from "../../contracts/sign-in.mjs" */

import { randomBytes } from "node:crypto";

const PERSON = { id: "member-fixture-1", email: "ines.vandaal@example.test", name: "Ines Vandaal" };
const PASSWORD = "invented-password";
const sessions = new Map();

/** @type {SignInConnector} */
const connector = {
  label: "Fixture sign-in",
  connect: { test: async () => ({ state: "connected" }) },
  start: async () => ({ kind: "form" }),
  signIn: async ({ email, password }) => {
    if (email.toLowerCase() !== PERSON.email || password !== PASSWORD)
      return { ok: false, reason: "the e-mail or the password is wrong" };
    const session = randomBytes(24).toString("hex");
    sessions.set(session, PERSON);
    return { ok: true, person: PERSON, session };
  },
  personOf: async ({ session }) => sessions.get(session) ?? null
};
export default connector;
