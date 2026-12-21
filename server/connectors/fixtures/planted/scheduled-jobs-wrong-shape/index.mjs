/* Planted (invented test data): the fixture scheduled-jobs connector with start() broken on purpose: running as a count, not the names.
   Its contract test must fail and name start(). Never named in a settings file. */
import base from "../../scheduled-jobs/index.mjs";

export default {
  ...base,
  label: "Planted scheduled-jobs (scheduled-jobs-wrong-shape)",
  start: async () => ({ running: 1 })
};
