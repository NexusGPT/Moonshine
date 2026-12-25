/* Two people side by side, and the decision under them: who would you call first, why, and what that changed. */
import { useEffect } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { Kbd } from "@astryxdesign/core/Kbd";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { usePhone } from "../table/table.tsx";
import type { Calibration } from "./calib.ts";
import { NOTE, type Two } from "./pair.ts";
import { Candidate } from "./profile.tsx";
import type { Proposal } from "./types.ts";

/** the key of a button, where there is a keyboard */
const useHints = () => {
  const phone = usePhone();
  return (keys: string) => (phone ? undefined : <Kbd keys={keys} />);
};

/** a key acts as the button it is written on, while nothing is being typed and no window is open */
function onKey(e: KeyboardEvent, two: Two) {
  const t = e.target instanceof HTMLElement ? e.target : null,
    k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  if (document.querySelector("dialog[open], [aria-modal='true']:not(dialog)")) return;
  if (t?.closest("input, textarea, select, [contenteditable='true']")) return;
  /* a focused button keeps its own Enter and Space */
  if ((k === "Enter" || k === " ") && t?.closest("button, a, [tabindex]")) return;
  const act = keyed(two, k);
  if (!act) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  act();
}
function keyed(two: Two, k: string): (() => void) | undefined {
  const { V } = two,
    step = two.step();
  if (k === "z" && two.list.length && V.step !== "why") return two.undo;
  if (step === "end") return k === "Escape" && !V.end ? () => two.learned(false) : undefined;
  if (k === "n") return two.names;
  if (step === "changed") return k === "Enter" ? two.next : undefined;
  if (step === "choose") {
    if (k === "a" || k === "b") return () => two.choose(k);
    return k === "e" ? () => two.choose("equal") : k === "s" ? two.cannot : undefined;
  }
  if (step !== "why") return undefined;
  const c = two.reasons().at(Number(k) - 1);
  if (/^[1-9]$/.test(k)) return c && (() => two.reason(c.id));
  return { 0: two.none, Enter: two.confirm, Escape: two.back }[k];
}

/** what a must-have or two readings close together say of the pair */
function note(two: Two, musts: { id: string }[]) {
  const miss = ([0, 1] as const).filter(i => musts.some(m => two.person(i)?.musts?.[m.id] === false));
  if (miss.length === 2) return "Neither meets every must-have";
  if (miss.length) return `${two.nameOf(miss[0])} misses a must-have`;
  return two.V.set?.plain ? "These two differ little on your criteria" : "";
}

function Bar({ of, two }: { of: Calibration; two: Two }) {
  const { V } = two,
    q = two.quality(),
    said = V.set && !V.end ? note(two, of.cfg.musts) : "";
  return (
    <div className="cal-bar" data-cd-bar="">
      <span className="cal-q" data-tip="How good the calibration is: it rises as your answers agree">
        Quality
        <ProgressBar
          label="Quality of the calibration"
          isLabelHidden
          value={q.value}
          marks={[{ value: 55, label: "Good enough to search" }]}
        />
        <b className="num" data-cd-quality={q.value}>
          {q.value}%
        </b>
        <small>{q.word}</small>
        {two.list.length && q.gainOfLast ? (
          <small className={q.gainOfLast > 0 ? "cal-up num" : "w num"} data-cd-gain={q.gainOfLast}>
            {q.gainOfLast > 0 ? "+" : ""}
            {q.gainOfLast}
          </small>
        ) : null}
      </span>
      {V.set && !V.end ? (
        <small className="num" data-cd-round="">
          Round {V.set.no} · {plus(V.set.left, "person", "people")} left
        </small>
      ) : null}
      {said ? <Badge variant="warning" label={said} data-cd-note="" /> : null}
      <span className="ms-end">
        <Button
          size="sm"
          variant="ghost"
          label={V.blind ? "Show names" : "Hide names"}
          data-tip="Key N"
          data-cd-blind=""
          onClick={two.names}
        />
        {V.end ? null : (
          <Button
            size="sm"
            variant="ghost"
            label={two.learnedSaid()}
            aria-pressed={V.learned}
            data-cd-learned=""
            onClick={() => two.learned(!V.learned)}
          />
        )}
        <Button
          size="sm"
          variant="ghost"
          label="Undo"
          data-tip="Key Z"
          isDisabled={!two.list.length || V.step === "why"}
          data-cd-undo=""
          onClick={two.undo}
        />
        {/* the weights of one person at a time start where this calibration started: gone once new ones are used */}
        {V.used ? null : (
          <Button size="sm" variant="ghost" label="Review one at a time" data-one="" onClick={of.single} />
        )}
        {of.cfg.onLater ? (
          <Button size="sm" variant="ghost" label="Calibrate later" data-cal-later="" onClick={of.later} />
        ) : null}
      </span>
    </div>
  );
}

