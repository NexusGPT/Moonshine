/* The fixture messaging connector: invented conversations, held in memory. It never sends: every send()
   answers "dry-run". */

let n = 0;
export default {
  label: "Fixture messaging",
  connect: { test: async () => ({ state: "connected" }) },
  send: async () => ({ id: `fixture-message-${++n}`, state: "dry-run" }),
  listThreads: async () => ({
    threads: [{ id: "thread-1", with: "Neliah Brustor", channel: "email", last: { at: "2026-11-04T10:00", from: "them", text: "Invented reply." } }],
  }),
  channels: async () => [{ id: "email", label: "E-mail" }, { id: "network", label: "Network messages" }],
};
