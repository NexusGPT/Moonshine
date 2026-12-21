/* Planted (invented test data): the fixture crm connector with listNeeds() broken on purpose: the list of needs as a bare array, not { items, next }.
   Its contract test must fail and name listNeeds(). Never named in a settings file. */
import base from "../../crm/index.mjs";

export default {
  ...base,
  label: "Planted crm (crm-wrong-shape)",
  listNeeds: async () => [{ id: "need-1", title: "Invented planner" }]
};
