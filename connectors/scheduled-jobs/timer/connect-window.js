/* The Connect window of the timer, built from the kit only (public/app/_kit/connect-kit.js).
   The timer needs no key: it runs inside this app's server and keeps its leases in the app's own database. The window
   says so and tests that the database answers. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Scheduled jobs: timer of this app",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = frame.body.ownerDocument.createElement("p");
  words.textContent =
    "The app's own server runs the scheduled jobs at their times. No key is needed. With several servers on one database, each due job runs once.";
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
