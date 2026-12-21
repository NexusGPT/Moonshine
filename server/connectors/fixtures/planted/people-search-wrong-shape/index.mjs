/* Planted (invented test data): the fixture people-search connector with search() broken on purpose: people as a word, not an array.
   Its contract test must fail and name search(). Never named in a settings file. */
import base from "../../people-search/index.mjs";

export default {
  ...base,
  label: "Planted people-search (people-search-wrong-shape)",
  search: async () => ({ people: "none", total: 0, next: null })
};
