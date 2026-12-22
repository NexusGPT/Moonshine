/* The Connect window of the "off" e-mail connector, built from the kit only (public/app/_kit/connect-kit.js).
   Off needs no key: the window says so and its Test asks the server that the connector answers.
   ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({ title: "E-mail: off", brand: ctx.brand, onClose: () => ctx.done({ result: "closed" }) });
  const words = kit.stateLine(
    "off",
    "the app sends no e-mail and no key is needed; an invitation's code is handed over by the team lead"
  );
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(words.el, test.el, line.el);
  return frame;
}
