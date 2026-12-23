/* The Connect window of the file reader at an address, built from the kit only (public/app/_kit/connect-kit.js): the address
   and the token, kept together as the connector's key in the order index.ts opens it.
   ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect the file reader",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = "It turns a PDF or a Word file into text. Plain text files are read in this app and never sent.";
  const fields = kit.fields(
    [
      { name: "address", label: "Address of the file reader", type: "url", placeholder: "https://reader.example.com" },
      { name: "token", label: "Token", type: "secret" }
    ],
    { last4: ctx.state.last4 }
  );
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    const missing = fields.missing();
    if (missing) return line.set("missing", missing);
    line.set("testing");
    const v = fields.values();
    const r = await ctx.call("test", fields.typed() ? { key: kit.pack([v.address, v.token]) } : {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(words, fields.el, test.el, line.el);
  return frame;
}
