/* The Needs tab: the open needs of the client and the past ones, each with how far its proposals came. */
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { O01NEED } from "../screen-need.ts";
import { APPBRAND } from "../words.ts";
import { STEPS, needLines, pastSaid, reached, type NeedLine } from "./needs.ts";
import { newNeed, openNeed, startFrom } from "./page.ts";
import { LineState } from "./parts.tsx";
import type { Visit } from "./types.ts";

function Act({ v, l }: { v: Visit; l: NeedLine }) {
  const { need, request } = l,
    review = need && l.open ? O01NEED.review(need) : 0;
  if (need)
    return (
      <>
        {review ? <small className="cl-new">{review} to review</small> : null}
        <Button size="sm" variant="secondary" label="Open" data-cl-open="" onClick={() => openNeed(v, need)} />
      </>
    );
  if (request && l.open)
    return (
      <Button
        size="sm"
        variant="secondary"
        label="Create the need"
        data-cl2-create={request.id}
        onClick={() => startFrom(v, request)}
      />
    );
  return null;
}

function Table({ v, lines, label }: { v: Visit; lines: NeedLine[]; label: string }) {
  return (
    <table className="ms-table cl-table" aria-label={label}>
      <thead>
        <tr>
          <th>Need</th>
          {STEPS.map(s => (
            <th key={s} className="r">
              {s}
            </th>
          ))}
          <th>State</th>
          <th aria-label="What to do" />
        </tr>
      </thead>
      <tbody>
        {lines.map(l => (
          <tr key={l.key} data-cl-need={l.title}>
            <td>
              <span className="ms-who">
                <span>
                  <b>{l.title}</b>
                  <small>{[l.team, l.said].filter(Boolean).join(" · ")}</small>
                </span>
              </span>
            </td>
            {reached(l.request?.byOutcome).map((n, i) => (
              <td key={STEPS[i]} className={`r num ${n ? "" : "z"}`} data-l={STEPS[i]}>
                {n}
              </td>
            ))}
            <td className="cl-state">
              <LineState l={l} />
            </td>
            <td className="r cl-act">
              <Act v={v} l={l} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Needs({ v }: { v: Visit }) {
  const lines = needLines(v),
    open = lines.filter(l => l.open),
    past = lines.filter(l => !l.open);
  if (!lines.length)
    return (
      <EmptyState
        icon={<Icon name="briefcase" size={22} />}
        title="No need yet"
        description={`Neither the CRM nor ${APPBRAND.name} holds a need for ${v.name}.`}
        actions={
          <Button
            size="sm"
            variant="secondary"
            label="New need"
            icon={<Icon name="plus" />}
            data-cl2-newneed=""
            onClick={() => newNeed(v.name)}
          />
        }
      />
    );
  return (
    <div className="cl-stack">
      <section data-cl-needs="open">
        <Title said={open.length}>Open needs</Title>
        {open.length ? <Table v={v} lines={open} label="Open needs" /> : <p className="z">No open need.</p>}
      </section>
      {past.length ? (
        <section data-cl-needs="past">
          <Title said={pastSaid(lines)}>Past needs</Title>
          <Table v={v} lines={past} label="Past needs" />
        </section>
      ) : null}
    </div>
  );
}
