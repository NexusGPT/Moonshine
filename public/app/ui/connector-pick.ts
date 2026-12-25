/* The services an administrator can put behind each part of the app on Connections (screen-connections.ts), from
   GET /api/v3/connections/choices, read once, before the rows are first drawn; and the way back from one that is not wanted:
   which service "Stop using it" returns to, the words that say what follows, and PUT /api/v3/connections/choice.
   A new service is not switched to here: its window tests it first and the server switches (connector-window.ts).
   Sign-in and scheduled jobs answer no choices: they are set in the settings file. */

import type { WindowLogo } from "../../../server/connectors/contracts/_shapes.ts";

export type Option = {
  name: string;
  label: string;
  loads: boolean;
  idle: boolean;
  /** its data is the sample agency's, which this installation chose */
  sample?: boolean;
  needsKey?: boolean;
  keyed?: boolean;
  /** shows how a connector is written, for no firm to use */
  example?: boolean;
  /** the service to start with, and why */
  preferred?: string[];
  logo?: WindowLogo;
};
export type Choices = { current: string; file: string; options: Option[] };

const API = "/api/v3/connections";

/** The service "Stop using it" goes back to: the settings file's own, or the sample or "off" one when the file's own is the
    one in use or does not load. Null when there is none, or when nothing real is in use. */
export function leaveTo({ current, file, options }: Choices): string | null {
  if (options.find(o => o.name === current)?.idle) return null;
  const others = options.filter(o => o.loads && o.name !== current);
  return (others.find(o => o.name === file) ?? others.find(o => o.idle))?.name ?? null;
}

/* with your own data the service underneath brings nothing in; on the sample agency it brings invented data back */
const STOPS: { [kind: string]: string } = {
  "people-search": "Searches stop until a service is connected again.",
  "crm": "Nothing more is copied until a CRM is connected again.",
  "messaging": "Running sequences are paused. No message goes out until a service is connected again.",
  "email": "The app sends no email until a service is connected again.",
  "ai-steps": "Nothing is drafted or scored until an AI is connected again.",
  "typing-suggestions": "Nothing is suggested while you type."
};
const COMES_BACK: { [kind: string]: string } = {
  "people-search": "You'll see invented people again.",
  "crm": "You'll see invented clients and contacts again.",
  "ai-steps": "Job descriptions and CVs get sample answers again."
};
/** Said when a service that runs sequences by itself did not take the pause: it is asked again at each run of the sequences job. */
export const stillSending = (n: number) =>
  `${n === 1 ? "1 sequence" : `${n} sequences`} could not be paused at the service and may still be sending. It is tried again every few minutes.`;

/** What follows once the service they stop using is replaced by this one. */
export const leaveWords = (kind: string, to: Option) =>
  (to.sample && COMES_BACK[kind]) || (to.idle && STOPS[kind]) || `${to.label} is used again.`;

export function connectorChoices({
  reload,
  say
}: {
  reload: () => void;
  say: (message: unknown, fallback: string) => string;
}) {
  let kinds: Record<string, Choices> | null = null;
  const of = (kind: string) => kinds?.[kind] ?? null;
  const back = (kind: string) => {
    const c = of(kind);
    const name = c && leaveTo(c);
    return c?.options.find(o => o.name === name) ?? null;
  };
  return {
    of,
    /**
     * The answer of the page's own read, once an administrator's choices are read too: a list that came after the rows were
     * drawn would draw them again under a click.
     */
    async with<T extends { me?: { admin?: boolean } | null }>(answer: Promise<T>) {
      const j = await answer;
      if (j.me?.admin && !kinds)
        try {
          const r = await fetch(`${API}/choices`);
          if (r.ok) kinds = (await r.json()).kinds;
        } catch (e) {
          console.info(`[app connections] choices: ${e}`);
        }
      return j;
    },
    /** The words of "Stop using it" for a kind; null when there is nothing to go back to. */
    leave(kind: string) {
      const to = back(kind);
      return to ? leaveWords(kind, to) : null;
    },
    /** Stops using the service of a kind, then the page is read again. Answers the problem in words when it did not. */
    async stop(kind: string): Promise<string | undefined> {
      const to = back(kind);
      const fallback = "This service could not be switched off. Nothing has changed.";
      if (!to) return fallback;
      try {
        const r = await fetch(`${API}/choice`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind, name: to.name })
        });
        const j = await r.json();
        if (!r.ok) return say(j?.error?.message, fallback);
        if (j.sending) return stillSending(j.sending);
      } catch (e) {
        console.info(`[app connections] choice: ${e}`);
        return fallback;
      }
      reload();
    }
  };
}
