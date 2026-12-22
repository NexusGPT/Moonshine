/* Use case: the shortcuts sheet. In: { on } = the screen the person is on, or null. No SQL statement:
   the keys are fixed words of the drawing (design boards, area system, HANDOFF "Every shortcut shown").
   Out: the shortcuts payload. The area of the screen the person is on comes first, marked `here`;
   then Everywhere and Go to; then the other areas in the drawing's order. */

const k = (/** @type {string} */ keys, /** @type {string} */ does) => ({ keys, does });

export const AREAS = [
  {
    area: "Everywhere",
    keys: [
      k("mod K", "Search and commands"),
      k("?", "This sheet"),
      k("C", "New need"),
      k("[", "Fold the side menu"),
      k("Shift A", "Alerts"),
      k("Esc", "Close what is on top")
    ]
  },
  {
    area: "Go to: G, then",
    keys: [
      k("G H", "Home"),
      k("G D", "Dashboard"),
      k("G N", "Needs"),
      k("G P", "People"),
      k("G C", "Campaigns"),
      k("G O", "Outreach"),
      k("G I", "Inbox"),
      k("G L", "Pipeline")
    ]
  },
  {
    area: "People table",
    keys: [
      k("J K", "Next and previous person"),
      k("Enter", "Open the person"),
      k("Y", "Keep"),
      k("N", "Skip"),
      k("Z", "Undo the last act"),
      k("X", "Select"),
      k("/", "Search or filter"),
      k("F", "Add a filter"),
      k("Shift C", "Contact the selection")
    ]
  },
  {
    area: "Search and commands",
    keys: [
      k("Up Down", "Move"),
      k("Enter", "Open"),
      k("mod Enter", "Open beside"),
      k("Tab", "Switch scope"),
      k("@", "People"),
      k("#", "Needs"),
      k(">", "Commands"),
      k("B", "Search CRM, on no match"),
      k("Esc", "Close")
    ]
  },
  {
    area: "Record and side peek",
    keys: [
      k("Space", "Open the side peek"),
      k("1 to 5", "Switch the tab"),
      k("E", "Write a note"),
      k("M", "Draft a message")
    ]
  },
  {
    area: "Inbox and alerts",
    keys: [
      k("J K", "Next and previous"),
      k("R", "Reply"),
      k("E", "Mark as read"),
      k("Shift E", "Mark all as read"),
      k("H", "Snooze until tomorrow")
    ]
  },
  {
    area: "Boxes and toasts",
    keys: [
      k("mod Enter", "Confirm and send"),
      k("Esc", "Cancel"),
      k("Z", "Undo after a toast"),
      k("mod R", "Retry what failed")
    ]
  },
  {
    area: "When something fails",
    keys: [
      k("mod R", "Try now, offline"),
      k("Enter", "Sign in, session ended"),
      k("R", "Reload, crash"),
      k("C", "Copy the details, crash"),
      k("mod Shift R", "Reload now, new version"),
      k("S", "Sign in again, banner")
    ]
  }
];

/** Which area holds the keys of a screen. A screen with no own keys has no `here` area. */
/** @type {[RegExp, string][]} */
const AREA_OF = [
  [/^(people|people-board|people-split|people-views|pool|review-queue|compare)$/, "People table"],
  [/^palette$/, "Search and commands"],
  [/^(candidate|candidate-experience|candidate-activity|candidate-notes|candidate-crm|peek)$/, "Record and side peek"],
  [/^(inbox|inbox-mail|candidate-conversation|alerts)$/, "Inbox and alerts"],
  [/^(feedback|outreach-send)$/, "Boxes and toasts"],
  [/^failures$/, "When something fails"]
];

export const FOOTER = [
  "? opens this sheet anywhere",
  "Hold mod on any screen to see its keys on the buttons",
  "Esc close"
];

/** @param {{ on?: string | null }} args */
export function readShortcuts({ on }) {
  const hereArea = on ? ((AREA_OF.find(([re]) => re.test(on)) ?? [])[1] ?? null) : null;
  const here = AREAS.filter(a => a.area === hereArea).map(a => ({ ...a, here: true }));
  const rest = AREAS.filter(a => a.area !== hereArea).map(a => ({ ...a, here: false }));
  return {
    on: on ?? null,
    title: hereArea
      ? `The keys of ${hereArea} first, then the ones that work everywhere`
      : "The keys that work everywhere, then each area",
    areas: [...here, ...rest],
    footer: FOOTER
  };
}
