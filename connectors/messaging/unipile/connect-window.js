/* The Connect window of the messaging connector "unipile", built from the kit (public/app/_kit/connect-kit.js), in two steps:
   the address and the key of the account at the service, kept together as the connector's key in the order index.ts opens
   it; then, while no LinkedIn or mail account is signed in there, Sign in opens the service's own page in a pop-up (the
   password never passes through this app) and Connect looks again. The sign-in is the administrator's; a member only
   tests. ctx: { state, brand, call(path, body), done(answer), mayType }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  let kept = false;
  const frame = kit.frame({
    title: "Connect Unipile",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const fields = kit.fields(
    [
      {
        name: "address",
        label: "API address",
        type: "text",
        placeholder: "api1.unipile.com:13111",
        help: {
          words: "Both are in your Unipile dashboard: the address is called DSN, the token is under Access Tokens.",
          url: "https://dashboard.unipile.com",
          action: "Open my Unipile dashboard"
        }
      },
      {
        name: "key",
        label: "Access token",
        type: "secret"
      }
    ],
    { last4: ctx.state.last4 }
  );
  const line = kit.stateLine(ctx.state.state);
  const signIn = document.createElement("button");
  signIn.type = "button";
  signIn.className = "ck-signin";
  signIn.textContent = "Sign in";
  signIn.addEventListener("click", async () => {
    signIn.disabled = true;
    const r = await ctx.call("link", {});
    signIn.disabled = false;
    if (typeof r.url === "string") window.open(r.url, "connect-messaging", "popup,width=520,height=720");
    else line.set("failed", r.reason || "the sign-in link could not be made");
  });
  const test = kit.testButton(async () => {
    const missing = fields.missing();
    if (missing) return line.set("missing", missing);
    line.set("testing");
    const v = fields.values();
    const typed = fields.typed() && !kept;
    const r = await ctx.call("test", typed ? { key: kit.pack([v.address, v.key]) } : {});
    if (r.state !== "connected") return line.set(r.state, r.reason);
    kept = true;
    if (r.account || !ctx.mayType) return ctx.done({ result: "connected" });
    fields.el.replaceWith(signIn);
    line.set("connected", "now sign in to the LinkedIn or mail account your messages leave from, then press Connect.");
  });
  frame.body.append(fields.el, test.el, line.el);
  return frame;
}
