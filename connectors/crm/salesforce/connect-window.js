/* The Connect window of the Salesforce CRM, built from the kit only (public/app/_kit/connect-kit.js): the six steps of an
   external client app, beside the three boxes they fill. The boxes make the one key the connector reads,
   "<address>|<consumer key>|<consumer secret>"; left empty, the kept key is tested. */

/* Written as Salesforce writes them, read on its screens on 24 December 2026. The sections it keeps closed are named, as
   nothing in them can be seen until they are opened. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").WindowSteps} */
const STEPS = {
  title: "Connect your CRM",
  who: "For a Salesforce administrator",
  list: [
    { acts: [{ open: "Open Salesforce", url: "https://login.salesforce.com/" }, { say: "copy the page's address" }] },
    {
      acts: [
        { go: ["Setup", "External Client App Manager"] },
        { press: "New External Client App" },
        { say: "any name, your email" }
      ]
    },
    {
      acts: [
        { press: "API (Enable OAuth Settings)" },
        { tick: "Enable OAuth" },
        { copy: "https://localhost/callback", label: "Callback URL" },
        { copy: "Manage user data via APIs (api)", label: "OAuth Scopes" },
        { say: "pick it, then press the arrow" }
      ]
    },
    { section: "Flow Enablement", acts: [{ tick: "Enable Client Credentials Flow" }, { press: "Create" }] },
    {
      acts: [
        { go: ["Policies"] },
        { press: "Edit" },
        { press: "OAuth Policies" },
        { tick: "Enable Client Credentials Flow" },
        { say: "again" },
        /* its hint there asks for an e-mail address: it wants the username, which looks like one and can be another */
        { go: ["Run As (Username)"] },
        { say: "from Setup › Users, not your email: you, or a user with:" },
        { copy: "API Enabled", permission: true },
        { copy: "Contact: Read", permission: true },
        { copy: "Account: Read", permission: true },
        { copy: "Opportunity: Read", permission: true },
        { copy: "Access Activities", permission: true },
        { press: "Save" },
        /* a field, not a right, and hidden from the Run As user by default. One line is all a laptop has room for: the way
           in full is in README.md */
        { say: "Object Manager › Contact: show Email Opt Out" }
      ]
    },
    {
      acts: [
        { go: ["Settings"] },
        { press: "OAuth Settings" },
        { press: "Consumer Key and Secret" },
        { say: "the code comes by email" }
      ]
    }
  ]
};

/* What the test of index.ts can point at: its TokenMark, and no-api, where neither a box nor a step is wrong. */
const MARKS = {
  address: { box: "address", words: "Paste the address from step 1." },
  id: { box: "id", words: "Copy it again, or wait 10 minutes if the app is new." },
  secret: { box: "secret", words: "Salesforce refused this secret." },
  /* the same answer when the flow is off in step 5: naming Run As alone would send that person to the wrong line */
  "run-as": { step: 5, words: "In step 5, tick the flow and fill in Run As." },
  "no-api": { words: "This Salesforce gives no access to its API." }
};

/* What it costs that Salesforce hides a field the copy can do without, by the name index.ts gives it. */
const HIDDEN = {
  "Email Opt Out":
    'Salesforce hides Email Opt Out, so nobody will show as "No e-mail". Make it visible to this user, then copy again.'
};

/** The rule of address.ts once more, as a browser cannot read that file: it helps the person who types, and the server
    decides. connect-window.test.ts compares the two. @param {string} typed */
function instanceOf(typed) {
  const address = typed.trim();
  let u;
  try {
    u = new URL(address.includes("://") ? address : `https://${address}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
  const name =
    /^([a-z0-9-]+(?:\.[a-z0-9-]+)?)\.(?:my\.salesforce\.com|my\.salesforce-setup\.com|lightning\.force\.com)$/.exec(
      u.hostname
    )?.[1];
  return name ? `https://${name}.my.salesforce.com` : null;
}

/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: STEPS.title,
    brand: ctx.brand,
    wide: true,
    onClose: () => ctx.done({ result: "closed" })
  });
  const steps = kit.steps(STEPS);
  const boxes = kit.fields(
    [
      { name: "address", label: "Address", type: "url", placeholder: "https://", step: 1 },
      { name: "id", label: "Consumer key", type: "secret", step: 6 },
      { name: "secret", label: "Consumer secret", type: "secret", step: 6 }
    ],
    { last4: ctx.state.last4 }
  );
  const failed = kit.failed({ service: "Salesforce", steps, boxes, marks: MARKS });

  /* any page of their Salesforce will do: leaving the box shows the address that will be used, or that it is another site's */
  const first = boxes.el.querySelector("input");
  first?.addEventListener("blur", () => {
    const address = instanceOf(first.value);
    if (address) first.value = address;
    else if (first.value.trim()) first.setAttribute("aria-invalid", "true");
  });

  const test = kit.testButton(async () => {
    /** @type {{ key?: string }} */
    const body = {};
    if (boxes.typed()) {
      const { address, id, secret } = boxes.values();
      const instance = instanceOf(address);
      if (!instance) return failed.set({ state: "failed", mark: "address" });
      body.key = [instance, id.trim(), secret.trim()].join("|");
    }
    const answer = await ctx.call("test", body);
    if (answer.state === "connected") reached(answer);
    else failed.set(answer);
  });

  frame.body.prepend(steps.el);
  frame.side.append(boxes.el, failed.el, test.el);
  const whole = [...frame.body.children];
  /** @param {Parameters<typeof kit.connected>[0]} answer */
  function reached(answer) {
    const panel = kit.connected(answer, { again: () => frame.body.replaceChildren(...whole), hidden: HIDDEN });
    frame.body.replaceChildren(panel.el);
    panel.focus();
  }
  failed.set(ctx.state);
  if (ctx.state.state === "connected") reached(ctx.state);
  return frame;
}
