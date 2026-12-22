/* The Connect window of the file reader at an address, built from the kit only (public/app/_kit/connect-kit.js).
   The address is set on the server (APP_FILE_PARSER_URL); the token is typed here or set there (APP_FILE_PARSER_TOKEN).
   It answers once: connected, failed with the reason, or closed. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect the file reader",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words =
    "The file reader turns a PDF or a Word file into text. Its address is set on the server (APP_FILE_PARSER_URL). Type its token here, or set it on the server (APP_FILE_PARSER_TOKEN). Plain text files are read in this app and never sent.";
  const key = kit.keyBox({ label: "Token of the file reader", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(words, key.el, test.el, line.el);
  return frame;
}
