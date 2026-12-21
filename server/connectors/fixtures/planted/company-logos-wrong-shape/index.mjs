/* Planted (invented test data): the fixture company-logos connector with find() broken on purpose: a field logo the contract does not name.
   Its contract test must fail and name find(). Never named in a settings file. */
import base from "../../company-logos/index.mjs";

export default {
  ...base,
  label: "Planted company-logos (company-logos-wrong-shape)",
  find: async () => ({ logo: "invented.png" })
};
