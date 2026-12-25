/* The Connect window of the messaging connector "prism", built from the kit only (public/app/_kit/connect-kit.js; guide
   docs/connectors/connect-window.md). ctx: { state, brand, call(path, body), done(answer) }.
   Its Test reads the account list with the key, so the key is kept before any member signs in; each member then signs in
   their own LinkedIn account on the service's page. The key typed goes to the server only; a kept key shows its last 4
   characters. It answers once: connected after a test that works; failed with the reason when it is closed after a test
   that failed; closed when it is closed before any test. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  /** @type {string | null} */
  let failed = null;
  const frame = kit.frame({
    title: "Connect Prism",
    brand: ctx.brand,
    onClose: () => ctx.done(failed ? { result: "failed", reason: failed } : { result: "closed" })
  });
  const key = kit.keyBox({
    label: "Prism key",
    last4: ctx.state.last4,
    help: {
      words:
        "Prism sends you your first key by email. One key finds people and sends messages: connecting sets up both.",
      url: "https://tryprism.com/developers",
      action: "See how to get a key"
    }
  });
  const cost = kit.cost(
    "Each person a search finds costs 1 credit. Contact details and a fresh copy of a profile use credits too."
  );
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") {
      ctx.done({ result: "connected" });
      frame.close();
    } else failed = r.reason || "the test failed";
  });
  frame.body.append(key.el, cost.el, test.el, line.el);
  return frame;
}
