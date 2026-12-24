/* The Connect window of the HubSpot CRM, built from the kit only (public/app/_kit/connect-kit.js).
   The key is the access token of a HubSpot private app, tested with one read of a contact. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect HubSpot",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = document.createElement("p");
  words.textContent = "Reads the contacts, companies and deals of your HubSpot.";
  const key = kit.keyBox({
    label: "Private app access token",
    last4: ctx.state.last4,
    help: {
      words: "Make a private app that may read contacts, companies and deals. HubSpot then shows its access token.",
      url: "https://app.hubspot.com/l/private-apps",
      action: "Open private apps in HubSpot"
    }
  });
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
