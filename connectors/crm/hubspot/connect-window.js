/* The Connect window of HubSpot, drawn through the kit only (docs/connectors/connect-window.md): how to make a service key,
   beside the one box it goes in. The names of the menus and buttons are those HubSpot shows, seen on a test account on 24
   December 2026. The first four permissions are those the connector's test reads with, in its order. The last one saves a
   person: it is asked for now so that nobody has to change their key later, and the test cannot tell whether it was given,
   since that would write. */
/** @type {import("../../../server/connectors/contracts/_shapes.ts").WindowSteps} */
const STEPS = {
  title: "Connect your CRM",
  who: "For a HubSpot super admin",
  whoElse: "or someone with the Developer tools access permission.",
  list: [
    {
      acts: [
        { open: "Open HubSpot", url: "https://app.hubspot.com/l/service-keys" },
        { go: ["Development", "Keys", "Service Keys"] }
      ]
    },
    { acts: [{ press: "Create service key" }, { say: "any name" }] },
    {
      acts: [
        { press: "Add new scope" },
        { copy: "crm.objects.contacts.read", permission: true },
        { copy: "crm.objects.companies.read", permission: true },
        { copy: "crm.objects.deals.read", permission: true },
        { copy: "crm.objects.owners.read", permission: true },
        { press: "Update" }
      ]
    },
    { acts: [{ press: "Create" }, { say: "then again to confirm" }] },
    { acts: [{ press: "Copy" }, { say: "beside the hidden key" }] }
  ]
};

/* All contacts, or one of HubSpot's contact lists. The permission of the lists is named only when they are asked for without it. */
const CHOICE = {
  title: "Contacts to copy",
  all: "All contacts",
  one: "One list",
  hint: "Pick a list if your contacts include client contacts.",
  pick: "Pick a list",
  reading: "Reading your lists",
  none: "HubSpot has no contact list.",
  narrower: "People outside this list leave Moonshine, except those in a need or a conversation.",
  noAnswer: "HubSpot did not answer.",
  permissionHint: "Add it to the key in HubSpot, then try again."
};

/** @type {import("../../../server/connectors/contracts/_shapes.ts").Mount} */
export default function mount(kit, ctx) {
  const frame = kit.frame({
    title: STEPS.title,
    brand: ctx.brand,
    wide: true,
    onClose: () => ctx.done({ result: "closed" })
  });
  const steps = kit.steps(STEPS);
  const key = kit.keyBox({ label: "Service key", last4: ctx.state.last4, step: STEPS.list.length });
  const failed = kit.failed({
    service: "HubSpot",
    steps,
    boxes: key,
    stillMissing: "HubSpot can take a few minutes to apply a permission."
  });
  const test = kit.testButton(async () => {
    const typed = key.value();
    const answer = await ctx.call("test", typed ? { key: typed } : {});
    if (answer.state === "connected") reached(answer);
    else failed.set(answer);
  });
  frame.body.prepend(steps.el);
  frame.side.append(key.el, failed.el, test.el);
  const whole = [...frame.body.children];
  /** @param {Parameters<typeof kit.connected>[0]} answer */
  function reached(answer) {
    const panel = kit.connected(answer, {
      again: () => frame.body.replaceChildren(...whole),
      choice: { ...CHOICE, read: () => ctx.call("groups", {}), save: id => ctx.call("group", { id }) }
    });
    frame.body.replaceChildren(panel.el);
    panel.focus();
  }
  failed.set(ctx.state);
  if (ctx.state.state === "connected") reached(ctx.state);
  return frame;
}
