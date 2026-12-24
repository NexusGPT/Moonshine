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
import { O01NEEDLIST as need } from "../screen-need.ts";
import { APPBRAND, APPWORDS } from "../words.ts";

type Of = { K: App; X: Needs; n: Need };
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

/** its closing date: amber in the last ten days and once it has passed, quiet on a closed need */
function Closing({ n }: { n: Need }) {
  const d = need.shut(n) ? null : daysLeft(n.closes),
    day = dayOf(n),
    text = !day
      ? "No closing date"
      : d == null
        ? day
        : d < 0
          ? `Was due ${day}`
          : `${day} · ${closesIn(d).toLowerCase()}`;
  return (
    <span className={d != null && d <= 10 ? "w" : ""} data-tip="Closing date">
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

function NeedCard({ K, X, n, teams }: Of & { teams: boolean }) {
  const c = need.counts(n),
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
        <NeedState n={n} />
        <Actions K={K} X={X} n={n} />
      </header>
      <div className="o01nl-six">
        {STEPS.map((s, i) => (
          <span key={s}>
            <small>{s}</small>
            <b className={c[i] ? "" : "z"}>{c[i]}</b>
          </span>
        ))}
      </div>
      <Ribbon
        layers={[{ col: shut || n.state === "paused" ? "#aab2bd" : "var(--c0)", v: c }]}
        look={{ h: 40, min: 5, pad: 0.09, solid: true, cls: "mini" }}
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
        <span>
          <Icon name={need.fromCrm(n) ? "database" : "pen-line"} />
          {need.fromCrm(n) ? "Synced from the CRM" : `Made in ${APPBRAND.name}`}
        </span>
        {crm && !shut ? <span data-tip="The CRM request of this need">{crm}</span> : null}
        <Closing n={n} />
      </footer>
    </Card>
  );
}

export const Cards = ({ K, X, ns }: { K: App; X: Needs; ns: Need[] }) => {
  /* a card names its team only when the list holds more than one */
  const teams = new Set(ns.map(n => n.team)).size > 1;
  return (
    <div className="o01nl-cards">
      {ns.map(n => (
        <NeedCard key={X.needs.indexOf(n)} K={K} X={X} n={n} teams={teams} />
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
  const on = new Set(list.ticked(X));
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
            <th className="c-more">Client's team</th>
            <th className="c-own">Members</th>
            {STEPS.map((s, i) => (
              <th key={s} className={`r c-${i}`}>
                {s}
              </th>
            ))}
            <th className="c-day">Closes</th>
            <th>Status</th>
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
                      <small>{n.client}</small>
                    </span>
                  </span>
                </td>
                <td className="c-more">{n.clientTeam}</td>
                <td className="c-own">
                  <Faces who={need.owners(n)} size={20} />
                </td>
                {c.map((v, j) => (
                  <td key={STEPS[j]} className={`r num c-${j} ${v ? "" : "z"}`}>
                    {v}
                  </td>
                ))}
                <td className={`c-day ${n.closes ? "" : "z"}`}>{dayOf(n) || "No date"}</td>
                <td>
                  <NeedState n={n} />
                </td>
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
