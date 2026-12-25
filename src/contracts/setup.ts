/* What is set up on an installation, as the server says it and the screens draw it. Types only: a screen takes them with
   `import type`, so nothing of this file reaches the browser. */

/** How the copy of the CRM in use stands (server/app/crm-copy/copy-state.ts). */
export type CopyState = {
  /** none: never copied; whole: every page of every list was read; partial: it ended and a page could not be read;
      stopped: it ended before its lists did, or a restart left it behind; waiting: it stopped at its place and goes on by
      itself; refused: the CRM refused the key, or did not give a permission (missing); group-gone: the group of people to
      copy is no longer in the CRM */
  state: "none" | "copying" | "whole" | "partial" | "stopped" | "waiting" | "refused" | "group-gone";
  /** with refused: the permissions the key does not have, in the CRM's own names. The key itself works */
  missing?: string[];
  /** with group-gone: the name of that group. For an administrator only */
  group?: string;
  /** with waiting: the CRM did not answer, or asked to wait */
  why?: "unavailable" | "rate-limited";
  /** the people read by the run now, else by the last one */
  people: number;
  /** when it ended, null while it has not */
  at: string | null;
  /** with whole: how many of this CRM are in the lists now. Not a file's people, nor the sample's, nor another CRM's */
  lines?: { people: number; clients: number; requests: number };
  /** when the last whole copy of this CRM ended; absent when there never was one */
  whole?: string;
  /** it is copied again each day by itself. Absent where the scheduled jobs do not run, for the sample, and while the CRM has no key */
  daily?: true;
  /** a whole day passed since then, and none runs */
  late?: true;
  /** how many the CRM no longer lists and nobody removed: a list was suddenly much shorter. An administrator decides */
  hold?: { people: number; clients: number };
  /** how many were kept of each list that the CRM answered empty. There is no hold then */
  empty?: { people: number; clients: number; requests: number };
};
/** A copy that ended, for the History (GET /api/v3/crm-sync, history): how, and what it did with each list. Figures only. */
export type CopyEnded = Pick<CopyState, "state" | "missing"> & {
  at: string;
  objects: {
    /** cut: a page was not read, so the list has more; failed: the records that could not be read */
    [list in "people" | "clients" | "requests"]?: { read: number; gone: number; failed: number; cut?: true };
  };
};
/** The question before those on hold are removed: GET /api/v3/crm-sync/held. The names are three at most; the token stands for
    exactly these lines. */
export type Held = { people: number; clients: number; names: string[]; token: string };

/** Whether a part of the app may be used now (server/app/usecases/connections/service-states.ts), as the start answer says it
    in app.connectors[kind].state. ready: its service may be asked; waiting: a service was picked and its key is missing or
    cannot be used; none: nothing is connected, a sample service without the sample agency included. */
export type ServiceState = "ready" | "waiting" | "none";

type WindowLogo = import("../../server/connectors/contracts/_shapes.ts").WindowLogo;
/** One of the four services of "Get set up". */
export type SetupPart = {
  /** the word of its card on Connections */
  state: string;
  /** the account its key opens, when its test named one */
  account: string | null;
  testAccount: boolean;
  /** of the service in use */
  logo: WindowLogo | null;
  /** of the services that can be picked and have one */
  logos: WindowLogo[];
};
/** A part an agency can do without. */
export type Skippable = "crm" | "ai-steps";
/** The answer of GET /api/v3/setup. */
export type SetupAnswer =
  | { admin: false; copy: CopyState | null }
  | {
      admin: true;
      steps: { crm: boolean; search: boolean; messaging: boolean; ai: boolean; need: boolean };
      skipped: Skippable[];
      parts: { [kind in "crm" | "people-search" | "messaging" | "ai-steps"]: SetupPart };
      /** null when no CRM is connected */
      copy: CopyState | null;
      /** how many people came from an imported file and are here now */
      fromFile: number;
      /** the sample agency's records are still there */
      sample: boolean;
    };
