/* The "off" e-mail connector (kind "email", the default): the app sends no e-mail. send() throws ConnectorError
   "not-connected" and calls nothing; an invitation's code is then handed over by the team lead, as the Team screen says.
   No key, nothing to sign in: connect.test() answers connected (the connector works: it sends nothing).
   Contract: server/connectors/contracts/email.mjs (guide docs/connectors/email.md). */

import { ConnectorError } from "../../../server/connectors/errors.mjs";

export const OFF_WORDS = "e-mail is off: the app sends no e-mail";

/** @type {import("../../../server/connectors/contracts/email.mjs").EmailConnector} */
const off = {
  label: "No e-mail: the app sends none",
  off: true,
  connect: { test: async () => ({ state: "connected" }) },
  send: async () => {
    throw new ConnectorError("not-connected", OFF_WORDS);
  }
};
export default off;
