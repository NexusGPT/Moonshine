/* The head of one search: its name, what it is and when it runs, and what can be done with it. Inside a need it is a heading of that page. */
import { useState, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { timeWords } from "../need-dates.ts";
import { R, again, nameOf } from "./base.ts";
import { rename } from "./moves.ts";
import { nextOf } from "./schedule.ts";
import { simOf } from "./similar-run.ts";

const srcOf = (S: SearchRec) => String(S.src).replace(/\bCrm\b/g, "CRM");
/** from whom, how deep and how many: what a similar search was asked, and where its run stands */
function similar(K: App, S: SearchRec) {
  const sim = simOf(K, S);
  if (!sim) return [];
  const names = sim.seeds
      .map(z =>
        z.t === "p" ? K.P.find(p => p?.id === z.id)?.name || z.name : z.t === "li" ? "a profile address" : z.name
      )
      .filter(Boolean)
      .join(", "),
    ran = S.run?.kind === "similar",
    at = S.o01skGo ? "running" : !ran ? "not run yet" : S.run?.status === "failed" ? "stopped" : "done",
    most = Number(sim.max) || Number(S.max) || 100;
  return [
    <span key="sim" data-sr-sim="">
      Similar search from {names || "no profile"}, depth {Number(sim.depth) || 4}, at most{" "}
      {most.toLocaleString("en-GB")} people
    </span>,
    <span key="step" data-sr-simstep="">
      First search {at}
    </span>
  ];
}
function facts(K: App, S: SearchRec, planned: boolean): ReactNode[] {
  const last = !S.last || /^not run/i.test(S.last) ? "" : timeWords(S.last);
  return [
    ...(S.sentence && !S.named
      ? [
          <span key="from" data-sr-from="">
            From a sentence
          </span>
        ]
      : []),
    ...similar(K, S),
    <span key="src">{srcOf(S)}</span>,
    <span key="sched">{S.sched}</span>,
    ...(planned
      ? [
          <span key="last" data-lastrun="">
            {last ? `Last run ${last.replace(/^(Today|Yesterday|Earlier)\b/, w => w.toLowerCase())}` : "Not run yet"}
          </span>,
          ...(S.f.rep !== "once" && !S.paused && !S.draft
            ? [<span key="next">Next run {nextOf(S.f, S.created || 0)}</span>]
            : [])
        ]
      : [])
  ];
}

/** the name while it is changed: Enter or a click elsewhere keeps it, Escape leaves the old one */
function Name({ K, S }: { K: App; S: SearchRec }) {
  const shown = nameOf(S),
    [v, set] = useState(shown === S.name ? S.name : "");
  return (
    <TextInput
      label="Name of the search"
      isLabelHidden
      hasAutoFocus
      value={v}
      onChange={x => set(x.slice(0, 80))}
      placeholder={shown}
      data-sr-name=""
      onBlur={() => rename(K, S, v)}
      onKeyDown={e => {
        if (e.key === "Enter") rename(K, S, v);
        if (e.key !== "Escape") return;
        e.stopPropagation();
        rename(K, S, null);
      }}
    />
  );
}

export const startRename = (K: App) => {
  R.ren = true;
  again(K);
};
export function Top(props: { K: App; S: SearchRec; hosted: boolean; planned: boolean; children: ReactNode }) {
  const { K, S, hosted } = props,
    title = R.ren ? <Name K={K} S={S} /> : nameOf(S),
    said = facts(K, S, props.planned);
  if (hosted)
    return (
      <header className="srs-top">
        {R.ren ? title : <Heading level={2}>{title}</Heading>}
        <p className="srs-facts">{said}</p>
        <div className="ms-bar">{props.children}</div>
      </header>
    );
  return (
    <Head title={title} said={<span className="srs-facts">{said}</span>}>
      {K.arg?.("from") === "need" ? (
        <Button
          size="sm"
          variant="secondary"
          label="Back to the need"
          icon={<Icon name="chevron-left" />}
          data-tip="Back to the need's Searches tab"
          data-nsx-back=""
        />
      ) : null}
      {props.children}
    </Head>
  );
}
