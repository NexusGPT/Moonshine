/* The Connect window of the outside caller, built from the kit (public/app/_kit/connect-kit.js). A scheduler outside
   this app starts each job with a POST and the app's secret in a header; the window keeps that secret (only its last
   4 characters are shown back) and tests it. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Scheduled jobs: started from outside",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = frame.body.ownerDocument.createElement("p");
  words.textContent =
    "A scheduler outside this app starts each job (crm-copy, searches, sequences) with a POST to the schedule address of this app, followed by the job's name. It sends the secret below in the header x-schedule-secret; a call without it is refused.";
  const key = kit.keyBox({ label: "Secret of the scheduled jobs (16 characters or more)", last4: ctx.state.last4 });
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
