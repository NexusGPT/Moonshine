/* Planted (invented test data): the fixture sign-in connector with start() broken on purpose: a kind outside form and redirect.
   Its contract test must fail and name start(). Never named in a settings file. */
import base from "../../sign-in/index.mjs";

export default { ...base, label: "Planted sign-in (sign-in-wrong-shape)", start: async () => ({ kind: "popup" }) };
