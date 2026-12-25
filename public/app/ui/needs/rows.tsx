/* One need in the list: as a card with its funnel, or as a line of the table that can be ticked. */
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Heading } from "@astryxdesign/core/Heading";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import type { App, Need, Needs } from "../../../../src/screen-types.ts";
import { Faces, Icon } from "../../_kit/react/kit.tsx";
import { closesIn, dayFull, daysLeft } from "../need-dates.ts";
import { Logo, NeedState, Ribbon } from "../need-parts.tsx";
import * as list from "../needs-list.ts";
import { O01NEED, O01NEEDLIST as need } from "../screen-need.ts";
import { lags, pace, shares, size } from "./angles.ts";
import { APPWORDS } from "../words.ts";

type Of = { K: App; X: Needs; n: Need };
/** what the needs shown are together: every need is held against it */
type All = { top: number; usual: (number | null)[] };
const allOf = (ns: Need[]): All => {
  const each = ns.map(need.counts);
  return { top: Math.max(1, ...each.flat()), usual: shares(STEPS.map((_, i) => each.reduce((a, c) => a + c[i], 0))) };
};
const percent = (v: number) => `${Math.round(v * 100)}%`;

/** the people added in each of the last eight weeks, and which way it goes */
function Pace({ n, brief }: { n: Need; brief?: boolean }) {
  const by = list.weeksOf(n),
    p = pace(by),
    top = Math.max(...by);
  if (!p) return null;
  return (
    <span className="o01nl-pace" data-tip={`${p.said}. People added in each of the last ${by.length} weeks`}>
      <span className="wks" aria-hidden="true">
        {by.map((v, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: always the same eight weeks, in this order
          <i key={i} style={{ "--v": v / top }} />
        ))}
      </span>
      <Icon name={p.icon} />
      {brief ? <span className={`num ${p.now ? "" : "z"}`}>{p.now}</span> : p.said}
    </span>
  );
}
const STEPS = APPWORDS.stages.map((_, i) => APPWORDS.short(i));

/** the three dots of a need */
function Actions({ K, X, n }: Of) {
  const paused = n.state === "paused";
  return (
    <MoreMenu
      className="o01nl-dots"
      size="sm"
      alignment="end"
      label={`Actions on ${n.need}`}
      icon={<Icon name="ellipsis" />}
      items={[
        { label: "Open the need", icon: <Icon name="external-link" />, onClick: () => list.openNeed(K, X, n) },
        ...(need.shut(n)
          ? [{ label: "Reopen", icon: <Icon name="rotate-ccw" />, onClick: () => need.reopen(K, [n]) }]
          : [
              {
                label: paused ? "Resume the searches" : "Pause the searches",
                icon: <Icon name={paused ? "play" : "pause"} />,
                onClick: () => need.pause(K, [n], !paused)
              },
              { type: "divider" as const },
              {
                label: "Close the need…",
                icon: <Icon name="circle-check" />,
                onClick: () => need.close(K, [n], document.activeElement)
              }
            ])
      ]}
    />
  );
}

/** its closing day in words, also when it is stored as "2027-03-31" */
const dayOf = (n: Need) => dayFull(n.closes) || n.closes || "";

/** amber in the last ten days and once the day has passed, quiet on a closed need */
const dayLeft = (n: Need) => (need.shut(n) ? null : daysLeft(n.closes));
const soon = (d: number | null) => (d != null && d <= 10 ? "w" : "");

/** its closing date, when it has one */
function Closing({ n }: { n: Need }) {
  const d = dayLeft(n),
    day = dayOf(n);
  if (!day) return null;
  const text = d == null ? day : d < 0 ? `Was due ${day}` : `${day} · ${closesIn(d).toLowerCase()}`;
  return (
    <span className={soon(d)} data-tip="Closing date">
      <Icon name="calendar" />
      {text}
    </span>
  );
}

function Runs({ n }: { n: Need }) {
  const k = need.searches(n),
    paused = n.state === "paused",
    ran = need.lastRun(n),
    text = need.shut(n)
      ? `Searches stopped ${need.stopped(n)}`
      : ran
        ? `${paused ? "Paused, last run" : "Last run"} ${ran}`
        : "";
  return (
    <>
      <span>
        <Icon name="search" />
        {k ? `${k} search${k === 1 ? "" : "es"}` : "No search yet"}
      </span>
      {text ? (
        <span>
          <Icon name={paused ? "pause" : "clock"} />
          {text}
        </span>
      ) : null}
    </>
  );
}

