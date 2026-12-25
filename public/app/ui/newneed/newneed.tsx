/* New need (view o01-newneed): the client, the job description, the criteria, the calibration, the schedule and the first search, one step
   at a time. Going back keeps every value, a reload gives the step back as it was. */
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import type { App, Needs, ScreenView } from "../../../../src/screen-types.ts";
import { Faces, Icon } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { newOwner } from "../need-owner.ts";
import { NeedState } from "../need-parts.tsx";
import { AppStore } from "../store.ts";
import { arrive, enter } from "./arrive.ts";
import { judging, undecided } from "./calibrate.ts";
import { Calibrate } from "./calibrate.tsx";
import { loadCopy } from "./copy.ts";
import { noSource } from "./counts.ts";
import { create } from "./create.ts";
import { Criteria } from "./criteria.tsx";
import { Done } from "./done.tsx";
import { Text } from "./jd.tsx";
import { ClientLogo } from "./parts.tsx";
import { firstRun, readRun } from "./run.ts";
import { Schedule } from "./schedule.tsx";
import { scheduleSaid } from "./schedule.ts";
import { Client } from "./start.tsx";
import {
  LOADED,
  STEPS,
  S,
  again,
  clearDraft,
  draw,
  go,
  named,
  persist,
  real,
  request,
  restore,
  stepOf
} from "./state.ts";
import "./newneed.css";

export type StepOf = { K: App; X: Needs };
const PAGES: { [step: string]: ComponentType<StepOf> } = {
  start: Client,
  jd: Text,
  criteria: Criteria,
  calibrate: Calibrate,
  schedule: Schedule,
  done: Done
};

/** another step, unless a decision of the calibration would be lost */
function move(K: App, from: string, to: string) {
  if (from === "calibrate" && undecided()) return K.toast("Save or clear your decision before moving on");
  /* who goes on without the draft of before starts a new one in its place */
  S.offer = null;
  go(to);
}
async function finish(K: App) {
  if (!S.src.size) return K.toast("Pick at least one source");
  const n = create();
  if (real()) {
    /* "The need is created" is said once the store has it, and the first run starts then */
    S.saving = true;
    go("done");
    await AppStore.flush();
    S.saving = false;
  } else go("done");
  K.toast(`${n.need} created and saved`);
  draw();
  firstRun(K, n);
}
function next(K: App, step: string) {
  if (step === "criteria" && S.extra.trim()) {
    document.querySelector<HTMLElement>("#view [data-clarify-name]")?.focus();
    return K.toast("Choose how to assess your new line or clear it to continue");
  }
  if (step === "schedule") return finish(K);
  move(K, step, STEPS[stepOf(step) + 1].id);
}

const Offer = () => (
  <p className="nn-line" data-rf-draft="">
    <Icon name="file-clock" />
    <span>
      You started a need: <b>{S.offer?.title}</b>
    </span>
    <Button
      size="sm"
      variant="secondary"
      label="Continue"
      data-rf-continue=""
      onClick={() => {
        restore();
        again();
      }}
    />
    <Button
      size="sm"
      variant="ghost"
      label="Discard"
      data-rf-discard=""
      onClick={() => {
        S.offer = null;
        clearDraft();
        again();
      }}
    />
  </p>
);

function State({ X, step }: { X: Needs; step: string }) {
  if (step !== "done") return <Badge label="Draft" icon={<Icon name="pencil-line" size={12} />} />;
  if (S.first !== "now") return <Badge label="Scheduled" icon={<Icon name="clock" size={12} />} />;
  return X.open ? <NeedState n={X.open} /> : null;
}

function Steps({ K, step }: { K: App; step: string }) {
  const at = stepOf(step);
  return (
    <Stepper
      activeStep={at}
      label="The steps of a new need"
      density="compact"
      onStepClick={i => move(K, step, STEPS[i].id)}
    >
      {STEPS.map((s, i) => {
        const can = i !== at && i <= S.max && step !== "done" && i < STEPS.length - 1;
        return (
          <Step
            key={s.id}
            step={i}
            label={s.label}
            status={i > at && i <= S.max ? "success" : undefined}
            isDisabled={!can && i !== at}
            {...(can ? { "data-s-step": s.id } : {})}
          />
        );
      })}
    </Stepper>
  );
}

function Foot({ K, step }: { K: App; step: string }) {
  const at = stepOf(step),
    client = S.client || S.pool,
    why =
      step !== "jd"
        ? ""
        : !client
          ? "Pick a client, or No client"
          : named()
            ? ""
            : "Give the need a title, or pick a CRM request",
    last = step === "schedule",
    blocked = !client || !!why;
  return (
    <footer className="nn-foot">
      <Button
        variant="secondary"
        label="Back"
        icon={<Icon name="arrow-left" />}
        isDisabled={!at}
        data-s-back=""
        onClick={() => move(K, step, STEPS[at - 1].id)}
      />
      {why ? <small data-s-why="">{why}</small> : null}
      {last ? <small>{scheduleSaid()}</small> : null}
      <Button
        variant={step === "calibrate" && judging() ? "secondary" : "primary"}
        label={
          last
            ? noSource()
              ? "Create the need"
              : "Create the need and run the search"
            : `Next: ${STEPS[at + 1].label.toLowerCase()}`
        }
        icon={last && !noSource() ? <Icon name="play" /> : undefined}
        endContent={last ? undefined : <Icon name="arrow-right" />}
        isDisabled={blocked}
        data-s-next=""
        onClick={() => next(K, step)}
      />
    </footer>
  );
}

const NewNeed: ScreenView = ({ K, state }) => {
  useState(() => arrive(LOADED.here));
  const X = enter(K),
    box = useRef<HTMLDivElement>(null),
    /* a need that was made shows its last step, whatever step the address names */
    step = S.created ? "done" : state !== "done" && PAGES[state] ? state : "start",
    from = request(X);
  S.max = Math.max(S.max, stepOf(step));
  /* the address names the step, so a reload opens the same one with the draft */
  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.get("view") === "o01-newneed" && u.searchParams.get("state") !== step) {
      u.searchParams.set("state", step);
      history.replaceState(history.state, "", u);
    }
    box.current?.parentElement?.scrollTo(0, 0);
    persist();
  }, [step]);
  useEffect(() => {
    /* after this drawing: each asks for another one */
    const t = setTimeout(() => {
      loadCopy();
      if (S.created) readRun(K);
    });
    return () => clearTimeout(t);
  });
  const Page = PAGES[step],
    who = S.pool ? "No client, people for the pool" : [S.client, S.team].filter(Boolean).join(" · "),
    crm = from ? ["from the CRM", from.d && `received ${from.d.replace(/^Received /, "").replace(/, by.*$/, "")}`] : [];
  return (
    <div className="ms-screen nn" data-step={step} ref={box}>
      <Head
        title={
          <span className="nn-title">
            {S.client && !S.pool ? <ClientLogo K={K} X={X} name={S.client} size="sm" /> : null}
            <span data-s-htitle="">{S.title.trim() || "New need"}</span>
          </span>
        }
        said={
          step === "done"
            ? who
            : [who, from ? S.place : "", crm.filter(Boolean).join(", ")].filter(Boolean).join(" · ") ||
              "Pick the client first"
        }
      >
        <State X={X} step={step} />
        <Faces who={newOwner(X)} />
      </Head>
      <div className="ms-page">
        <Steps K={K} step={step} />
        {S.offer && (step === "start" || step === "jd") ? <Offer /> : null}
        <Page K={K} X={X} />
      </div>
      {step === "done" ? null : <Foot K={K} step={step} />}
    </div>
  );
};
export default NewNeed;
