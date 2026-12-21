/* The fixture messaging connector: invented conversations, held in memory. It never sends: every send()
   answers "dry-run".

   Its account can be made to fail on demand: when the environment variable MOONSHINE_FIXTURE_MESSAGING_STATUS names
   a stand-in messaging service on this machine (journeys/lib/stand-ins.mjs serviceStandIn("messaging"), an address
   http://127.0.0.1:<port>), connect.test() asks its GET /status at each call: connected while the stand-in answers
   { state: "connected" }, failed with a reason while it is stopped. An address off this machine is never called.
   Unset: connect.test() answers connected. It needs no key (connect.needsKey false): its Connect window has no key box.
   repliedSince() answers that nobody wrote back: the invented people never reply. */

const STATUS_VAR = "MOONSHINE_FIXTURE_MESSAGING_STATUS";
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+\/?$/;
const ASK_MS = 3000;

async function testAccount() {
  const at = String(process.env[STATUS_VAR] ?? "").trim();
  if (!at) return { state: "connected" };
  if (!LOCAL.test(at)) return { state: "failed", reason: "the messaging stand-in must be on this machine" };
  try {
    const r = await fetch(`${at.replace(/\/$/, "")}/status`, { signal: AbortSignal.timeout(ASK_MS) });
    const j = r.ok ? await r.json().catch(() => null) : null;
    return j && j.state === "connected"
      ? { state: "connected" }
      : { state: "failed", reason: "the messaging account says it is not connected" };
  } catch {
    return { state: "failed", reason: "the messaging account does not answer" };
  }
}

let n = 0;
export default {
  label: "Fixture messaging",
  connect: { needsKey: false, test: testAccount },
  send: async () => ({ id: `fixture-message-${++n}`, state: "dry-run" }),
  listThreads: async () => ({
    threads: [
      {
        id: "thread-1",
        with: "Neliah Brustor",
        channel: "email",
        last: { at: "2026-11-04T10:00", from: "them", text: "Invented reply." }
      }
    ]
  }),
  channels: async () => [
    { id: "email", label: "E-mail" },
    { id: "network", label: "Network messages" }
  ],
  repliedSince: async () => ({ replied: false })
};
