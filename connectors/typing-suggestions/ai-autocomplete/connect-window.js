/* The Connect window of the ai-autocomplete typing suggestions, built from the kit only (public/app/_kit/connect-kit.js).
   One key box (a public key pk_v1_..., or a secret key sk_v1_... with the product set on the server); a kept key shows only
   its last 4 characters. Test sends the typed key to the server, which tries it. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Typing suggestions: ai-autocomplete.com",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const key = kit.keyBox({ label: "Key of ai-autocomplete.com (public key pk_v1_...)", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(key.el, test.el, line.el);
  return frame;
}
