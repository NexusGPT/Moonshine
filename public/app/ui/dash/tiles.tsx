/* The parts of the dashboard under its painting: the funnel, the clients, the needs by state, where people stand, this week. */
import type { ReactNode } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { Count } from "../../_kit/react/kit.tsx";
import { plus } from "../../_kit/react/page.tsx";
import { Logo, Ribbon } from "../need-parts.tsx";
import { DASH, fourLayers } from "../screen-dash.ts";
import { lags, size } from "../needs/angles.ts";
import { Weeks } from "../pace.tsx";
import { APPSERVICE } from "../words.ts";
import { Bar, Figure, Num, Row, people } from "./parts.tsx";

const percent = (v: number) => `${Math.round(v * 100)}%`;
type Of = { K: App; X: Needs };

export const Head = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="o01ds-h">
    <Heading level={2}>{title}</Heading>
    {children}
  </div>
);

export function Funnel({ K, X }: Of) {
  const p = DASH.per(),
    { split, run } = DASH.D,
    c = DASH.sumOf(X.needs, p),
    crm = DASH.crmOf(X.needs, p);
  const layers =
    split === "client"
      ? fourLayers(DASH.byClient(X).map(x => ({ name: x.name, v: DASH.sumOf(x.needs, p) })))
      : [
          { name: APPSERVICE.searchHead, v: c.map((v, i) => v - crm[i]) },
          { name: "CRM", v: crm }
        ];
  return (
    <section className="o01ds-fun">
      <Head title="Team funnel">
        <span className="o01ds-leg">
          {layers.map((l, i) => (
            <span key={l.name}>
              <i style={{ background: DASH.PAL[i] }} />
              {l.name} <b className="num">{l.v[0]}</b>
            </span>
          ))}
        </span>
        <SegmentedControl label="Split the funnel by" size="sm" value={split} onChange={s => DASH.split(K, s)}>
          <SegmentedControlItem value="client" label="Client" data-s-split="client" />
          <SegmentedControlItem value="source" label="Source" data-s-split="source" />
        </SegmentedControl>
      </Head>
      <div className="ms-six">
        <Ribbon layers={layers.map(({ v }, i) => ({ col: DASH.PAL[i], v }))} look={{ h: 190, pad: 0.1 }} />
        {DASH.STEPS.map((step, i) => (
          <Figure
            key={step}
            K={K}
            k="step"
            a={i}
            label={`${step}: ${people(c[i])}`}
            className="ms-step"
            style={{ "--v": c[0] ? Math.min(1, c[i] / c[0]) : 0 }}
          >
            <span>{step}</span>
            <Count n={c[i]} run={run} />
            <small>
              {i && c[i - 1]
                ? `${Math.round((100 * c[i]) / c[i - 1])}% of ${DASH.STEPS[i - 1].toLowerCase()}`
                : "\u00a0"}
            </small>
          </Figure>
        ))}
      </div>
    </section>
  );
}

export function Clients({ K, X }: Of) {
  const all = DASH.sumOf(X.needs, DASH.per()),
    usual = all[0] ? all[1] / all[0] : null,
    of = DASH.byClient(X).map(x => ({ ...x, c: DASH.sumOf(x.needs, DASH.per()) })),
    top = Math.max(0, ...of.map(x => x.c[0]));
  return (
    <section>
      <Head title="Clients" />
      <table>
        <thead>
          <tr>
            <th>Client</th>
            <th className="c-bar">At each step</th>
            <th className="r c-n" data-tip="People sent to the client">
              {DASH.SHORT[5]}
            </th>
          </tr>
        </thead>
        <tbody>
          {of.map(({ c, ...x }, j) => {
            const share = c[0] ? c[1] / c[0] : null,
              low = lags(share, usual, c[0]);
            return (
              <Row
                key={x.name}
                K={K}
                k="client"
                a={j}
                className="o01ds-cr"
                label={x.name}
                name={
                  <span className="who">
                    <Logo K={K} n={x.needs[0]} size="sm" />
                    <span className="who two">
                      <b title={x.name}>{x.name}</b>
                      <small
                        className={low ? "w" : ""}
                        data-tip={
                          usual == null ? null : `${low ? "Low: these" : "These"} clients together: ${percent(usual)}`
                        }
                      >
                        {c[1]} of {c[0]} selected{share == null ? "" : `, ${percent(share)}`}
                      </small>
                    </span>
                  </span>
                }
              >
                <td className="c-bar">
                  <Bar parts={DASH.now(c)} label={`${x.name}: people at each step`} size={size(c[0], top)} />
                </td>
                <Num v={c[5]} />
              </Row>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function States({ K, X }: Of) {
  const paused = X.needs.filter(n => n.state === "paused").length,
    active = X.needs.length - paused,
    soon = DASH.closingSoon(X.needs).length,
    late = DASH.pastClosing(X.needs).length,
    line = (a: string, label: string, n: number, warn = false) => (
      <Figure
        K={K}
        k="state"
        a={a}
        label={`${label}: ${n}`}
        className={`o01ds-state ${n ? "" : "z"} ${warn && n ? "w" : ""}`}
      >
        <span>{label}</span>
        <b className="num">{n}</b>
      </Figure>
    );
  return (
    <section>
      <Head title="Needs by state" />
      <div className="o01ds-line">
        <Figure K={K} k="state" a="all" label={`${plus(X.needs.length, "need")} open`} className="o01ds-big">
          <Count n={X.needs.length} run={DASH.D.run} /> <small>open</small>
        </Figure>
        <span className="o01ds-bar" role="img" aria-label={`${active} searching or open, ${paused} paused`}>
          {active ? <i style={{ flexGrow: active, background: "var(--c0)" }} /> : null}
          {paused ? <i style={{ flexGrow: paused, background: "var(--c3)" }} /> : null}
        </span>
      </div>
      <div className="o01ds-states">
        {line("run", "Active", active)}
        {line("late", "Overdue", late, true)}
        {line("paused", "Paused", paused)}
        {line("soon", "Closes within 10 days", soon, true)}
        {line("closed", "Closed", DASH.D.closed)}
      </div>
    </section>
  );
}

/** the six steps in small, each a button to its people */
const Six = ({ K, k, v, dot = false }: { K: App; k: string; v: number[]; dot?: boolean }) => (
  <div className="o01ds-sm">
    {v.map((n, i) => (
      <Figure key={DASH.STEPS[i]} K={K} k={k} a={i} label={`${DASH.STEPS[i]}: ${people(n)}`} className="">
        <b className={`num ${n ? "" : "z"}`}>{n}</b>
        <small>
          {dot ? <i style={{ background: DASH.SCOL[i] }} /> : null}
          {DASH.SHORT[i]}
        </small>
      </Figure>
    ))}
  </div>
);

export function Stand({ K, X }: Of) {
  const now = DASH.now(DASH.sumOf(X.needs, DASH.per()));
  return (
    <section>
      <Head title="Where people stand">
        <small data-tip="Each person once, at the step reached now; the funnel counts everyone who reached a step">
          now
        </small>
      </Head>
      <Bar parts={now} label="People at each step" />
      <Six K={K} k="stage" v={now} dot />
    </section>
  );
}

export function Week({ K, X }: Of) {
  const v = DASH.sumOf(X.needs, "week"),
    by = DASH.weeks(X.needs);
  return (
    <section>
      <Head title="People added">{by.some(n => n) ? null : <small>nobody in the last eight weeks</small>}</Head>
      <Weeks by={by} what="People added" />
      {v[0] ? <Six K={K} k="week" v={v} /> : null}
    </section>
  );
}