/** how many went on from the step before; amber when that is far under what these needs usually do */
function Went({ on, usual, of, step }: { on: number | null; usual: number | null; of: number; step: number }) {
  if (on == null || usual == null) return null;
  const low = lags(on, usual, of);
  if (!on && !low) return null; /* the 0 beside it says it */
  return (
    <small
      className={low ? "w" : ""}
      data-tip={`${percent(on)} of ${APPWORDS.short(step - 1).toLowerCase()}. ${low ? "Low: these" : "These"} needs together do ${percent(usual)}`}
    >
      {percent(on)}
    </small>
  );
}

function NeedCard({ K, X, n, teams, all }: Of & { teams: boolean; all: All }) {
  const c = need.counts(n),
    went = shares(c),
    shut = need.shut(n),
    fresh = shut ? 0 : need.review(n),
    crm = need.crmFacts(n);
  return (
    /* the whole card takes the click, its name takes the keyboard */
    <Card className="o01nl-card" data-s-need={String(X.needs.indexOf(n))} onClick={() => list.openNeed(K, X, n)}>
      <header>
        <Logo K={K} n={n} size="lg" />
        <div className="who">
          <Heading level={2}>
            <Button variant="ghost" className="ms-open" label={n.need} />
          </Heading>
          <small>
            <b>{n.client}</b>
            {n.clientTeam ? ` · ${n.clientTeam}` : ""}
          </small>
        </div>
        <NeedState n={n} quiet />
        <Actions K={K} X={X} n={n} />
      </header>
      <div className="o01nl-six">
        {STEPS.map((s, i) => (
          <span key={s}>
            <small>{s}</small>
            <span>
              <b className={c[i] ? "" : "z"}>{c[i]}</b>{" "}
              <Went on={went[i]} usual={all.usual[i]} of={c[i - 1]} step={i} />
            </span>
          </span>
        ))}
      </div>
      <Ribbon
        layers={[{ col: shut || n.state === "paused" ? "#aab2bd" : "var(--c0)", v: c }]}
        look={{ h: 40, min: 5, pad: 0.09, cls: "mini", sizes: c.map(v => size(v, all.top)) }}
      />
      <div className="o01nl-line">
        <Runs n={n} />
        {shut ? (
          <Button
            size="sm"
            variant="secondary"
            label={`Reopen ${n.need}`}
            icon={<Icon name="rotate-ccw" />}
            onClick={e => {
              e.stopPropagation();
              need.reopen(K, [n]);
            }}
          >
            Reopen
          </Button>
        ) : fresh ? (
          <Button
            size="sm"
            variant="secondary"
            label={`Review ${fresh} new in ${n.need}`}
            endContent={<Icon name="arrow-right" />}
          >
            Review {fresh} new
          </Button>
        ) : (
          <small className="z">Nothing new</small>
        )}
      </div>
      <footer className="o01nl-line">
        <Faces who={need.owners(n)} size={24} />
        {n.team && teams ? <span>{n.team} team</span> : null}
        {need.fromCrm(n) ? (
          <span>
            <Icon name="database" />
            From the CRM
          </span>
        ) : null}
        {shut ? null : <Pace n={n} />}
        {crm && !shut ? <span data-tip="The CRM request of this need">{crm}</span> : null}
        <Closing n={n} />
      </footer>
    </Card>
  );
}

export const Cards = ({ K, X, ns }: { K: App; X: Needs; ns: Need[] }) => {
  /* a card names its team only when the list holds more than one */
  const teams = new Set(ns.map(n => n.team)).size > 1,
    all = allOf(ns);
  return (
    <div className="o01nl-cards">
      {ns.map(n => (
        <NeedCard key={X.needs.indexOf(n)} K={K} X={X} n={n} teams={teams} all={all} />
      ))}
    </div>
  );
};

