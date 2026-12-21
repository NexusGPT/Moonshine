/* Planted (invented test data): the fixture file-reading connector with read() broken on purpose: the text bare, not { text, pages }.
   Its contract test must fail and name read(). Never named in a settings file. */
import base from "../../file-reading/index.mjs";

export default {
  ...base,
  label: "Planted file-reading (file-reading-wrong-shape)",
  read: async () => "Invented text."
};
