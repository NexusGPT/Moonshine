/* Between the criteria and the people: the way a search of the CRM goes by, what the last run did, and the lines that ask for something. */
import type { ReactNode } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Popover } from "@astryxdesign/core/Popover";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { MY, R, data, nf } from "./base.ts";
import { againCrm, later, laterKey, moreCrm, newRun, readRecords, setCv, setMode, stop } from "./moves.ts";
import { model } from "./model.ts";
import { counters, notUsed, reading, runNotes, unsaid } from "./notes.ts";
import { ASKED, MOST, best, byFree, linesOf, on } from "./own.ts";
import { isRunning } from "./people-table.ts";
import { inList } from "./rows.ts";
import { openPanel } from "./score.ts";
import { NOCREDIT_RN, above, isCredit, missOf, missText, rnOf } from "./why.ts";

const Ask = (p: { label: string; hook: object; run: () => void; icon?: string }) => (
  <Button
    size="sm"
    variant="secondary"
    label={p.label}
    icon={p.icon ? <Icon name={p.icon} /> : undefined}
    onClick={p.run}
    {...p.hook}
  />
);
const Line = ({ children, hook }: { children: ReactNode; hook: object }) => (
  <p className="srs-note" {...hook}>
    {children}
  </p>
);

/** a search of the firm's own people inside a need: by the best matches, or by words */
export function Mode({ K, S }: { K: App; S: SearchRec }) {
  if (!on(K, S)) return null;
  const free = byFree(S),
    now = best(K, S) ? "best" : "words";
  return (
    <>
      <span data-tip={free ? "Best matches does not use availability yet" : undefined}>
        <SegmentedControl
          size="sm"
          label="How the people are found"
          value={now}
          onChange={v => setMode(K, S, v === "words" ? "words" : "best")}
        >
          <SegmentedControlItem value="best" label="Best matches" isDisabled={free} data-so-mode="best" />
          <SegmentedControlItem value="words" label="Words" data-so-mode="words" />
        </SegmentedControl>
      </span>
      {now === "best" ? (
        <CheckboxInput size="sm" label="Only with a CV" value={!!S.ocv} onChange={v => setCv(K, S, v)} data-so-cv="" />
      ) : null}
    </>
  );
}
function RankedFrom({ K, S }: { K: App; S: SearchRec }) {
  const { people, withCv } = S.oidx ?? {};
  return best(K, S) && S.omatch && Number.isFinite(people) ? (
    <small data-so-from="">
      Ranked from {nf(people)} people in your database
      {S.ocv && Number.isFinite(withCv) ? ` · ${nf(withCv)} with a CV` : ""}
    </small>
  ) : null;
}

/** the counters of the last run; Details says each of them in words */
function Counts({ S }: { S: SearchRec }) {
  const list = counters(S),
    notes = runNotes(S);
  if (!list.length && !notes.some(n => n.k === "cut")) return null;
  return (
    <span className="srs-counts" data-run-counts="">
      {list.map(c => (
        <span key={c.k} data-run-count={c.k} data-tip={c.tip}>
          <Icon name={c.icon} size={12} />
          {c.text}
        </span>
      ))}
      {notes.length ? (
        <Popover
          label="What this run did"
          width={420}
          alignment="start"
          content={
            <ul className="srs-notes">
              {notes.map((n, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: two lines of a run can say the same kind of thing
                <li key={i} data-run-note={n.k}>
                  <Icon name={n.icon} />
                  <span>{n.text}</span>
                </li>
              ))}
            </ul>
          }
        >
          {p => <Button {...p} size="sm" variant="ghost" label="Details" data-run-details="" />}
        </Popover>
      ) : null}
    </span>
  );
}

/** the full records are read one after the other once a run has ended */
function Records({ K, S }: { K: App; S: SearchRec }) {
  const r = reading(S);
  if (!r) return null;
  if (r.going)
    return (
      <span className="srs-read" data-rd-line="">
        <small>
          Reading profiles{" "}
          <b className="num" data-rd-n="">
            {nf(r.done)}
          </b>{" "}
          of{" "}
          <b className="num" data-rd-m="">
            {nf(r.all)}
          </b>
        </small>
        <ProgressBar label="Reading profiles" isLabelHidden value={r.all ? Math.round((r.done / r.all) * 100) : 0} />
        {r.stopped ? null : <Ask label="Stop" hook={{ "data-rd-stop": "" }} run={() => readRecords(K, S, "stop")} />}
      </span>
    );
  if (r.out)
    return (
      <small className="w" data-rd-out="" data-tip={NOCREDIT_RN}>
        No credits left
      </small>
    );
  if (r.left)
    return (
      <span className="srs-read">
        <small>{nf(r.left)} not read</small>
        <Ask label="Read them" hook={{ "data-rd-rest": "" }} run={() => readRecords(K, S, "rest")} />
      </span>
    );
  return r.failed ? (
    <span className="srs-read">
      <small>{nf(r.failed)} could not be read</small>
      <Ask label="Try again" hook={{ "data-rd-again": "" }} run={() => readRecords(K, S, "failed")} />
    </span>
  ) : null;
}