function Choose({ two }: { two: Two }) {
  const hint = useHints();
  return (
    <>
      <Heading level={2}>Who would you call first?</Heading>
      <div className="cal-who">
        <Button
          variant="secondary"
          size="lg"
          label={two.nameOf(0)}
          endContent={hint("a")}
          data-cd-choose="a"
          onClick={() => two.choose("a")}
        />
        <Button
          variant="secondary"
          size="lg"
          label={two.nameOf(1)}
          endContent={hint("b")}
          data-cd-choose="b"
          onClick={() => two.choose("b")}
        />
      </div>
      <div className="cal-why">
        <Button
          size="sm"
          variant="ghost"
          label="About equal"
          endContent={hint("e")}
          data-cd-choose="equal"
          onClick={() => two.choose("equal")}
        />
        <Button
          size="sm"
          variant="ghost"
          label="Cannot tell"
          endContent={hint("s")}
          data-cd-cannot=""
          onClick={two.cannot}
        />
      </div>
    </>
  );
}

function Why({ two }: { two: Two }) {
  const { V } = two,
    hint = useHints(),
    who = V.picked === "a" ? two.nameOf(0) : V.picked === "b" ? two.nameOf(1) : "";
  return (
    <>
      <div className="cal-line">
        <Heading level={2}>{who ? `Why ${who}?` : "Why about equal?"}</Heading>
        <span className="ms-end">
          <Button
            size="sm"
            variant="ghost"
            label="Back"
            endContent={hint("escape")}
            data-cd-back=""
            onClick={two.back}
          />
        </span>
      </div>
      <div className="cal-why">
        {two.reasons().map((c, i) => (
          <ToggleButton
            key={c.id}
            label={c.name}
            isPressed={V.reasons.includes(c.id)}
            onPressedChange={() => two.reason(c.id)}
            icon={i < 9 ? hint(String(i + 1)) : undefined}
            data-cd-reason={c.id}
          />
        ))}
        <ToggleButton
          label="No particular reason"
          isPressed={V.none}
          onPressedChange={two.none}
          icon={hint("0")}
          data-cd-noreason=""
        />
      </div>
      {V.say ? (
        <small className="w" role="alert" data-cd-msg="">
          {V.say}
        </small>
      ) : null}
      <div className="cal-line">
        <TextInput
          label="Another reason"
          isLabelHidden
          placeholder="Another reason"
          value={V.other}
          onChange={text => two.other(text.slice(0, 80))}
          onEnter={two.confirm}
          data-cd-other=""
        />
        <Button variant="primary" label="Confirm" data-tip="Enter" data-cd-confirm="" onClick={two.confirm} />
      </div>
    </>
  );
}

const Move = ({ by }: { by: number }) =>
  by ? (
    <small className={by > 0 ? "cal-up num" : "w num"} data-cd-move={by}>
      {by > 0 ? "+" : ""}
      {by}
    </small>
  ) : (
    <small className="z" data-cd-move="0">
      same
    </small>
  );

function Changed({ of, two }: { of: Calibration; two: Two }) {
  const { V } = two,
    r = V.result;
  if (!r) return null;
  return (
    <>
      <Heading level={2}>What your answer changed</Heading>
      <ul className="cal-w">
        {of.cfg.criteria.map(c => (
          <li key={c.id} data-cd-crit={c.id}>
            <span className={V.reasons.includes(c.id) ? "cal-said" : ""}>{c.name}</span>
            <Move by={r.weights[c.id] - (V.before[c.id] ?? 0)} />
            <b className="num" data-cd-weight={r.weights[c.id]}>
              {r.weights[c.id]}%
            </b>
          </li>
        ))}
      </ul>
      {r.flags.slice(0, 2).map(f => (
        <small key={f} className="w" data-cd-flag="">
          {f}
        </small>
      ))}
      <div className="cal-line">
        <CheckboxInput label="Skip this step" value={V.skip} onChange={two.skip} data-cd-skip="" />
        <span className="ms-end">
          <Button variant="primary" label="Next pair" data-tip="Enter" data-cd-next="" onClick={two.next} />
        </span>
      </div>
    </>
  );
}

const ASK: { [kind in Proposal["kind"]]?: [yes: string, no: string, does: string] } = {
  weight: ["Accept", "Refuse", "Accept: the search uses the learned weight. Refuse: it keeps the start weight."],
  unused: ["Set to 0", "Keep its weight", "Set to 0: it stays in the list and no longer counts."]
};

