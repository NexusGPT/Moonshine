/* The Connect window of the Nexus sign-in, built from the kit only (public/app/_kit/connect-kit.js).
   No key: the Nexus edge signs people in and names them to the app. The window says so and tests that the copy is
   marked as behind the edge. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Sign-in: through Nexus",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = frame.body.ownerDocument.createElement("p");
  words.textContent =
    "People sign in through Nexus before they reach this app; Nexus tells the app who they are. No key or password is kept here.";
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