/** what can be done to every ticked need at once */
function Ticked({ K, X }: { K: App; X: Needs }) {
  const ns = list.ticked(X),
    needs = `${ns.length} need${ns.length === 1 ? "" : "s"}`;
  if (!ns.length) return null;
  return (
    <div className="ms-bulk" role="toolbar" aria-label="Ticked needs">
      <b>{needs} ticked</b>
      <span>{ns.map(n => n.need).join(", ")}</span>
      <Button
        size="sm"
        variant="secondary"
        label="Pause the searches"
        icon={<Icon name="pause" />}
        onClick={() => {
          list.untick(K);
          need.pause(K, ns, true);
        }}
      />
      <Button
        size="sm"
        variant="secondary"
        label={`Close ${needs}…`}
        icon={<Icon name="circle-check" />}
        onClick={e => need.close(K, ns, e.currentTarget)}
      />
      <Button size="sm" variant="secondary" label="Clear the ticks" onClick={() => list.untick(K)} />
    </div>
  );
}

export function Table({ K, X, ns, closed }: { K: App; X: Needs; ns: Need[]; closed: boolean }) {
  const on = new Set(list.ticked(X)),
    /* a column nobody has anything in is not drawn */
    states = ns.some(n => need.shut(n) || n.state === "paused" || O01NEED.running(n)),
    dated = ns.some(n => n.closes),
    paces = !closed && ns.some(n => pace(list.weeksOf(n))),
    { top } = allOf(ns);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape on a tick box clears the ticks, as it does on the page
    <div
      onKeyDown={e => {
        if (e.key === "Escape" && on.size && e.target instanceof HTMLInputElement) list.untick(K);
      }}
    >
      {closed ? null : <Ticked K={K} X={X} />}
      <table className="ms-table o01nl-table">
        <thead>
          <tr>
            {closed ? null : (
              <th className="tk">
                <CheckboxInput
                  size="sm"
                  label="Tick every need shown"
                  isLabelHidden
                  value={ns.every(n => on.has(n)) ? true : ns.some(n => on.has(n)) ? "indeterminate" : false}
                  onChange={v => list.tick(K, ns, v)}
                />
              </th>
            )}
            <th className="c-need">Need</th>
            <th className="c-own">Members</th>
            {STEPS.map((s, i) => (
              <th key={s} className={`r c-${i}`}>
                {s}
              </th>
            ))}
            {paces ? <th className="c-pace">Added</th> : null}
            {closed ? null : <th className="r c-new">To review</th>}
            {dated ? <th className="c-day">{closed ? "Closing date" : "Closes"}</th> : null}
            {states ? <th>Status</th> : null}
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {ns.map(n => {
            const c = need.counts(n),
              i = X.needs.indexOf(n);
            return (
              /* the whole row takes the click, its name takes the keyboard */
              <tr
                key={i}
                className={on.has(n) ? "on" : ""}
                data-open=""
                data-s-need={String(i)}
                onClick={() => list.openNeed(K, X, n)}
              >
                {closed ? null : (
                  // biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the box does not open the need
                  <td className="tk" onClick={e => e.stopPropagation()}>
                    <CheckboxInput
                      size="sm"
                      label={`Tick ${n.need}`}
                      isLabelHidden
                      value={on.has(n)}
                      onChange={v => list.tick(K, [n], v)}
                    />
                  </td>
                )}
                <td>
                  <span className="ms-who">
                    <Logo K={K} n={n} size="sm" />
                    <span>
                      <Button variant="ghost" className="ms-open" label={n.need} />
                      <small>{[n.client, n.clientTeam].filter(Boolean).join(" · ")}</small>
                    </span>
                  </span>
                </td>
                <td className="c-own">
                  <Faces who={need.owners(n)} size={20} />
                </td>
                {c.map((v, j) => (
                  <td key={STEPS[j]} className={`r num c-${j} ${v ? "" : "z"}`}>
                    {v}
                    <i className="o01nl-size" style={{ "--v": size(v, top) }} />
                  </td>
                ))}
                {paces ? (
                  <td className="c-pace">
                    <Pace n={n} brief />
                  </td>
                ) : null}
                {closed ? null : (
                  <td className={`r num c-new ${need.review(n) ? "" : "z"}`}>
                    {need.review(n) ? <b>{need.review(n)}</b> : 0}
                  </td>
                )}
                {dated ? <td className={`c-day ${soon(dayLeft(n))}`}>{dayOf(n)}</td> : null}
                {states ? (
                  <td>
                    <NeedState n={n} quiet />
                  </td>
                ) : null}
                <td>
                  <Actions K={K} X={X} n={n} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
