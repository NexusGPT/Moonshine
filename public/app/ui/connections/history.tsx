/* Beside the connectors: the hourly checks of an own account over seven days, and what happened, the newest first. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Title, plus } from "../../_kit/react/page.tsx";
import { CONN, type Card } from "../screen-connections.ts";
import { checkedCards, events, hours } from "./history.ts";

const { N, keyOf, nameOf, when } = CONN;

function Checks({ list }: { list: Card[] }) {
  const [of, setOf] = useState(""),
    c = list.find(x => keyOf(x) === of) || list[0];
  if (!c) return null;
  const days = hours(c),
    all = days.flatMap(d => d.cells),
    bad = all.filter(x => x === "bad").length;
  return (
    <div className="o01cx-checks" data-cx-heat={keyOf(c)}>
      {list.length > 1 ? (
        <SegmentedControl size="sm" label="Whose hourly checks" value={keyOf(c)} onChange={setOf}>
          {list.map(x => (
            <SegmentedControlItem key={keyOf(x)} value={keyOf(x)} label={nameOf(x)} />
          ))}
        </SegmentedControl>
      ) : null}
      <small>
        {nameOf(c)}, checked each hour: {all.filter(x => x === "good").length} passed
        {bad ? <b className="w">, {plus(bad, "stop")}</b> : null}
      </small>
      {days.map(d => (
        <div key={d.day}>
          <small>{d.day}</small>
          {d.cells.map((x, h) => (
            <i
              // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its hour
              key={h}
              className={x}
              data-tip={`${d.day}, ${String(h).padStart(2, "0")}:00: ${x === "good" ? "passed" : x ? "stopped" : "not checked"}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

const FIRST = 12;
export function History() {
  const cards = CONN.cards(),
    list = events(cards),
    [all, setAll] = useState(false);
  return (
    <section id="o01cx-history" tabIndex={-1} aria-label="History">
      <Title>History</Title>
      <Checks list={checkedCards(cards)} />
      {list.length ? null : <small>No test yet. Test all runs one test per connector.</small>}
      {(all ? list : list.slice(0, FIRST)).map(e => {
        const k = `${e.at} ${e.what}`;
        return (
          <Collapsible
            key={k}
            className="o01cx-line"
            isOpen={N.event === k}
            onOpenChange={on => {
              N.event = on ? k : null;
              CONN.redraw();
            }}
            trigger={
              <span className="o01cx-event" data-cx-ev="">
                <time>{when(e.at)}</time>
                <span>{e.what}</span>
              </span>
            }
          >
            {N.event === k ? <p data-cx-ev-open="">{e.more}</p> : null}
          </Collapsible>
        );
      })}
      {list.length > FIRST ? (
        <Button
          size="sm"
          variant="ghost"
          label={all ? "Show fewer" : `Show ${list.length - FIRST} more`}
          onClick={() => setAll(!all)}
        />
      ) : null}
    </section>
  );
}
