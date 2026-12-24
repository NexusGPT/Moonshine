/* How a score is computed: one person, criterion by criterion, with what the AI found, the line it quotes and the points. */
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { IconButton } from "@astryxdesign/core/IconButton";
import type { App, Criterion, Needs } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { SaidLine } from "../missing.tsx";
import { saidOf } from "../verdicts.ts";
import { example, step } from "./state.ts";
import { share, total } from "./weights.ts";

export function HowScored({ K, X }: { K: App; X: Needs }) {
  const p = example(K, X),
    m = X.model;
  if (!p)
    return (
      <section>
        <Title>How a score is computed</Title>
        <EmptyState
          data-cr-nopeople=""
          title="No person in this need yet"
          description="The score shows here with the first person."
        />
      </section>
    );
  const walk = (by: number, label: string, icon: string) => (
    <IconButton
      size="sm"
      variant="ghost"
      label={label}
      tooltip={label}
      icon={<Icon name={icon} />}
      data-s-p={by}
      onClick={() => step(K, X, by)}
    />
  );
  const line = (c: Criterion) => {
    const r = m.read(p, c),
      out = r.status === "not_met";
    return (
      <li key={c.id} data-cr-read={c.id}>
        <b>{c.name}</b>
        <span className={r.pending ? "z" : ""}>{saidOf(r)}</span>
        {c.must ? (
          <span className={`cr-gate ${out ? "w" : ""}`}>
            {r.pending ? "" : out ? "fails a must-have" : "stays in the list"}
          </span>
        ) : (
          <>
            <span className="num">{Math.round(share(m, c))}%</span>
            <span className="num">{r.pending ? "–" : ((m.pts(p, c) * 100) / (total(m) || 1)).toFixed(1)}</span>
          </>
        )}
        <small>{r.ev}</small>
      </li>
    );
  };
  return (
    <section>
      <Title
        end={
          <>
            {walk(-1, "Previous person", "chevron-left")}
            {walk(1, "Next person", "chevron-right")}
          </>
        }
      >
        How a score is computed
      </Title>
      <SaidLine said={X.scoreLine([p])} />
      <div className="cr-who">
        <Html html={K.av(p, 34)} />
        <span>
          <b>{p.short}</b>
          <small>{p.current}</small>
        </span>
        <Html html={X.ringOf(p, 34)} />
      </div>
      {X.critOK() ? (
        <ul className="cr-sum">
          <li className="cr-cols">
            <small>Criterion</small>
            <small>Read by the AI</small>
            <small>Weight</small>
            <small>Points</small>
          </li>
          {[...m.musts, ...m.scored].map(line)}
          <li>
            <b>Score</b>
            <span />
            <span className="num">100%</span>
            <b className="num" data-s-score="">
              {X.scoreOf(p) ?? "–"}
            </b>
          </li>
        </ul>
      ) : (
        <p className="z">No score yet</p>
      )}
      <small className="cr-form">
        Met counts as 10, likely as 7, not stated as {m.S.neutral}, not met as 0. Points = weight × that number ÷ 10.
      </small>
    </section>
  );
}
