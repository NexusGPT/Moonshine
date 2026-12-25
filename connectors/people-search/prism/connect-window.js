/* The Connect window of the prism people search, built from the kit only (public/app/_kit/connect-kit.js; guide
   docs/connectors/connect-window.md). ctx: { state, brand, call(path, body), done(answer) }.
   Its Connect reads the balance of the account, which uses no credits. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect Prism",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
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
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(key.el, cost.el, test.el, line.el);
  return frame;
}
