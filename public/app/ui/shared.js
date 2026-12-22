/* The values several files of the app write: the screens' registry (SCREENS), the hand-offs one screen leaves for
   another to read once (O01NNPICK, O01CRGO, O01INBOXNEED), the kit's data (DATA, replaced by store.js once the
   server answers), the need view (O01, wrapped by screen-need.js) and the sample copy of the CRM (O01COPYSAMPLE,
   loaded in sample mode only). Everything else belongs to the one file that writes it, and is imported from there. */
/** @type {import("../../../src/screen-types.ts").Shared} */
export const shared = {};
