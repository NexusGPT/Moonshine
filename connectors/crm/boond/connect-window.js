/* The Connect window of the example CRM connector, built from the kit only (public/app/_kit/connect-kit.js).
   The key is the Nexus key of the CRM tool; the tool id and the credential id stay on the server. Test posts the typed
   key (or nothing, to test the kept one) to the connector's own test; the window answers once: connected, failed with
   the reason, or closed. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect the CRM",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const key = kit.keyBox({ label: "Nexus key of the CRM tool", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const typed = key.value().trim();
    const r = await ctx.call("test", typed ? { key: typed } : {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(key.el, test.el, line.el);
  return frame;
}
