/* Planted (invented test data): the fixture ai-steps connector with run() broken on purpose: the output as text, not an object.
   Its contract test must fail and name run(). Never named in a settings file. */
import base from "../../ai-steps/index.mjs";

export default {
  ...base,
  label: "Planted ai-steps (ai-steps-wrong-shape)",
  run: async () => ({ output: "invented", sample: false })
};
