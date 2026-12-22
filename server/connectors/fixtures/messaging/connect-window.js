/* The Connect window of the fixture messaging connector (invented test connector), built from the kit only
   (public/app/_kit/connect-kit.js). It needs no key: its Test asks the connector's own test, which asks the messaging
   stand-in when one is named. ctx: { state, brand, call(path, body), done(answer) }; it answers connected, failed with
   a reason, or closed. */
/** @type {import("../../contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect the messaging",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = frame.el.ownerDocument.createElement("p");
  words.textContent = "An invented messaging account for tests: it sends nothing and needs no key.";
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(words, test.el, line.el);
  return frame;
}
