/* The Connect window of the messaging connector "unipile", built from the kit (public/app/_kit/connect-kit.js).
   No key box: the person signs in their LinkedIn or mail account on Unipile's hosted page, opened in a pop-up by
   their own click (the password never passes through this app). Then Test checks that an account is signed in.
   ctx: { state, brand, call(path, body), done(answer) }; it answers connected, failed with a reason, or closed. */
/** @type {import("../../../server/connectors/contracts/_shapes.mjs").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect your messaging account",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const words = document.createElement("p");
  words.textContent =
    "Press Sign in: a small window opens where you sign in to your LinkedIn or mail account. When you are done, close it and press Test.";
  const line = kit.stateLine(ctx.state.state);
  const failed = (/** @type {string} */ reason) => {
    line.set("failed", reason);
    ctx.done({ result: "failed", reason });
  };
  const signIn = document.createElement("button");
  signIn.type = "button";
  signIn.className = "ck-signin";
  signIn.dataset.main = "";
  signIn.textContent = "Sign in";
  signIn.addEventListener("click", async () => {
    signIn.disabled = true;
    try {
      const r = await ctx.call("link", {});
      if (r && typeof r.url === "string") window.open(r.url, "connect-messaging", "popup,width=520,height=720");
      else failed((r && r.error && r.error.message) || "the sign-in link could not be made");
    } finally {
      signIn.disabled = false;
    }
  });
  const test = kit.testButton(async () => {
    line.set("testing");
    const r = await ctx.call("test", {});
    if (r && r.state === "connected") {
      line.set("connected");
      ctx.done({ result: "connected" });
    } else failed((r && r.reason) || "the test failed");
  });
  frame.body.append(words, signIn, test.el, line.el);
  return frame;
}
