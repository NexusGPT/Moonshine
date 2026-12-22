/* The Connect window of the canned AI runner: there is nothing to connect, it says so in words.
   Built from the kit (public/app/_kit/connect-kit.js). ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({ title: "Canned answers", brand: ctx.brand, onClose: () => ctx.done({ result: "closed" }) });
  const line = kit.stateLine(
    "connected",
    "No key needed: every AI step replays its own cases. Set the Nexus or the direct runner in the settings file to use a model."
  );
  frame.body.append(line.el);
  return frame;
}
