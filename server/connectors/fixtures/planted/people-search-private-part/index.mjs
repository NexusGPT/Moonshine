/* Planted (invented test data): the fixture people-search connector with getProfile() broken on purpose: a profile that carries a gender and a birth date.
   Its contract test must fail and name getProfile(). Never named in a settings file. */
import base from "../../people-search/index.mjs";

export default {
  ...base,
  label: "Planted people-search (people-search-private-part)",
  getProfile: async (/** @type {Parameters<typeof base.getProfile>[0]} */ q) => ({
    ...(await base.getProfile(q)),
    gender: "invented",
    birthDate: "1990-01-01"
  })
};
