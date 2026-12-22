/* The fixture typing-suggestions connector (invented test connector): suggestions from a short invented list. */
/** @import { TypingSuggestionsConnector } from "../../contracts/typing-suggestions.mjs" */

const WORDS = ["Planner", "Planning engineer", "Project planner", "Site engineer", "Cost engineer"];
/** @type {TypingSuggestionsConnector} */
const connector = {
  label: "Fixture typing suggestions",
  connect: { test: async () => ({ state: "connected" }) },
  suggest: async ({ text }) => ({
    suggestions: WORDS.filter(w => w.toLowerCase().includes(String(text).toLowerCase())).slice(0, 10)
  })
};
export default connector;
