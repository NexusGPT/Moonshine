/* The Connect window of the "smtp" e-mail connector, built from the kit only (public/app/_kit/connect-kit.js). It asks who
   the email is with, then only what that provider needs from the person: the server and the port of the known ones are here.
   Connect signs in to the server; the window then says which address is used and offers a test email. What was typed is kept
   as the connector's key, in the order index.ts opens it (server, port, user, password, sender).
   ctx: { state, brand, call(path, body), done(answer), mayType, kept }. */
/** @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowField} Field */
/** @typedef {{ label: string, logo: import("../../../server/connectors/contracts/_shapes.ts").WindowLogo, server?: string, port?: string, fields: Field[], refused?: string }} Provider */

/** @type {Field} */
const ADDRESS = { name: "address", label: "Email address", type: "email", placeholder: "you@example.com" };
/** @type {Provider[]} */
const PROVIDERS = [
  {
    label: "Gmail",
    logo: {
      box: "52 42 88 66",
      paths: [
        ["#4285f4", "M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6"],
        ["#34a853", "M120 108h14c3.32 0 6-2.69 6-6V59l-20 15"],
        ["#fbbc04", "M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2"],
        ["#ea4335", "M72 74V48l24 18 24-18v26L96 92"],
        ["#c5221f", "M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2"]
      ]
    },
    server: "smtp.gmail.com",
    port: "465",
    fields: [
      ADDRESS,
      {
        name: "password",
        label: "App password",
        type: "secret",
        placeholder: "16 letters",
        help: {
          words: "Google makes a password just for this app. Your account needs 2-step verification.",
          url: "https://myaccount.google.com/apppasswords",
          action: "Create an app password"
        }
      }
    ],
    refused: "Google refused it: paste an app password, not your usual one, and check the address."
  },
  {
    label: "Microsoft 365",
    logo: {
      box: "0 0 21 21",
      paths: [
        ["#f25022", "M0 0h10v10H0z"],
        ["#7fba00", "M11 0h10v10H11z"],
        ["#00a4ef", "M0 11h10v10H0z"],
        ["#ffb900", "M11 11h10v10H11z"]
      ]
    },
    server: "smtp.office365.com",
    port: "587",
    fields: [
      ADDRESS,
      {
        name: "password",
        label: "Password",
        type: "secret",
        help: {
          words:
            "Your IT administrator must turn on Authenticated SMTP for the mailbox. In January 2027 Microsoft also turns off passwords for sending: the administrator can turn them back on, for now.",
          url: "https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/authenticated-client-smtp-submission",
          action: "See how to turn it on"
        }
      }
    ],
    refused:
      "Microsoft refused it: check the password, and ask your IT administrator whether Authenticated SMTP and sign-in with a password are on for this mailbox."
  },
  {
    label: "Another provider",
    logo: { box: "0 0 24 24", line: "M3 6.5h18v11H3zM3.5 7l8.5 6 8.5-6" },
    fields: [
      ADDRESS,
      { name: "password", label: "Password", type: "secret" },
      {
        name: "server",
        label: "Mail server",
        type: "text",
        placeholder: "smtp.example.com",
        help: { words: "Your provider's help pages call it the SMTP or outgoing server, and give its port." }
      },
      { name: "port", label: "Port", type: "number", value: "465", beside: true },
      { name: "user", label: "Username, if different from the address", type: "text", optional: true }
    ]
  }
];

/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({ title: "Your email", brand: ctx.brand, onClose: () => ctx.done({ result: "closed" }) });
  const line = kit.stateLine("missing", "");
  /** @type {Provider | undefined} */
  let provider;
  /** @type {ReturnType<typeof kit.fields> | undefined} */
  let form;
  const connect = async () => {
    const missing = form?.missing();
    if (missing) return line.set("missing", missing);
    line.set("testing");
    const from = provider,
      tiles = frame.body.querySelectorAll("[data-ck-pick]");
    for (const t of tiles) t.toggleAttribute("disabled", true);
    const r = await ctx.call("test", from && form ? { key: packed(from, form.values()) } : {}).finally(() => {
      for (const t of tiles) t.toggleAttribute("disabled", false);
    });
    if (r.state === "connected") return ctx.mayType ? inUse(r.account, true) : ctx.done({ result: "connected" });
    if (/refused the user.*\(5\d\d\)/.test(r.reason ?? "") && from?.refused) line.say(from.refused, false);
    else line.set(r.state, r.reason);
  };

  /** @param {Provider} from @param {Record<string, string>} v */
  function packed(from, v) {
    /* Google shows its app password in groups of four letters */
    const password = from.label === "Gmail" ? v.password.replace(/\s/g, "") : v.password;
    return kit.pack([from.server ?? v.server, from.port ?? v.port, v.user ?? "", password, v.address]);
  }

  /** @param {boolean} [again] what is set up already can be tried again as it is */
  function ask(again) {
    const tiles = kit.pick("Who is your email with?", PROVIDERS, picked => {
      const address = form?.values().address;
      provider = picked;
      form = kit.fields(
        picked.fields.map(f => (f === ADDRESS ? { ...f, value: address } : f)),
        { fresh: true }
      );
      line.say("");
      frame.body.replaceChildren(tiles.el, form.el, kit.testButton(connect).el, line.el);
      form.focus();
    });
    frame.body.replaceChildren(
      ...(ctx.mayType ? [tiles.el] : []),
      ...(again ? [kit.testButton(connect).el] : []),
      line.el
    );
  }

  /** @param {string | null | undefined} address @param {boolean} now */
  function inUse(address, now) {
    line.say("");
    const test = kit.action("Send me a test email", async () => {
      line.say("Sending…");
      const r = await ctx.call("send-test", {});
      if (r.to) line.say(`Sent to ${r.to}. It can take a minute.`, true);
      else line.say(`The email was not sent: ${r.reason}.`, false);
    });
    const next = now
      ? kit.action("Done", () => ctx.done({ result: "connected" }), true)
      : kit.action("Use another address", () => ask());
    frame.body.replaceChildren(
      kit.good(`Team invitations are ${now ? "now " : ""}sent from ${address || "your mail server"}`).el,
      kit.row(test.el, next.el).el,
      line.el
    );
    test.el.focus();
  }

  if (ctx.state.state === "connected" && ctx.mayType) inUse(ctx.state.account, false);
  else {
    ask(ctx.kept || !ctx.mayType);
    if (ctx.state.state === "failed") line.set("failed", ctx.state.reason);
  }
  return frame;
}
