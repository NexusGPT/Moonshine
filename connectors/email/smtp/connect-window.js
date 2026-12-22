/* The Connect window of the "smtp" e-mail connector, built from the kit only (public/app/_kit/connect-kit.js): the mail
   server's password (kept as the connector's key, shown by its last 4 characters) and a Test that signs in to the server.
   The server, its port and the from address are in the settings file. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect the e-mail",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = kit.stateLine(
    "mail server",
    "the server, its port and the from address are set in the settings file; type the password here"
  );
  const key = kit.keyBox({ label: "Password of the mail server", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(words.el, key.el, test.el, line.el);
  return frame;
}
