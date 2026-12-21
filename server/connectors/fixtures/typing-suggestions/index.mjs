/* The fixture typing-suggestions connector (invented test connector): suggestions from a short invented list. */

const WORDS = ["Planner", "Planning engineer", "Project planner", "Site engineer", "Cost engineer"];
export default {
  label: "Fixture typing suggestions",
  connect: { test: async () => ({ state: "connected" }) },
  suggest: async ({ text }) => ({
    suggestions: WORDS.filter(w => w.toLowerCase().includes(String(text).toLowerCase())).slice(0, 10)
  })
};
