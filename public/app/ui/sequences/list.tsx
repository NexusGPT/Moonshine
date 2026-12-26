/* The list of sequences: the figures of those in use, the steps of two weeks, the limits of the day, and a line for each
   sequence with its panel beside the page. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App } from "../../../../src/screen-types.ts";
import { Faces, Html, Icon } from "../../_kit/react/kit.tsx";
import { Figure, Figures, Head, Title, plus } from "../../_kit/react/page.tsx";
import { Beside, Side } from "../../_kit/react/side.tsx";
import { lags, size } from "../needs/angles.ts";
import { Weeks } from "../pace.tsx";
import { SaidLine } from "../missing.tsx";
import { notReady, nothingConnected } from "../not-connected.ts";
import { SEQ } from "../screen-sequences.ts";
import type { Seq } from "./types.ts";
import { APPWORDS } from "../words.ts";
import { Chain, Closed, forWhom, length, Mark, Outline, State } from "./parts.tsx";

const SCOPES = { mine: "Mine", team: "Everyone's" };
const STATES: { [state: string]: { tab: string; many: string; none: string } } = {
  all: { tab: "In use", many: "in use", none: "A sequence comes here once people are added to it." },
  draft: { tab: "Drafts", many: "in draft", none: "A new sequence is a draft until its people are added." },
  arch: {
    tab: "Archived",
    many: "in the archive",
    none: "A sequence you archive comes here with its results. Nothing goes out from it."
  }
};

const Sent = ({ by, brief }: { by: number[]; brief?: boolean }) => (
  <Weeks by={by} what="Steps sent" none="Nothing sent" sign="" brief={brief} />
);

function Overview({ K }: { K: App }) {
  const o = SEQ.overview(K),
    most = Math.max(1, ...o.days.map(d => d.n));
  return (
    <div className="o01sq-ov">
      <Figures>
        <Figure name="People" value={o.people} quiet={!o.people}>
          <small>in {plus(o.sequences, "sequence")}</small>
        </Figure>
        <Figure name="Steps sent" value={o.sent30} quiet={!o.sent30}>
          <small>
            in 30 days
            {o.dry30 ? `, ${plus(o.dry30, "dry run")} apart` : ""}
          </small>
          <Sent by={o.weeks} />
        </Figure>
        <Figure name={APPWORDS.stage(3)} value={o.replied} quiet={!o.replied}>
          <small>{o.share}% of the people</small>
        </Figure>
        <Figure name={o.dueName} value={o.due} quiet={!o.due}>
          <small>{o.next}</small>
        </Figure>
      </Figures>
      <section>
        <Title
          end={
            <span className="o01sq-leg">
              <span>
                <i />
                Sent
              </span>
              <span>
                <i className="f" />
                Planned
              </span>
            </span>
          }
        >
          Steps per day
        </Title>
        <ol className="o01sq-days">
          {o.days.map(d => (
            <li
              key={d.label}
              className={`${d.sent ? "" : "f"} ${d.today ? "on" : ""}`}
              data-tip={`${d.n} ${d.sent ? "sent" : "planned"} · ${d.label}`}
            >
              <b className="num">{d.n || ""}</b>
              <i style={{ height: `${(d.n / most) * 100}%` }} />
              <small>{d.today ? "Today" : d.label.split(" ")[0]}</small>
            </li>
          ))}
        </ol>
      </section>
      <section className="o01sq-lim" data-sq-limits="">
        <Title>Team limits today</Title>
        {o.limits.map(l => (
          <ProgressBar
            key={l.label}
            label={l.label}
            value={l.used}
            max={l.of || 1}
            hasValueLabel
            formatValueLabel={() => `${l.used} of ${l.of}`}
          />
        ))}
      </section>
    </div>
  );
}

/** @param top the biggest figure of the list; usual: how much of the people these sequences together had an answer from */
const Row = ({ K, s, top, usual }: { K: App; s: Seq; top: number; usual: number }) => {
  const n = SEQ.replied(s),
    rate = SEQ.rate(s),
    low = lags(SEQ.share(s), usual, SEQ.reached(s));
  return (
    /* the whole row takes the click, its name takes the keyboard */
    <tr className={SEQ.Q.sel === s.id ? "on" : ""} data-open="" data-sq-row={s.id} onClick={() => SEQ.pick(K, s.id)}>
      <td>
        <span className="ms-who">
          <Mark K={K} s={s} size="sm" />
          <span>
            <Button variant="ghost" className="ms-open" label={s.name} />
            <small>{forWhom(K, s)}</small>
          </span>
        </span>
      </td>
      <td className="c-steps">
        <Chain steps={s.steps} />
        <small>{length(s)}</small>
      </td>
      <td className={`r num c-ppl ${s.people ? "" : "z"}`} data-sq-people="">
        {s.people}
        <i className="ms-size" style={{ "--v": size(s.people, top) }} />
      </td>
      <td className={`r num c-sent ${s.sent ? "" : "z"}`}>
        {s.sent}
        <i className="ms-size" style={{ "--v": size(s.sent, top) }} />
      </td>
      <td className="c-pace">
        <Sent by={SEQ.weeksOf(s)} brief />
      </td>
      <td className={`r num c-rep ${n ? "" : "z"}`}>{n}</td>
      <td className="c-rate">
        {s.people ? (
          <span
            className={`o01sq-rate ${low ? "w" : ""}`}
            data-tip={`${low ? "Low: these" : "These"} sequences together do ${Math.round(usual * 100)}%`}
          >
            <i>
              <u style={{ width: `${Math.min(100, rate)}%` }} />
            </i>
            <span className="num">{rate}%</span>
          </span>
        ) : (
          <small>Not started</small>
        )}
      </td>
      <td className="c-own">
        <Faces who={SEQ.owners(K, s)} size={20} />
      </td>
      <td className="c-state">
        <State s={s} />
        <Closed K={K} s={s} />
      </td>
    </tr>
  );
};

