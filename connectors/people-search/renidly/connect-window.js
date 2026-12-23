/* The Connect window of the renidly people search, built from the kit only (public/app/_kit/connect-kit.js; guide
   docs/connectors/connect-window.md). ctx: { state, brand, call(path, body), done(answer) }.
   It answers once: connected after a test that works; failed with the reason when it is closed after a test that failed;
   closed when it is closed before any test. The key typed goes to the server only; a kept key shows its last 4 characters. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  /** @type {string | null} */
  let failed = null;
  const frame = kit.frame({
    title: "Connect Renidly",
    brand: ctx.brand,
    onClose: () => ctx.done(failed ? { result: "failed", reason: failed } : { result: "closed" })
  });
  const key = kit.keyBox({
    label: "Renidly key",
    last4: ctx.state.last4,
    help: {
      words: "Your key is in your Renidly dashboard.",
      url: "https://renidly.com/dashboard/key",
      action: "Open my key in Renidly"
    }
  });
  const cost = kit.cost("Each page of a search costs 1 credit, up to 50 people, and so does a full profile.");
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
