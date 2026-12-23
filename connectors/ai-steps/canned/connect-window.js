/* The Connect window of the canned AI runner, built from the kit only (public/app/_kit/connect-kit.js). It needs no key and
   calls nothing outside. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({ title: "Sample answers", brand: ctx.brand, onClose: () => ctx.done({ result: "closed" }) });
  const words = document.createElement("p");
  words.textContent =
    "Every AI step gives the same sample answer, whatever you paste. No key is needed and nothing leaves this server. Connect a model to have your own job descriptions read.";
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(words, test.el, line.el);
  return frame;
}
