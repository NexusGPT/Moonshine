/* The Score part: every scored criterion is one step of the score. Its bar starts where the one before it ends, so the steps add up to the
   score of the last line; under it what the AI read and the line of the profile it quotes. The must-haves give no points. */
import type { ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import type { App, Criterion, Person, ScoreRead } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { data } from "../people/members.ts";
import { Criteria } from "../person/scores.tsx";
import { decode } from "../person/text.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { saidOf } from "../verdicts.ts";
import { S, pick } from "./state.ts";

const two = (n: number) => Math.round(n * 100) / 100;
const fold = (K: App, ids: string[], on: boolean) => {
  for (const id of ids)
    if (on) S.open.add(id);
    else S.open.delete(id);
  K.redraw();
};

function Reading({ K, c, r, head, more }: { K: App; c: Criterion; r: ScoreRead; head: ReactNode; more: ReactNode }) {
  const [, tone, icon] = P.EV[r.status] || P.EV.not_stated,
    open = S.open.has(c.id),
    marked = S.pick === c.id;
  return (
    <li className={marked ? "on" : ""}>
      <Press
        label={c.name}
        className="pf-step"
        aria-expanded={open}
        data-sb-open={c.id}
        data-sb-step={c.must ? undefined : c.id}
        onClick={() => fold(K, [c.id], !open)}
      >
        {head}
      </Press>
      <p className="pf-read">
        <span className={`o01mk t-${tone}`}>
          <Icon name={icon} size={12} />
        </span>
        <span>
          <b data-pf-how="">{c.must && r.status === "not_stated" ? "To check" : saidOf(r)}</b>
          {r.ev ? <> “{decode(r.ev)}”</> : null}
        </span>
      </p>
      {open ? <div className="pf-more">{more}</div> : null}
      {r.status === "not_stated" ? null : (
        <Button
          size="sm"
          variant="ghost"
          label={marked ? "Clear the marks" : "Show in the profile"}
          icon={<Icon name={marked ? "x" : "scan-search"} />}
          data-pf-pick={c.id}
          onClick={() => pick(K, c.id)}
        />
      )}
    </li>
  );
}
const Head = ({ name, said, open }: { name: string; said: ReactNode; open: boolean }) => (
  <span className="pf-step-h">
    <b>{name}</b>
    {said}
    <Icon name={open ? "chevron-up" : "chevron-down"} />
  </span>
);

export function Score({ K, p }: { K: App; p: Person }) {
  const X = data(K),
    { model: M } = X,
    score = X.scoreOf(p);
  if (!X.critOK()) return <Html html={X.critLine()} />;
  if (score == null) return <Criteria K={K} p={p} score={null} />;
  const whole = M.scored.reduce((a, c) => a + M.S.w[c.id], 0) || 1,
    part = (n: number) => `${(n * 100) / whole}%`,
    ids = M.scored.map(c => c.id),
    all = ids.every(id => S.open.has(id));
  let run = 0;
  const rows = M.scored.map((c, i) => {
      const from = run,
        points = two(M.pts(p, c));
      run += points;
      return { c, r: M.read(p, c), w: M.S.w[c.id], from, points, color: `var(--c${i % 4})` };
    }),
    sum = two(run);
  return (
    <div className="pf-score">
      <section>
        <Title
          said={rows.length}
          end={
            <Button
              size="sm"
              variant="ghost"
              label={all ? "Close all" : "Open all"}
              data-sb-all=""
              onClick={() => fold(K, ids, !all)}
            />
          }
        >
          Scored criteria
        </Title>
        <ul className="pf-steps">
          {rows.map(({ c, r, w, from, points, color }) => (
            <Reading
              key={c.id}
              K={K}
              c={c}
              r={r}
              head={
                <>
                  <Head
                    name={c.name}
                    open={S.open.has(c.id)}
                    said={
                      <>
                        <small className="num">weight {w}</small>
                        <b className="num">+{points}</b>
                      </>
                    }
                  />
                  <span className="pf-bar" aria-hidden="true">
                    <i style={{ left: part(from), width: part(w), background: color }} />
                    <i style={{ left: part(from), width: part(points), background: color }} />
                  </span>
                </>
              }
              more={
                <>
                  {c.def && c.def !== c.name ? <p>{c.def}</p> : null}
                  <p className="num">
                    {two(M.counts(p, c))} × weight {w} ÷ 10 = {points}
                  </p>
                </>
              }
            />
          ))}
        </ul>
        <div className="pf-sum">
          <span className="pf-step-h">
            <span className="num">
              {rows.map(x => x.points).join(" + ")}
              {whole === 100 ? "" : ` = ${sum}, times 100 ÷ ${whole}`}
            </span>
            <b className="num">{score}</b>
          </span>
          <span className="pf-bar" aria-hidden="true">
            <i style={{ left: 0, width: part(sum) }} />
          </span>
        </div>
        <small>
          Met counts as 10, likely as 7, not stated as {M.S.neutral}, not met as 0. The points are that number times the
          weight, divided by 10.
        </small>
      </section>
      {M.musts.length ? (
        <section>
          <Title said="No points: only a no takes a person out">Must-haves</Title>
          <ul className="pf-steps">
            {M.musts.map(c => {
              const r = M.read(p, c),
                out = r.status === "not_met" && r.sure >= 0.8;
              return (
                <Reading
                  key={c.id}
                  K={K}
                  c={c}
                  r={r}
                  head={<Head name={c.name} said={null} open={S.open.has(c.id)} />}
                  more={
                    <>
                      {c.def && c.def !== c.name ? <p>{c.def}</p> : null}
                      <p>{out ? "A no: out of the need." : "Stays in the need."}</p>
                    </>
                  }
                />
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
