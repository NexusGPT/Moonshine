/* The Connect window of the built-in file reading, built from the kit only (public/app/_kit/connect-kit.js).
   The readers are inside the app: no key and no sign-in. The window says so and tests that both readers load.
   ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "File reading: built in",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = frame.body.ownerDocument.createElement("p");
  words.textContent =
    "PDF, Word and text files are read inside this app. No key is needed and no file leaves it. A scanned file without text is not read: it needs OCR, which is off.";
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
    else ctx.done({ result: "failed", reason: r.reason || "the test failed" });
  });
  frame.body.append(words, test.el, line.el);
  return frame;
}
