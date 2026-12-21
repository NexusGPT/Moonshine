/* Planted (invented test data): the fixture typing-suggestions connector with suggest() broken on purpose: a bare array, not { suggestions }.
   Its contract test must fail and name suggest(). Never named in a settings file. */
import base from "../../typing-suggestions/index.mjs";

export default {
  ...base,
  label: "Planted typing-suggestions (typing-suggestions-wrong-shape)",
  suggest: async () => ["Planner"]
};
