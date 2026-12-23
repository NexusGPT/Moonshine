/* The Connect window of the Salesforce CRM, built from the kit only (public/app/_kit/connect-kit.js).
   Three boxes: the instance address, the client id and the client secret of the connected app, joined into the one key the
   connector reads, "<address>|<client id>|<client secret>", and posted to its own test. With the boxes left empty the kept
   key is tested. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect Salesforce",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const fields = kit.fields(
    [
      {
        name: "address",
        label: "Address of your Salesforce",
        type: "url",
        placeholder: "https://your-domain.my.salesforce.com"
      },
      { name: "id", label: "Client ID of the connected app", type: "secret" },
      {
        name: "secret",
        label: "Client secret of the connected app",
        type: "secret",
        help: {
          words:
            "In Salesforce, a connected app that uses the client credentials flow has both, as its consumer key and consumer secret."
        }
      }
    ],
    { last4: ctx.state.last4 }
  );
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    const missing = fields.missing();
    if (missing) return line.set("missing", missing);
    line.set("testing");
    const { address, id, secret } = fields.values();
    const r = await ctx.call("test", fields.typed() ? { key: [address, id.trim(), secret.trim()].join("|") } : {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(fields.el, test.el, line.el);
  return frame;
}
