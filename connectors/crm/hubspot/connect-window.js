/* The Connect window of the HubSpot CRM, built from the kit only (public/app/_kit/connect-kit.js).
   With no key the connector answers from its recorded invented replies; a key is the access token of a HubSpot private app,
   tested with one read of a contact. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect HubSpot",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = document.createElement("p");
  words.textContent =
    "Without a key, HubSpot answers from recorded invented replies and nothing leaves this machine. Type the access token of a HubSpot private app with read scopes to use your HubSpot.";
  const key = kit.keyBox({ label: "Private app access token", last4: ctx.state.last4 });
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