/** a run the server still reads: how far it is */
function Going({ K, S }: { K: App; S: SearchRec }) {
  const p = S.runP;
  if (!p || p.done || p.status !== "running") return null;
  const n = Number(p.taken) || 0;
  return (
    <span className="srs-read" data-run-line="">
      <small>
        Reading people:{" "}
        <b className="num" data-rn-n="">
          {nf(n)}
        </b>
        {p.total != null ? ` of ${nf(p.total)}` : rnOf(S) ? " so far" : ""}
      </small>
      <ProgressBar
        label="Reading people"
        isLabelHidden
        isIndeterminate={p.total == null}
        value={p.total ? Math.min(100, Math.round((n / Number(p.total)) * 100)) : 0}
      />
      {isRunning() || S.o01skGo ? null : <Ask label="Stop" hook={{ "data-run-stop": "" }} run={() => stop(K, 1)} />}
    </span>
  );
}

/** what the CRM or the firm's own database answers, and the way on */
function Database({ K, S }: { K: App; S: SearchRec }) {
  const n = linesOf(S).length,
    total = Number(S.btotal) || 0,
    retry = (hook: string) => <Ask label="Try again" hook={{ [hook]: "" }} run={() => againCrm(K, S)} />,
    fail = (title: string, hook: string) => (
      <Banner status="error" title={title} endContent={retry(hook)} data-crm-fail="" />
    );
  if (!best(K, S)) {
    if (R.bErr) return fail(`The CRM did not answer: ${R.bErr}`, "data-sr-bretry");
    if (R.bAsk) return <Line hook={{ "data-crm-asking": "", role: "status" }}>Asking the CRM</Line>;
    if (S.blines && !n)
      return (
        <Line hook={{ "data-crm-none": "" }}>
          No one in the CRM for "{S.bq || ""}". Change the words on the criteria, then search again.
        </Line>
      );
    return total > n ? (
      <Line hook={{ "data-crm-more": "" }}>
        {n} of {nf(total)} listed
        <Ask label="Show more" hook={{ "data-sr-bmore": "" }} run={() => moreCrm(K, S)} />
      </Line>
    ) : null;
  }
  const at = ASKED.get(S.at);
  if (at?.k === "ask") return <Line hook={{ "data-so-asking": "", role: "status" }}>Asking your database</Line>;
  if (at?.k === "building")
    return <Line hook={{ "data-so-building": "", role: "status" }}>Preparing your database for the first search</Line>;
  if (at?.k === "off") return fail(`The CRM did not answer: ${at.msg}`, "data-so-retry");
  return (
    <>
      {at?.k === "fail" ? fail("Your database did not answer", "data-so-retry") : null}
      {!S.omatch ? null : !n ? (
        <Line hook={{ "data-so-none": "" }}>
          No match in your database for this need
          <Ask label="Search with words" hook={{ "data-so-words": "" }} run={() => setMode(K, S, "words")} />
        </Line>
      ) : (
        <Line hook={{ "data-so-foot": "" }}>
          {nf(n)} of {nf(total)} best matches
          {n >= MOST && total > n ? (
            ` · the first ${nf(MOST)} are the most that can be shown`
          ) : total > n ? (
            <Ask label="Show more" hook={{ "data-so-more": "" }} run={() => moreCrm(K, S)} />
          ) : null}
        </Line>
      )}
    </>
  );
}

/** a run that brought nobody, or whose answer never came, says why */
export function Miss({ K, S, over }: { K: App; S: SearchRec; over: boolean }) {
  const m = missOf(S);
  if (!m || above(S) !== over) return null;
  return (
    <p className="srs-note" data-pdl-miss={isCredit(m) ? "credits" : m.t}>
      <Icon name={over ? "info" : "circle-alert"} />
      <span>{missText(m)}</span>
      {m.t === "still" ? <Ask label="Start a new search" hook={{ "data-run-new": "" }} run={() => newRun(K)} /> : null}
    </p>
  );
}

/** people left out only for what their profile does not mention: one press brings them */
export function Unsaid({ K, S }: { K: App; S: SearchRec }) {
  const text = isRunning() || S.o01skGo ? "" : unsaid(S);
  return text ? (
    <Line hook={{ "data-run-unsaid": "" }}>
      {text} They may still fit. Adding them is a new paid run.
      <Ask label="Add these people" hook={{ "data-run-unsaid-add": "" }} run={() => newRun(K, true)} />
    </Line>
  ) : null;
}

export function Strip({ K, S }: { K: App; S: SearchRec }) {
  const X = data(K),
    running = isRunning(),
    n = inList(K, S),
    scoreless = !X.critOK() && S.people.length > 0 && !running && !R.critPan && !MY().later?.[laterKey(S)];
  return (
    <div className="srs-strip" data-run-strip="">
      <div className="srs-counts">
        <Mode K={K} S={S} />
        <RankedFrom K={K} S={S} />
        {running ? null : <Counts S={S} />}
        <Records K={K} S={S} />
        <Going K={K} S={S} />
      </div>
      {model(K).real && S.src === "CRM" ? <Database K={K} S={S} /> : null}
      {scoreless ? (
        <Banner
          status="info"
          title={`${n === 1 ? "This person is" : `These ${n} people are`} not scored yet`}
          description="A score ranks the list on the assessment criteria of this need. You can start from the words of your search."
          data-score-bar=""
          endContent={
            <span className="srs-acts">
              <Button size="sm" variant="ghost" label="Later" data-sr-later="" onClick={() => later(K, S)} />
              <Ask label="Set the criteria" hook={{ "data-sr-setcrit": "" }} run={() => openPanel(K, S)} />
            </span>
          }
        />
      ) : null}
      {notUsed(S).map(x => (
        <small key={x.k} {...{ [x.k === "not" ? "data-not-searched" : "data-asked-loosely"]: "" }}>
          {x.text}
        </small>
      ))}
      <Miss K={K} S={S} over />
      <Unsaid K={K} S={S} />
    </div>
  );
}
