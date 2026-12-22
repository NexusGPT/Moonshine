/* The Connect window of the people search "nexus-similar", built from the kit only (public/app/_kit/connect-kit.js).
   The tool and its sign-in are set on the server; the window takes the Nexus key (shown by its last 4 characters only)
   and tests it. It answers once: connected, failed with the reason, or closed.
   ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect the similar-people search",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = document.createElement("p");
  words.textContent =
    "The search runs through the firm's Nexus tool. The tool and its sign-in are set on the server; paste the Nexus key here, or leave it empty to use the server's key. Each search, profile or similar-people call costs one credit.";
  const key = kit.keyBox({ label: "Nexus key", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const typed = key.value();
    const r = await ctx.call("test", typed ? { key: typed } : {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(words, key.el, test.el, line.el);
  return frame;
}
