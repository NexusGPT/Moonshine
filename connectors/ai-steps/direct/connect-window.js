/* The Connect window of the direct AI runner, built from the kit only (public/app/_kit/connect-kit.js): the address, the model
   and the key, kept together as the connector's key in the order index.ts opens it, and a Connect that asks the model one
   word. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect your AI",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const fields = kit.fields(
    [
      { name: "address", label: "Address of the service", type: "url", value: "https://api.openai.com/v1" },
      { name: "model", label: "Model", type: "text", value: "gpt-6.2-sol" },
      {
        name: "key",
        label: "Key",
        type: "secret",
        help: {
          words: "With OpenAI: sign in, open API keys and make one. It is shown once, when it is made.",
          url: "https://platform.openai.com/api-keys"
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
    const v = fields.values();
    const r = await ctx.call("test", fields.typed() ? { key: kit.pack([v.address, v.model, v.key]) } : {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(fields.el, test.el, line.el);
  return frame;
}