function Panel({ K, s }: { K: App; s: Seq }) {
  const next = SEQ.nextSends(K, s),
    waits = SEQ.waitsFor(s),
    closed = !!SEQ.needClosed(K, s);
  return (
    <Side
      label={s.name}
      className="o01sq-panel"
      mark={<Mark K={K} s={s} size="" />}
      title={s.name}
      sub={forWhom(K, s)}
      onClose={() => SEQ.pick(K, s.id)}
      footer={
        <>
          <Button
            variant="secondary"
            label="Add people"
            icon={<Icon name="user-plus" />}
            isDisabled={closed}
            data-tip={closed ? "The need is closed" : null}
            onClick={() => {
              SEQ.openOne(K);
              SEQ.askPeople(K);
            }}
          />
          <Button
            variant="primary"
            label="Open the sequence"
            endContent={<Icon name="arrow-right" />}
            data-sq-open=""
            onClick={() => SEQ.openOne(K)}
          />
        </>
      }
    >
      <div className="o01sq-stats">
        {[
          [s.people, "People"],
          [s.sent, "Sent"],
          [SEQ.replied(s), APPWORDS.stage(3)],
          [`${SEQ.rate(s)}%`, "Reply rate"]
        ].map(([v, label]) => (
          <span key={label}>
            <b className="num">{v}</b>
            <small>{label}</small>
          </span>
        ))}
      </div>
      <section>
        <Title end={<State s={s} />}>{plus(s.steps.length, "step")}</Title>
        <Outline of={s}>
          <li>
            <span className="o01sq-ch">
              <Icon name="octagon-x" />
            </span>
            <div>
              <b>Stops on a reply</b>
              <small>Or on a refusal, or when the person is selected</small>
            </div>
          </li>
        </Outline>
      </section>
      <section>
        <Title>Next sends{SEQ.dryNote()}</Title>
        {next.map(({ p, w }) => (
          <div key={p.id} className="ms-who o01sq-next" data-sq-next="">
            <Html html={K.av(p, 28)} />
            <span>
              <b>{p.short}</b>
              <small>
                Step {w.at + 1}, {SEQ.CH[s.steps[w.at].ch].l}
              </small>
            </span>
            <span className="num">{SEQ.clock(w.next)}</span>
          </div>
        ))}
        <SaidLine said={nothingConnected("messaging")} />
        {next.length || notReady("messaging") ? null : (
          <small>
            {waits
              ? SEQ.stateOf(s).why
              : s.state === "draft"
                ? "Nothing yet. Add people to start it."
                : s.state === "paused"
                  ? "Paused. Nothing goes out until you start it again."
                  : "No step is planned."}
          </small>
        )}
      </section>
    </Side>
  );
}

