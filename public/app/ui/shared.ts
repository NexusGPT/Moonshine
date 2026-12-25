/* The values several files of the app write: the screens' registry (SCREENS), the hand-offs one screen leaves for
   another to read once (O01NNPICK, O01CRGO, O01INBOXNEED), the kit's data (DATA, replaced by store.ts once the
   server answers), the need view (O01, wrapped by screen-need.ts) and the sample copy of the CRM (O01COPYSAMPLE,
   loaded in sample mode only). Everything else belongs to the one file that writes it, and is imported from there. */
export const shared: import("../../../src/screen-types.ts").Shared = {};

/** A search still being written: kept with the searches, never run. */
export const DRAFT = { draft: true, sched: "", found: 0, fresh: 0, state: "" };

/** The start of the id of a person typed in by hand on People. */
export const TYPED = "app-";

/** What a person typed in by hand does not have yet. */
export const noDetails = (): Pick<
  import("../../../src/screen-types.ts").Person,
  | "summary"
  | "reason"
  | "score"
  | "years_total"
  | "education"
  | "languages"
  | "certifications"
  | "skills"
  | "evaluation"
  | "to_check"
> => ({
  summary: "",
  reason: "",
  score: null,
  years_total: null,
  education: [],
  languages: [],
  certifications: [],
  skills: [],
  evaluation: [],
  to_check: []
});
