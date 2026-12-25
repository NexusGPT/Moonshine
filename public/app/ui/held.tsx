/* The line about the CRM's copy with the button of a removal on hold, on the CRM's row and on Home, and the question that button
   asks. Nobody goes without it: the question names three of them, and its press removes exactly those it counted. When a copy
   changed the list meanwhile the server removes nobody, and the question shows the new figure. The words of the line are those of
   crm-copy-state.ts. */
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import type { Held } from "../../../src/contracts/setup.ts";
import { O01COPY } from "./copy.ts";
import { COPY_ACTS, type CopySaid, type Hold, holdWords, tell } from "./crm-copy-state.ts";
import { SaidLine } from "./missing.tsx";
import { focusIn } from "./not-connected.ts";
import "./held.css";

const HELD_URL = "/api/v3/crm-sync/held";
type After = {
  /** they are removed, or nobody is on hold any more: the state of the copy is read again */
  done: () => void;
  /** where the focus goes once the line is gone */
  place: string;
};

function why({ people, clients, names }: Held) {
  const more = people + clients - names.length,
    who = more
      ? `${names.join(", ")} and ${more.toLocaleString("en")} more.`
      : `${[names.slice(0, -1).join(", "), names.at(-1)].filter(Boolean).join(" and ")}.`;
  return `${who} ${
    people ? "Anyone in a need or a conversation stays there." : "A client with a need stays there."
  } What was copied about the others is erased after 30 days, unless the CRM lists them again. If this is a mistake in the CRM, fix it there: the next copy clears this.`;
}

/** Asks the server; the answer, or null when it did not answer or refused. 409 answers the figures as they are now. */
async function ask(token?: string): Promise<{ removed: boolean; now: Held | null } | null> {
  try {
    const r = token
      ? await fetch(`${HELD_URL}/remove`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token })
        })
      : await fetch(HELD_URL);
    if (token && r.ok) return { removed: true, now: null };
    return r.ok || r.status === 409 ? { removed: false, now: await r.json() } : null;
  } catch {
    return null;
  }
}

/** "Remove them" and its question. */
export function RemoveHeld({ hold, done, place }: { hold: Hold } & After) {
  const [asked, setAsked] = useState<Held | null>(null),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState<"" | "failed" | "changed">(""),
    over = useRef(false);
  useEffect(
    () => () => {
      if (over.current)
        requestAnimationFrame(() => {
          const to = document.querySelector(place);
          if (to && document.activeElement === document.body) focusIn(to);
        });
    },
    [place]
  );
  function end(words = "") {
    over.current = true;
    setOpen(false);
    if (words) tell("status", words);
    O01COPY.forget();
    done();
  }
  async function press(token?: string) {
    if (busy) return;
    setBusy(true);
    const answer = await ask(token);
    setBusy(false);
    if (answer?.removed) return end(`${holdWords(asked ?? hold)} removed`);
    const now = answer?.now;
    if (now && !now.people && !now.clients) return end();
    if (now) setAsked(now);
    setNote(now ? (token ? "changed" : "") : "failed");
    setOpen(true);
  }
  const of = asked ?? hold,
    what = `Remove ${holdWords(of)}`;
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        label={`${COPY_ACTS.remove}: ${holdWords(hold)}`}
        isLoading={busy && !open}
        data-held=""
        onClick={() => press()}
      >
        {COPY_ACTS.remove}
      </Button>
      <AlertDialog
        isOpen={open}
        title={`${what}?`}
        description={
          note === "failed" || !asked
            ? `${of.clients ? "Nothing" : "Nobody"} was removed. Try again.`
            : `${note === "changed" ? "The CRM’s list changed since you asked. " : ""}${why(asked)}`
        }
        cancelLabel="Keep them"
        actionLabel={what}
        isActionLoading={busy}
        onAction={() => press(asked?.token)}
        onOpenChange={on => on || busy || setOpen(false)}
        data-held-ask=""
      />
    </>
  );
}

/** The one line about the copy, where it is drawn once. */
export const CopyLine = ({ said, ...after }: { said: CopySaid } & After): ReactNode => (
  <div className="o01-held">
    <SaidLine said={said}>{said.hold ? <RemoveHeld hold={said.hold} {...after} /> : null}</SaidLine>
  </div>
);