function None({ K, q, clear }: { K: App; q: string; clear: () => void }) {
  const { state, scope } = SEQ.Q,
    others = SEQ.listed().length;
  if (q || others)
    return (
      <EmptyState
        headingLevel={2}
        icon={<Icon name={q ? "search-x" : "workflow"} size={22} />}
        title={q ? "No sequence matches" : "No sequence of yours"}
        description={
          q
            ? `No sequence here matches “${q}”.`
            : `${plus(others, "sequence")} of your colleagues ${STATES[state].many}.`
        }
        actions={
          q ? (
            <Button label="Clear the search" icon={<Icon name="x" />} onClick={clear} />
          ) : (
            <Button label="Show everyone's" icon={<Icon name="users" />} onClick={() => SEQ.pickScope(K, "team")} />
          )
        }
        data-sq-none={scope}
      />
    );
  return (
    <EmptyState
      headingLevel={2}
      icon={<Icon name={state === "arch" ? "archive" : "workflow"} size={22} />}
      title={`No sequence ${STATES[state].many}`}
      description={STATES[state].none}
      data-sq-none={state}
    />
  );
}

export function Listed({ K, beside }: { K: App; beside: Seq | undefined }) {
  const [typed, setTyped] = useState(""),
    { Q } = SEQ,
    q = typed.trim().toLowerCase(),
    all = SEQ.rows(K),
    rows = all.filter(s => `${s.name} ${forWhom(K, s)} ${SEQ.stateOf(s).st}`.toLowerCase().includes(q)),
    { many } = STATES[Q.state],
    sum = (of: (s: Seq) => number) => all.reduce((a, s) => a + of(s), 0),
    top = Math.max(0, ...all.flatMap(s => [s.people, s.sent])),
    usual = sum(s => SEQ.replied(s)) / Math.max(1, sum(SEQ.reached)),
    waiting = Q.state === "all" ? all.filter(s => s.state === "active" && SEQ.waitsFor(s)).length : 0;
  return (
    <Beside className="o01sq" side={beside ? <Panel K={K} s={beside} /> : null}>
      <Head
        title={`${all.length || "No"} sequence${all.length === 1 ? "" : "s"} ${many}`}
        said={waiting ? `${waiting} waiting to send` : null}
      >
        <SegmentedControl label="State" value={Q.state} onChange={v => SEQ.pickState(K, v)}>
          {Object.entries(STATES).map(([k, { tab }]) => (
            <SegmentedControlItem key={k} value={k} label={`${tab} ${SEQ.listed(k).length}`} data-sq-tf={k} />
          ))}
        </SegmentedControl>
        <SegmentedControl label="Whose sequences" value={Q.scope} onChange={v => SEQ.pickScope(K, v)}>
          {Object.entries(SCOPES).map(([k, label]) => (
            <SegmentedControlItem key={k} value={k} label={label} data-sq-scope={k} />
          ))}
        </SegmentedControl>
        <div className="o01sq-find ms-end">
          <TextInput
            label="Search the sequences"
            isLabelHidden
            placeholder="Find a sequence"
            startIcon={<Icon name="search" />}
            hasClear
            value={typed}
            onChange={setTyped}
            data-sq-q=""
          />
        </div>
      </Head>
      <div className="ms-page">
        <Overview K={K} />
        {rows.length ? (
          <table className="ms-table o01sq-list">
            <thead>
              <tr>
                <th>Sequence</th>
                <th className="c-steps">Steps</th>
                <th className="r c-ppl">People</th>
                <th className="r c-sent">Sent</th>
                <th className="c-pace">Sent this week</th>
                <th className="r c-rep">{APPWORDS.stage(3)}</th>
                <th className="c-rate">Reply rate</th>
                <th className="c-own">Owners</th>
                <th className="c-state">State</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(s => (
                <Row key={s.id} K={K} s={s} top={top} usual={usual} />
              ))}
            </tbody>
          </table>
        ) : (
          <None K={K} q={typed.trim()} clear={() => setTyped("")} />
        )}
      </div>
    </Beside>
  );
}
