/* The Connect window of the direct AI runner, built from the kit only (public/app/_kit/connect-kit.js).
   The key typed here is tested by the connector's connect.test (it reads the chat service's list of models); the address
   and the default model are settings of the server. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect a model",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const key = kit.keyBox({
    label: "Key of the chat service (the common chat interface; its address and model are set on the server)",
    last4: ctx.state.last4
  });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(key.el, test.el, line.el);
  return frame;
}