/** what the answers taught: each weight before and after, what to accept, and what does not fit */
function Learned({ of, two }: { of: Calibration; two: Two }) {
  const { V } = two,
    sm = two.summary(),
    n = two.list.filter(e => e.k !== "cannot").length,
    left = two.left();
  return (
    <section className="cal-end" aria-label={two.learnedSaid()} data-cd-end="">
      <Title said={`${plus(n, "answer")} taught the weights`}>
        {left > 1
          ? two.learnedSaid()
          : left
            ? "No new pair: one person is left, and a pair needs two"
            : `You have seen all ${two.people.length} people of this need`}
      </Title>
      <ul className="cal-w">
        {of.cfg.criteria.map(({ id, name }) => (
          <li key={id} data-ce-crit={id}>
            <span data-ce-name="">{name}</span>
            <small data-ce-sure="">{sm.sure[id]}</small>
            <Move by={sm.after[id] - sm.before[id]} />
            <span className="num">
              <span data-ce-before={sm.before[id]}>{sm.before[id]}%</span> →{" "}
              <b data-ce-after={sm.after[id]}>{sm.after[id]}%</b>
            </span>
          </li>
        ))}
      </ul>
      {sm.proposals.length ? (
        <div data-ce-props="">
          <Heading level={3}>Proposals</Heading>
          {sm.chance ? <p data-ce-kept="">Start weights kept: your answers do not yet tell the weights.</p> : null}
          <ul>
            {sm.proposals.map(p => {
              const ask = ASK[p.kind];
              return (
                <li key={p.id} data-ce-prop={p.id} data-ce-kind={p.kind}>
                  <span>
                    <b>{p.text}</b>
                    <small>{ask?.[2] ?? NOTE[p.kind]}</small>
                  </span>
                  {ask ? (
                    <SegmentedControl
                      size="sm"
                      label={p.text}
                      value={two.taken(p, sm) ? "yes" : "no"}
                      onChange={v => two.accept(p.id, v === "yes")}
                    >
                      <SegmentedControlItem value="yes" label={ask[0]} data-ce-acc={p.id} />
                      <SegmentedControlItem value="no" label={ask[1]} data-ce-ref={p.id} />
                    </SegmentedControl>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {sm.checks.map(c => (
        <small key={c} className="w" data-ce-check="">
          {c}
        </small>
      ))}
      <div className="cal-line">
        <small data-ce-agree="">
          {V.used ? (
            <span className="cal-up" role="status">
              <Icon name="check" /> Saved with the need
            </span>
          ) : sm.hit.of >= 2 ? (
            `The weights agree with ${sm.hit.agree} of your ${sm.hit.of} choices`
          ) : null}
        </small>
        <span className="ms-end">
          {V.end ? null : (
            <Button variant="secondary" label="Go on calibrating" data-ce-goon="" onClick={() => two.learned(false)} />
          )}
          <Button
            variant="primary"
            label={two.accepted(sm).length ? "Use these weights" : "Keep the start weights"}
            data-ce-use=""
            onClick={two.use}
          />
        </span>
      </div>
    </section>
  );
}

export function Pairs({ K, of, two }: { K: App; of: Calibration; two: Two }) {
  const { V } = two,
    phone = usePhone(),
    step = two.step();
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e, two);
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [two]);
  if (step === "empty")
    return (
      <EmptyState
        data-cd-empty=""
        icon={<Icon name="scale" size={22} />}
        title="Two people are needed to compare"
        description={`This need has ${plus(two.people.length, "person", "people")}. Run a search for it, or set the weights by hand.`}
        actions={<Button variant="secondary" label="Review one at a time" data-one="" onClick={of.single} />}
      />
    );
  const sides = (["a", "b"] as const).map((k, i) => ({ k, name: two.nameOf(i ? 1 : 0), p: two.person(i ? 1 : 0) }));
  return (
    <div className="cal" data-cd="">
      <Bar of={of} two={two} />
      {step === "end" ? (
        <Learned of={of} two={two} />
      ) : (
        <>
          {phone ? (
            <SegmentedControl label="Which candidate" value={V.show} onChange={v => two.show(v === "b" ? "b" : "a")}>
              {sides.map(s => (
                <SegmentedControlItem key={s.k} value={s.k} label={s.name} data-cd-show={s.k} />
              ))}
            </SegmentedControl>
          ) : null}
          <div className="cal-two">
            {sides.map(({ k, p }) =>
              p && (!phone || V.show === k) ? (
                <div
                  key={k}
                  className={step === "why" && V.picked !== "equal" && V.picked !== k ? "off" : ""}
                  data-cd-col={k}
                  data-cal-card={k}
                >
                  <Candidate
                    key={p.id}
                    K={K}
                    p={p}
                    cfg={of.cfg}
                    weights={two.weights()}
                    blind={V.blind}
                    label={`Candidate ${k.toUpperCase()}`}
                  />
                </div>
              ) : null
            )}
          </div>
          <section className="cal-dock" aria-label="Decision" data-cd-dock="" data-state={step}>
            {step === "choose" ? (
              <Choose two={two} />
            ) : step === "why" ? (
              <Why two={two} />
            ) : (
              <Changed of={of} two={two} />
            )}
          </section>
        </>
      )}
    </div>
  );
}
