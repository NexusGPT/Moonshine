/* The Connect window of the "smtp" e-mail connector, built from the kit only (public/app/_kit/connect-kit.js): what a mail
   server needs, kept together as the connector's key in the order index.ts opens it (server, port, user, password, sender),
   and a Connect that signs in to the server. ctx: { state, brand, call(path, body), done(answer) }. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: "Connect your email",
    brand: ctx.brand,
    onClose: () => ctx.done({ result: "closed" })
  });
  const fields = kit.fields(
    [
      {
        name: "server",
        label: "Mail server",
        type: "text",
        placeholder: "smtp.example.com",
        help: { words: "Your email provider's help pages call it the SMTP or outgoing server, and give its port." }
      },
      { name: "port", label: "Port", type: "number", value: "465" },
      { name: "sender", label: "Sender's address", type: "email", placeholder: "recruiting@example.com" },
      {
        name: "user",
        label: "User name, if it is not the sender's address",
        type: "text",
        optional: true
      },
      {
        name: "password",
        label: "Password",
        type: "secret",
        help: { words: "Many providers want an app password here, made in the account's security settings." }
      }
    ],
    { last4: ctx.state.last4 }
  );
  const line = kit.stateLine(ctx.state.state);
  const test = kit.testButton(async () => {
    const missing = fields.missing();
    if (missing) return line.set("missing", missing);
    line.set("testing");
    const v = fields.values();
    const key = kit.pack([v.server, v.port, v.user, v.password, v.sender]);
    const r = await ctx.call("test", fields.typed() ? { key } : {});
    line.set(r.state, r.reason);
    if (r.state === "connected") ctx.done({ result: "connected" });
  });
  frame.body.append(fields.el, test.el, line.el);
  return frame;
}
