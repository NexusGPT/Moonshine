/* The Activity tab: everything that happened with the client, what is to come first, then month by month. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { List } from "@astryxdesign/core/List";
import { Title } from "../../_kit/react/page.tsx";
import { O01COPY } from "../copy.ts";
import { month } from "./days.ts";
import { Q, again, useKept } from "./page.ts";
import { Find, Folded, LineItem, Which } from "./parts.tsx";
import { openInbox } from "./record.ts";
import { KINDS, holds, timeline, type Line } from "./timeline.ts";
import type { Visit } from "./types.ts";

export function Activity({ v }: { v: Visit }) {
  const [kind, setKind] = useKept("lines", "all"),
    [word, setWord] = useKept("lines-word"),
    [reading, setReading] = useState(false),
    all = timeline(v, Q.more),
    rows = all.filter(l => (kind === "all" || l.kind === kind) && holds(l, word)),
    up = rows.filter(l => l.up),
    past = rows.filter(l => !l.up),
    months = [...new Set(past.map(l => l.at.slice(0, 7)))],
    { activity } = v.rec,
    have = new Set([...activity.rows, ...Q.more.actions].map(a => a.id)).size,
    line = (l: Line) => <LineItem key={l.key} l={l} onClick={l.talk && (() => openInbox(v, l.talk?.need))} />,
    older = async () => {
      setReading(true);
      const a: { rows?: typeof activity.rows } | null = await O01COPY.activity(v.rec.client.id, have);
      Q.more.actions.push(...(a?.rows ?? []));
      setReading(false);
      again();
    };
  return (
    <div className="cl-stack">
      {all.length ? (
        <div className="cl-tools">
          <Which
            label="Which activity"
            value={kind}
            onChange={setKind}
            list={[
              { id: "all", label: "All", n: all.length },
              ...Object.entries(KINDS).map(([id, label]) => ({ id, label, n: all.filter(l => l.kind === id).length }))
            ]}
          />
          <Find label="Find in the activity" value={word} onChange={setWord} />
        </div>
      ) : null}
      {up.length ? (
        <section data-cl-month="up">
          <Title said={up.length}>Upcoming</Title>
          <Folded whole first={up.filter(l => !l.talk).length + 3}>
            {up.map(line)}
          </Folded>
        </section>
      ) : null}
      {months.map(k => {
        const lines = past.filter(l => l.at.slice(0, 7) === k);
        return (
          <section key={k} data-cl-month={k}>
            <Title said={lines.length}>{k ? month(k) : "No date"}</Title>
            <List className="cl-whole">{lines.map(line)}</List>
          </section>
        );
      })}
      {rows.length ? null : <p className="z">{all.length ? "Nothing matches." : "No activity for this client yet."}</p>}
      {have < activity.total ? (
        <p className="cl-foot">
          <small>
            {have} of {activity.total} actions of the CRM
          </small>
          <Button
            size="sm"
            variant="secondary"
            label="Load older"
            isLoading={reading}
            data-cl-older=""
            onClick={older}
          />
        </p>
      ) : null}
    </div>
  );
}
