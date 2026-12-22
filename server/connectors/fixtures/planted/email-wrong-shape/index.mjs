/* Planted (invented test data): the fixture e-mail connector with send() broken on purpose: it answers the address it
   was given beside the id. Its contract test must fail and name send(). Never named in a settings file. */
import base from "../../email/index.mjs";

export default {
  ...base,
  label: "Planted e-mail (email-wrong-shape)",
  send: async (/** @type {Parameters<typeof base.send>[0]} */ { to }) => ({ id: "planted-1", to })
};
