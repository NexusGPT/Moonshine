/* The "off" typing-suggestions connector (kind "typing-suggestions", the default): no suggestions service is used.
   suggest() answers no suggestion and calls nothing; it has no readSentence(), so the core route
   (server/app/routes/v3/autocomplete.mjs) answers no field and the Search start box lights its fields by the page's own
   reader (public/app/ui/screen.js `read`). No key, nothing to sign in: connect.test() answers connected.
   Contract: server/connectors/contracts/typing-suggestions.mjs (guide docs/connectors/typing-suggestions.md). */

export default {
  label: "No typing suggestions",
  off: true,
  connect: { test: async () => ({ state: "connected" }) },
  suggest: async () => ({ suggestions: [] })
};
