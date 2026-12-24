/* The needs a person is in, each with their step and score; one opens at a time to show what the score is made of. */
import { Button } from "@astryxdesign/core/Button";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import type { App, Criterion, Person } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Logo } from "../need-parts.tsx";
import { Points } from "../people/cells.tsx";
import { data, steps } from "../people/members.ts";
import type { Place } from "../people/types.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { Pill, StepPill } from "../table/cells.tsx";
import { AppStore } from "../store.ts";
import { NOAI, UNREAD, saidOf } from "../verdicts.ts";
import { APPBRAND } from "../words.ts";
import { S } from "./state.ts";

/** each criterion with what the AI read, then the points it gave */
export function Criteria({ K, p, score }: { K: App; p: Person; score: number | null }) {
  const { model, noAi } = data(K),
    { musts, scored, S: scale } = model,
    whole = scored.reduce((a, c) => a + scale.w[c.id], 0) || 1;
  if (score == null)
    return (
      <>
        <p className="z">{noAi || AppStore.off ? NOAI : UNREAD}</p>
        <ul className="pe-crit">
          {[...musts, ...scored].map(c => (
            <li key={c.id}>
              <b>{c.name}</b>
              {c.must ? <small>Must-have</small> : null}
            </li>
          ))}
        </ul>
      </>
    );
  const row = (c: Criterion) => {
    const r = model.read(p, c),
      [, tone, icon] = P.EV[r.status] || P.EV.not_stated;
    return (
      <li key={c.id} data-tip={r.ev}>
        <span className={`o01mk t-${tone}`}>
          <Icon name={icon} size={12} />
        </span>
        <span>
          <b>{c.name}</b>
          <small>
            {[saidOf(r), c.must ? "" : `${r.pending ? "–" : r.v} of 10 at ${scale.w[c.id]}%`]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </span>
        {c.must ? <small>Must-have</small> : <b className="num">+{model.pts(p, c).toFixed(1)}</b>}
      </li>
    );
  };
  return (
    <>
      <ul className="pe-crit">{[...musts, ...scored].map(row)}</ul>
      <p
        className="pe-sum"
        data-tip="Each result out of 10 times its weight, divided by 10; the points are added into the score of 100."
      >
        <span>Points added{whole === 100 ? "" : `, times 100 ÷ ${whole}`}</span>
        <b className="num">{score}</b>
      </p>
    </>
  );
}

function Made({ K, p, m }: { K: App; p: Person; m: Place }) {
  const X = data(K),
    n = X.needs[m.n];
  if (m.nc) return <Html html={X.critLine(n)} />;
  if (m.n === X.open?.i) return <Criteria K={K} p={p} score={m.sc} />;
  if (X.real || n.cr)
    return (
      <Button
        size="sm"
        variant="secondary"
        label="Read it in the need"
        icon={<Icon name="briefcase" />}
        onClick={() => {
          X.ui.open = m.n;
          X.open = n;
          X.save("ui");
          K.go("o01-need");
        }}
      />
    );
  return (
    <p className="z">
      The criteria of this need are not in {APPBRAND.name} yet{m.sc == null ? "" : ": its score is a sample"}.
    </p>
  );
}

export function Scores({ K, p, places }: { K: App; p: Person; places: Place[] }) {
  const X = data(K),
    shut = (m: Place) => X.needClosed(X.needs[m.n]);
  return (
    <aside className="pe-scores" data-pn-scores="">
      <Title said={places.length ? places.filter(m => !shut(m)).length : null}>Scores by need</Title>
      {places.length ? null : <p className="z">Not in a need yet</p>}
      {places.map(m => {
        const n = X.needs[m.n],
          closed = shut(m);
        return (
          <Collapsible
            key={m.n}
            className="pe-need"
            data-pn-card={m.n}
            isOpen={S.open === m.n}
            onOpenChange={on => {
              S.open = on ? m.n : null;
              K.redraw();
            }}
            trigger={
              <span className="pe-need-t">
                <Logo K={K} n={n} size="sm" />
                <span>
                  <b>{n.need}</b>
                  <small>{n.client}</small>
                  {closed ? (
                    <span data-pn-closed="">
                      <Pill tone={closed.tone === "ink" ? "ink" : "mute"} icon="circle-check" label={closed.text} />
                    </span>
                  ) : (
                    <StepPill v={steps()[m.s]} />
                  )}
                </span>
                <Points of={m} size={40} />
              </span>
            }
          >
            <div className="pe-made">
              <Made K={K} p={p} m={m} />
            </div>
          </Collapsible>
        );
      })}
    </aside>
  );
}
