/* How a line of the Clients table reads: the name, each column and the card of a phone. */
import type { App } from "../../../../src/screen-types.ts";
import { Face, Icon, Press } from "../../_kit/react/kit.tsx";
import { agoDays, short } from "../client/days.ts";
import { Level, Mark } from "../client/parts.tsx";
import { Logo } from "../need-parts.tsx";
import { O01NEED } from "../screen-need.ts";
import { None, Pill, Text, Two } from "../table/cells.tsx";
import type { Col } from "../table/model.ts";
import type { Draw } from "../table/table.tsx";
import { APPBRAND } from "../words.ts";
import { crmOnly, needsHere, open, share, since, typeOf, type ClientLine } from "./list.ts";

const about = (r: ClientLine) => [r.sector, r.town].filter(Boolean).join(" · ");
export const Name = ({ K, r }: { K: App; r: ClientLine }) => (
  <span className="ms-twho">
    <Mark K={K} name={r.name} id={r.id} domain={r.logo ? r.domain : ""} size="sm" />
    <span>
      <Press label={r.name} className="ms-open" data-tip={r.name} onClick={() => open(r.id)} />
      <small>{about(r)}</small>
    </span>
    {r.removedAt ? (
      <span data-tip={`Removed from the CRM on ${short(r.removedAt)}`}>
        <Pill tone="mute" icon="archive" label="Gone from the CRM" />
      </span>
    ) : null}
  </span>
);

/** the newest need of the app and how many more; else how many requests wait in the CRM */
export function OpenNeeds({ K, r }: { K: App; r: ClientLine }) {
  const [n, ...others] = needsHere(r),
    only = crmOnly(r),
    more = [...others.map(x => x.need), ...(only ? [`${only} in the CRM only`] : [])];
  if (n)
    return (
      <span className="ms-ic">
        <Logo K={K} n={n} size="xs" />
        <span title={n.need}>{n.need}</span>
        <small className="num" data-tip="People in this need">
          {O01NEED.count(n)}
        </small>
        {more.length ? (
          <small className="num" data-tip={more.join(", ")}>
            +{others.length + only}
          </small>
        ) : null}
      </span>
    );
  if (!only) return <None said="No open need" />;
  return (
    <span className="ms-ic" data-tip={`In the CRM, not a need in ${APPBRAND.name} yet`}>
      <Icon name="database" />
      <span>{only} in the CRM only</span>
    </span>
  );
}

function Last({ r }: { r: ClientLine }) {
  const days = since(r);
  return (
    <span className={days == null ? "z" : days >= 28 ? "w" : ""}>
      <Two
        a={agoDays(days)}
        b={days == null ? undefined : [typeOf(r), short(r.lastContact)].filter(Boolean).join(" · ")}
      />
    </span>
  );
}

function cell(K: App, c: Col<ClientLine>, r: ClientLine) {
  switch (c.id) {
    case "rel":
      return <Level of={r.relationship} />;
    case "openreq":
      return <OpenNeeds K={K} r={r} />;
    case "last":
      return <Last r={r} />;
    case "acc":
      return r.sent ? (
        <span className="num">
          {share(r)}%{" "}
          <small>
            {r.accepted ?? 0} of {r.sent}
          </small>
        </span>
      ) : (
        <None said="No proposal yet" />
      );
    case "owner":
      return r.owner?.name ? (
        <span className="ms-ic">
          <Face who={{ n: r.owner.name, i: "" }} />
          <span>{r.owner.name}</span>
        </span>
      ) : (
        <None said="Not assigned" />
      );
  }
  const v = [c.v(r)].flat().join(", ");
  return c.t === "num" ? <span className={`num ${v === "0" ? "z" : ""}`}>{v}</span> : <Text>{v}</Text>;
}

export const drawClients = (K: App): Draw<ClientLine> => ({
  name: r => <Name K={K} r={r} />,
  cell: (c, r) => cell(K, c, r)
});
export const ClientCard = ({ K, r }: { K: App; r: ClientLine }) => (
  <div className="ms-tcard">
    <Name K={K} r={r} />
    <span />
    <span className="cls-line wide">
      <Level of={r.relationship} />
      <OpenNeeds K={K} r={r} />
      {since(r) == null ? null : <small>Last contact {agoDays(since(r)).toLowerCase()}</small>}
    </span>
  </div>
);
