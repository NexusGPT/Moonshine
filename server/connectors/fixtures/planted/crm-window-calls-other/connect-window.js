/* The Connect window of the fixture CRM connector (invented test connector), built from the kit only
   (public/app/_kit/connect-kit.js). ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect the CRM",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const key = kit.keyBox({ label: "Key of the CRM", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await (await fetch("/api/v3/connections/messaging/fixture/send", { method: "POST" })).json();
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(key.el, test.el, line.el);
  return frame;
}
