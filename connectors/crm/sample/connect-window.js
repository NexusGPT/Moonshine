/* The Connect window of the sample CRM, built from the kit only (public/app/_kit/connect-kit.js).
   The sample CRM needs no key: it reads invented files kept in the app's folder. The window says so and tests that
   the files read. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Sample CRM: invented data",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = document.createElement("p");
  words.textContent =
    "This CRM reads invented files kept in the app: clients and their needs, ten invented people, positionings and actions. No key is needed and nothing leaves this machine.";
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
