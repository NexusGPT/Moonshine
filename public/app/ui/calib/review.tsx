/* One person at a time: the profile, and beside it the decision. */
import { useEffect, useRef } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { List, ListItem } from "@astryxdesign/core/List";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextArea } from "@astryxdesign/core/TextArea";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import type { App } from "../../../../src/screen-types.ts";
import { Title } from "../../_kit/react/page.tsx";
import type { Calibration } from "./calib.ts";
import { Candidate } from "./profile.tsx";
import { VERDICTS, verdictSaid } from "./review.ts";

function Decision({ of: { one } }: { of: Calibration }) {
  const { now, view } = one;
  return (
    <section className="cal-ask">
      <Heading level={2}>Would you shortlist this person?</Heading>
      <small>For calibration only. This won’t change their stage or contact them.</small>
      <SegmentedControl label="Your decision" value={now.verdict} onChange={one.verdict}>
        {VERDICTS.map(([id, label]) => (
          <SegmentedControlItem key={id} value={id} label={label} data-review={id} />
        ))}
      </SegmentedControl>
      <Heading level={3}>What mattered?</Heading>
      <div className="cal-why">
        {one.options.map((name, i) => (
          <ToggleButton
            key={name}
            size="sm"
            label={name}
            isPressed={now.reasons.has(name)}
            onPressedChange={() => one.reason(name)}
            data-review="reason"
            data-reason={i}
          />
        ))}
      </div>
      <TextArea
        label="Other reason"
        isLabelHidden
        placeholder="Other reason (optional)"
        rows={3}
        maxLength={500}
        value={now.note}
        onChange={one.note}
      />
      {view.warn ? (
        <Banner
          status="warning"
          title="Save or clear your decision before moving on."
          role="alert"
          data-review-warning=""
        />
      ) : null}
      <div className="cal-why">
        <Button
          variant="primary"
          label={one.left() > 1 ? "Save and next" : "Save and review"}
          isDisabled={!now.verdict}
          data-review="save"
          onClick={one.save}
        />
        <Button variant="ghost" label="Clear" isDisabled={!one.pending()} data-review="clear" onClick={one.clear} />
        {one.seen().length ? (
          <Button variant="ghost" label="Review decisions" data-review="summary" onClick={() => one.show(true)} />
        ) : null}
      </div>
    </section>
  );
}

/** every decision so far, and the one change of the weights they suggest */
function Decisions({ of: { one, cfg } }: { of: Calibration }) {
  const seen = one.seen(),
    s = one.suggestion(),
    w = one.weights();
  return (
    <div className="cal-sum">
      <section>
        <Title
          said={VERDICTS.map(([id, label]) => `${label} ${seen.filter(r => r.verdict === id).length}`).join(" · ")}
          end={
            one.left() ? (
              <Button
                size="sm"
                variant="secondary"
                label="Continue reviewing"
                data-review="resume"
                onClick={() => one.show(false)}
              />
            ) : null
          }
        >
          Review decisions
        </Title>
        <List hasDividers>
          {seen.map(r => (
            <ListItem
              key={r.id}
              data-crv-record=""
              label={r.label}
              description={[...r.reasons, r.note].filter(Boolean).join(" · ") || undefined}
              endContent={<b>{verdictSaid(r.verdict)}</b>}
            />
          ))}
        </List>
      </section>
      <section>
        <Title>{s ? "Suggested weights" : "Weights"}</Title>
        {s ? (
          <>
            <p>
              You cited {s.name} in {s.count} decisions. Give it five more percentage points?
            </p>
            <ul className="cal-w">
              {cfg.criteria.map(c => (
                <li key={c.id}>
                  <span>{c.name}</span>
                  <span className="num">
                    {w[c.id]}% → <b>{s.weights[c.id]}%</b>
                  </span>
                </li>
              ))}
            </ul>
            <Button variant="primary" label="Use these weights" data-review="apply" onClick={one.apply} />
          </>
        ) : (
          <p>
            {one.used() && !one.fresh().length
              ? "Weights applied."
              : "Weights unchanged. Repeated reasons can suggest a change to a scored criterion."}
          </p>
        )}
      </section>
    </div>
  );
}

export function One({ K, of }: { K: App; of: Calibration }) {
  const { one, cfg } = of,
    p = one.view.summary ? undefined : one.person(),
    root = useRef<HTMLDivElement>(null),
    last = useRef(p?.id);
  /* the next person: the page is back at their name, and so is the keyboard */
  useEffect(() => {
    if (last.current === p?.id) return;
    last.current = p?.id;
    const name = root.current?.querySelector("h2");
    if (!name) return;
    name.tabIndex = -1;
    name.focus({ preventScroll: true });
    root.current?.scrollIntoView({ block: "start" });
  }, [p?.id]);
  return (
    <div className="cal" data-cd="" ref={root}>
      <div className="cal-bar">
        <b className="num" aria-live="polite" data-review-count="">
          {one.seen().length} of {one.total} reviewed
        </b>
        <span className="ms-end">
          {p ? (
            <Button
              size="sm"
              variant="ghost"
              label={one.view.blind ? "Show names" : "Hide names"}
              data-review="names"
              onClick={one.names}
            />
          ) : null}
          {one.canCompare() ? (
            <Button size="sm" variant="ghost" label="Compare two" data-review="compare" onClick={of.compare} />
          ) : null}
          {one.fresh().length ? (
            <Button size="sm" variant="ghost" label="Undo" data-review="undo" onClick={one.undo} />
          ) : null}
          {cfg.onLater && !one.seen().length ? (
            <Button
              size="sm"
              variant="ghost"
              label="Calibrate later"
              data-review="later"
              data-cal-later=""
              onClick={of.later}
            />
          ) : null}
        </span>
      </div>
      {p ? (
        <div className="cal-one">
          <div data-cd-col="single" data-cal-card="single">
            <Candidate
              key={p.id}
              K={K}
              p={p}
              cfg={cfg}
              weights={one.weights()}
              blind={one.view.blind}
              label={one.label()}
              single
            />
          </div>
          <Decision of={of} />
        </div>
      ) : (
        <Decisions of={of} />
      )}
    </div>
  );
}
