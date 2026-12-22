/* The Connect window of the dry-run messaging, built from the kit (public/app/_kit/connect-kit.js). A dry run needs
   no key and sends nothing: the window says so, and its Test asks the connector's own test.
   ctx: { state, brand, call(path, body), done(answer) }; it answers connected, failed with a reason, or closed. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Messaging: dry run",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = frame.el.ownerDocument.createElement("p");
  words.textContent =
    "Every message, invitation, InMail and mail is kept as a dry run: nothing leaves this app. No key is needed.";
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
