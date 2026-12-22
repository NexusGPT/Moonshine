/* Planted (invented test data): the fixture people-search connector with search() broken on purpose: a search that refuses any value of the section loc (Locations).
   Its contract test must fail and name search(). Never named in a settings file. */
import base from "../../people-search/index.mjs";
import { ConnectorError } from "../../../errors.mjs";

export default {
  ...base,
  label: "Planted people-search (people-search-refuses-section)",
  search: async (/** @type {Parameters<typeof base.search>[0]} */ q) => {
    if (q?.sections?.loc) throw new ConnectorError("invalid", "this search takes no location");
    return base.search(q);
  }
};
