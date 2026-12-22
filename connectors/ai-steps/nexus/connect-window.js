/* The Connect window of the Nexus AI runner, built from the kit only (public/app/_kit/connect-kit.js): the key box
   (only its last 4 characters are ever shown), the Test button and the state line, and how the tasks are made.
   ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect Nexus AI tasks",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const how = frame.body.ownerDocument.createElement("p");
  how.textContent =
    "Each AI step runs as one Nexus AI task. Make the twelve tasks once with pnpm run setup:nexus-ai, then set the lines it prints and restart.";
  const key = kit.keyBox({ label: "Key of the Nexus task API", last4: ctx.state.last4 });
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", { key: key.value() });
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(how, key.el, test.el, line.el);
  return frame;
}
