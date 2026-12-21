/* Planted (invented test data): the fixture crm connector with viewPeople() broken on purpose: a person of a view without
   the fields of the contract's person shape. Its contract test must fail and name viewPeople(). Never named in a settings file. */
import base from "../../crm/index.mjs";

export default {
  ...base,
  label: "Planted crm (crm-views-wrong-shape)",
  viewPeople: async () => ({ items: [{ id: "person-1", name: "Neliah Brustor" }], next: null })
};
