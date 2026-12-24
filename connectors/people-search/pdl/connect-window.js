/* The Connect window of the People Data Labs people search, built from the kit only (public/app/_kit/connect-kit.js).
   A key box (a kept key shows its last 4 characters only), what a search costs, one Test button, the state line.
   ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect People Data Labs",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const key = kit.keyBox({
    label: "Key of People Data Labs",
    last4: ctx.state.last4,
    help: {
      words: "Your key is in your People Data Labs dashboard.",
      url: "https://dashboard.peopledatalabs.com/api-keys",
      action: "Open my keys"
    }
  });
  const cost = kit.cost("Each person a search finds costs 1 credit of your account.");
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(key.el, cost.el, test.el, line.el);
  return frame;
}
