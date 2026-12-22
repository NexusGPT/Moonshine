/* The Connect window of the Salesforce CRM, built from the kit only (public/app/_kit/connect-kit.js).
   Three boxes: the instance address, the client id and the client secret of the connected app (two key boxes). Test
   joins them into one key, "<address>|<client id>|<client secret>" (the address left out when its box is empty: the
   connector then reads it from its settings), and posts it to the connector's own test. With no key the connector
   answers from its recorded invented replies. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect Salesforce",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = document.createElement("p");
  words.textContent =
    "Without a key, the connector answers from recorded invented replies and nothing leaves this machine. Type the address of your instance and the client id and secret of a connected app that uses the client credentials flow.";
  const label = document.createElement("label");
  label.style.display = "grid";
  label.style.gap = "4px";
  const span = document.createElement("span");
  span.textContent = "Instance address (https://, empty: the address of the settings)";
  const address = document.createElement("input");
  address.type = "url";
  address.autocomplete = "off";
  address.spellcheck = false;
  address.placeholder = "https://your-domain.my.salesforce.com";
  label.append(span, address);
  const id = kit.keyBox({ label: "Client id (consumer key) of the connected app" });
  const secret = kit.keyBox({ label: "Client secret (consumer secret) of the connected app", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    const a = address.value.trim(),
      i = id.value().trim(),
      s = secret.value().trim();
    if ((i || s || a) && !(i && s)) {
      line.set("failed", "type both the client id and the client secret");
      return;
    }
    line.set("testing");
    const r = await ctx.call("test", i ? { key: [a, i, s].filter(Boolean).join("|") } : {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(words, label, id.el, secret.el, test.el, line.el);
  return frame;
}
