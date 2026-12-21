/* Planted (invented test data): the fixture messaging connector with send() broken on purpose: a state outside sent and dry-run.
   Its contract test must fail and name send(). Never named in a settings file. */
import base from "../../messaging/index.mjs";

export default {
  ...base,
  label: "Planted messaging (messaging-wrong-shape)",
  send: async () => ({ id: "m-1", state: "queued" })
};
