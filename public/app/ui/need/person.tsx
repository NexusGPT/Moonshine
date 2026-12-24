/* A person of the need beside the table: how each criterion reads for them, what to ask, and what to do with them. */
import { useEffect, useRef, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import type { App, Criterion, Person } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { O01REASON, type Reason } from "../reason.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { saidOf } from "../verdicts.ts";
import { NoContact, Pill, StepPill } from "./cells.tsx";

/** a criterion that reads well goes to the strong points of a reason, any other to the weak ones */
const reading = (K: App, p: Person, c: Criterion) => {
  const r = P.data(K).model.read(p, c),
    [, tone, icon] = P.EV[r.status] || P.EV.not_stated;
  return { r, tone, icon, good: tone === "good" || tone === "info" };
};

function Criteria({ K, p, reason }: { K: App; p: Person; reason: Reason | null }) {
  const { model, scoreOf } = P.data(K);
  if (scoreOf(p) == null)
    return (
      <ul className="nd-reads bare">
        {model.crit.map(c => (
          <li key={c.id}>
            <b>{c.name}</b>
          </li>
        ))}
      </ul>
    );
  const toggle = (c: Criterion) => {
    const line = P.Q.rsLine;
    if (!line) return;
    const now = line.get(),
      to = reading(K, p, c).good ? "good" : "weak",
      had = now[to].includes(c.id);
    for (const k of ["good", "weak"] as const) now[k] = now[k].filter(id => id !== c.id);
    if (!had) now[to].push(c.id);
    line.set(now);
    line.focus();
  };
  return (
    <ul className="nd-reads">
      {model.crit.map(c => {
        const { r, tone, icon, good } = reading(K, p, c),
          weak = reason?.weak.includes(c.id),
          picked = weak || reason?.good.includes(c.id),
          name = <b title={c.def}>{c.name}</b>;
        return (
          <li key={c.id} className={picked ? "on" : ""} data-s-crow={c.id} data-s-g={good ? 1 : 0}>
            <span className={`nd-mk t-${tone}`}>
              <Icon name={icon} size={12} />
            </span>
            {P.Q.rs ? (
              <Press label={c.name} aria-pressed={!!picked} data-tip="Use it in your reason" onClick={() => toggle(c)}>
                {name}
              </Press>
            ) : (
              name
            )}
            <small className="num">{saidOf(r)}</small>
            {c.must ? (
              <Badge className="ms-ink" label="Must-have" />
            ) : (
              <span className="num" data-tip={`Points in the score of 100, at a weight of ${model.S.w[c.id]}%`}>
                +{model.pts(p, c).toFixed(1)}
              </span>
            )}
            {r.ev ? <p>{r.ev}</p> : null}
            {picked ? (
              <small className="nd-yours">
                <Icon name={weak ? "thumbs-down" : "thumbs-up"} size={12} />
                Your reason
              </small>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** why this person is selected or skipped: nothing changes before it is saved */
function Why({ K, p, onChange }: { K: App; p: Person; onChange: (r: Reason) => void }) {
  const host = useRef<HTMLDivElement>(null),
    { Q } = P,
    kind = Q.rs?.kind ?? "yes",
    [ok, setOk] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the line is made once for this person and this question
  useEffect(() => {
    if (!host.current) return;
    const X = P.data(K),
      line = O01REASON.line(host.current, {
        K,
        X,
        need: X.open,
        person: p,
        kind,
        up: true,
        onChange: r => {
          if (Q.rs) Q.rs.reason = r;
          setOk(O01REASON.valid(r));
          onChange({ ...r, good: [...r.good], weak: [...r.weak] });
        },
        onSave: P.saveReason
      });
    if (Q.rs?.reason) line.set(Q.rs.reason);
    Q.rsLine = line;
    line.focus();
    return () => {
      if (Q.rsLine === line) Q.rsLine = null;
      line.destroy();
    };
  }, [p, kind]);
  return (
    <footer className="nd-why" data-s-rspanel="">
      <div data-s-rsline="" ref={host} />
      <Button size="sm" variant="ghost" label="Cancel" data-s-rsundo="" onClick={() => P.askReason(K.idx(p), null)} />
      <Button
        size="sm"
        variant="primary"
        label={kind === "yes" ? "Select" : "Skip"}
        isDisabled={!ok}
        data-s-rssave=""
        onClick={P.saveReason}
      />
    </footer>
  );
}

export function PersonPanel({ K, p }: { K: App; p: Person }) {
  const { Q } = P,
    i = K.idx(p),
    ids = P.order(),
    at = ids.indexOf(i),
    skip = P.skipped(p),
    dnc = P.noContact(p),
    asked = Q.rs?.i === i,
    [reason, setReason] = useState<Reason | null>(null),
    close = () => {
      Q.person = null;
      P.again(K);
    };
  return (
    <aside className="nd-side person" aria-label={p.short}>
      <header>
        <Html html={K.av(p, 40)} />
        <div>
          <b>{p.short}</b>
          <small title={p.current}>{p.current}</small>
        </div>
        <Html html={P.data(K).ringOf(p, 34)} />
      </header>
      <div className="nd-sidebar">
        {skip ? <Pill tone="mute" icon="minus" label="Skipped" /> : <StepPill v={P.STEPS[P.stepOf(p)]} />}
        {dnc ? <NoContact /> : null}
        <small className="nd-ic">
          <Icon name="map-pin" size={12} />
          {K.city(p)}
        </small>
        <span className="ms-end">
          {at < 0 ? null : (
            <small className="num" data-s-place="" data-tip="Place in the table as it is sorted and filtered">
              {at + 1} of {ids.length}
            </small>
          )}
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            label="Previous"
            icon={<Icon name="chevron-up" />}
            isDisabled={at === 0}
            data-tip="Previous  K"
            data-s-nav="-1"
            onClick={() => P.stepPerson(-1)}
          />
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            label="Next"
            icon={<Icon name="chevron-down" />}
            isDisabled={at === ids.length - 1}
            data-tip="Next  J"
            data-s-nav="1"
            onClick={() => P.stepPerson(1)}
          />
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            label="Open the full profile"
            icon={<Icon name="maximize-2" />}
            data-go="o01-profile"
            data-arg={`p=${i}`}
          />
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            label="Close"
            icon={<Icon name="x" />}
            data-tip="Close  Esc"
            data-s-close=""
            onClick={close}
          />
        </span>
      </div>
      <div className="nd-sidebody">
        {P.data(K).scoreOf(p) != null && p.reason ? <p>{p.reason}</p> : null}
        <h3>Assessment criteria</h3>
        <Criteria K={K} p={p} reason={asked ? reason : null} />
        {p.to_check?.length ? (
          <>
            <h3>To check with the person</h3>
            <ul className="nd-ask">
              {p.to_check.slice(0, 3).map(t => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
      {skip ? (
        <footer>
          {skip.reason ? (
            <p data-s-skr-p="">
              <b>Skipped:</b> {skip.reason}
            </p>
          ) : null}
          <Button
            variant="secondary"
            label="Undo skip"
            icon={<Icon name="undo-2" />}
            data-s-unskip={i}
            onClick={() => P.takeBackSkip(i)}
          />
        </footer>
      ) : asked ? (
        <Why key={Q.rs?.kind} K={K} p={p} onChange={setReason} />
      ) : (
        <footer>
          <Button
            size="sm"
            variant="secondary"
            label="Skip"
            icon={<Icon name="minus" />}
            data-tip="Skip  X"
            data-s-skip={i}
            onClick={() => P.askReason(i, "no")}
          />
          <Button
            size="sm"
            className="ms-end"
            variant="secondary"
            label="Add to a sequence"
            icon={<Icon name="workflow" />}
            isDisabled={dnc || P.stepOf(p) >= 2 || !!P.seqOf(p)}
            data-tip={dnc ? "Marked Do not contact in the CRM" : undefined}
            data-s-seq={i}
            onClick={() => P.addToSequence([i])}
          />
          <Button
            size="sm"
            variant="primary"
            label="Select"
            icon={<Icon name="bookmark" />}
            data-tip="Select  S"
            data-s-psel={i}
            onClick={() => P.askReason(i, "yes")}
          />
        </footer>
      )}
    </aside>
  );
}
