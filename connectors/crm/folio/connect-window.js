/* The Connect window of the Folio CRM, built from the kit only (public/app/_kit/connect-kit.js).
   The key is tested against Folio's address.
   ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({ title: "Connect Folio", brand: ctx.brand, onClose: () => ctx.done({ result: "closed" }) });
  const words = document.createElement("p");
  words.textContent = "Reads the people, companies and requests of your Folio.";
  const key = kit.keyBox({ label: "Key of Folio", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const typed = key.value();
    const r = await ctx.call("test", typed ? { key: typed } : {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(words, key.el, test.el, line.el);
  return frame;
}
