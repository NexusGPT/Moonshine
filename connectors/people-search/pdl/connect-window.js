/* The Connect window of the People Data Labs people search, built from the kit only (public/app/_kit/connect-kit.js).
   A key box (a kept key shows its last 4 characters only), words on the paid switch, one Test button, the state line.
   ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect People Data Labs",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = frame.el.ownerDocument.createElement("p");
  words.setAttribute("data-pdl-words", "");
  words.textContent =
    "Each person a search returns costs one credit of your account. Searches call the service only when the server's paid switch is on; while it is off they answer recorded, invented people.";
  const key = kit.keyBox({ label: "Key of People Data Labs", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(words, key.el, test.el, line.el);
  return frame;
}
