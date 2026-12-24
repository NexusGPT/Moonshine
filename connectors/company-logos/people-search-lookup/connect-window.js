/* The Connect window of the company-logos connector "people-search-lookup", built from the kit only
   (public/app/_kit/connect-kit.js). ctx: { state, brand, call(path, body), done(answer) }.
   It answers once: connected, failed with the reason in words, or closed. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect the company pages for logos",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const key = kit.keyBox({ label: "Key of the tool", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  const cost = kit.cost("Each company looked up costs up to 3 credits of the account, and each test 1.");
  frame.body.append(key.el, cost.el, test.el, line.el);
  return frame;
}
