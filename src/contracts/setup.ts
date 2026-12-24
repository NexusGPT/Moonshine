/* What is set up on an installation, as the server says it and the screens draw it. Types only: a screen takes them with
   `import type`, so nothing of this file reaches the browser. */

/** How the copy of the CRM in use stands (server/app/crm-copy/copy-state.ts). */
export type CopyState = {
  /** none: never copied; whole: every page of every list was read; partial: it ended and a page could not be read;
      stopped: it ended before its lists did, or a restart left it behind; refused: the CRM refused the key */
  state: "none" | "copying" | "whole" | "partial" | "stopped" | "refused";
  /** the people read by the run now, else by the last one */
  people: number;
  /** when it ended, null while it has not */
  at: string | null;
};
