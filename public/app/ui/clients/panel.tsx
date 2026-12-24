/* The client beside the list: how the work with it stands, its open needs, who to talk to and what happened last. */
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import type { ReactNode } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Side, Walk } from "../../_kit/react/side.tsx";
import { agoDays, short } from "../client/days.ts";
import { needLines } from "../client/needs.ts";
import { ContactFace, Decides, Level, LineItem, LineState, Mark, roleOf } from "../client/parts.tsx";
import { docOf, nameOf, visitOf } from "../client/record.ts";
import { copy } from "../client/sync.ts";
import { timeline } from "../client/timeline.ts";
import type { ClientFound } from "../client/types.ts";
import { ago } from "../people/said.ts";
import { O01NEED } from "../screen-need.ts";
import { plural } from "../words.ts";
import { S, newNeed, open, order, readRecord, share, since, walk, type ClientLine } from "./list.ts";

/** the page of the client; its tab when one is named */
const go = (K: App, r: ClientLine, tab = "") =>
  K.go("o01-client", null, `client=${encodeURIComponent(r.name)}${tab ? `&tab=${tab}` : ""}`);

const Part = (props: { title: string; said: string; all?: () => void; none: string; children: ReactNode[] }) => (
  <section>
    <Title
      said={props.said}
      end={props.all ? <Button size="sm" variant="ghost" label="Open all" onClick={props.all} /> : null}
    >
      {props.title}
    </Title>
    {props.children.length ? <List>{props.children}</List> : <p className="z">{props.none}</p>}
  </section>
);

function Record({ K, r, rec }: { K: App; r: ClientLine; rec: ClientFound }) {
  const v = visitOf(K, rec),
    needs = needLines(v).filter(l => l.open),
    contacts = rec.contacts.filter(c => !c.removedAt),
    { decides } = docOf(rec.client.id),
    lines = timeline(v),
    past = lines.filter(l => !l.up);
  return (
    <>
      <Part
        title="Needs"
        said={`${needs.length} open`}
        none="No open need"
        all={rec.needs.length ? () => go(K, r, "needs") : undefined}
      >
        {needs.slice(0, 4).map(l => {
          const { need } = l,
            people = need ? O01NEED.count(need) : 0;
          return (
            <ListItem
              key={l.key}
              data-cls-need={need ? v.X.needs.indexOf(need) : undefined}
              startContent={<Icon name={need ? "briefcase" : "database"} />}
              label={l.title}
              description={
                [l.team, need ? plural(people, "person", "people") : l.said].filter(Boolean).join(" · ") || undefined
              }
              endContent={<LineState l={l} />}
              onClick={need ? () => O01NEED.open(v.X.needs.indexOf(need)) : undefined}
            />
          );
        })}
      </Part>
      <Part
        title="Contacts"
        said={String(contacts.length)}
        none="No contact in the CRM"
        all={contacts.length > 3 ? () => go(K, r, "contacts") : undefined}
      >
        {contacts.slice(0, 3).map(c => (
          <ListItem
            key={c.id}
            startContent={<ContactFace of={c} />}
            label={nameOf(c)}
            description={roleOf(c) || "No role stated"}
            endContent={decides[c.id] ? <Decides /> : <small>{short(c.lastContact)}</small>}
          />
        ))}
      </Part>
      <Part
        title="Latest activity"
        said={String(lines.length)}
        none="No activity in the CRM yet"
        all={lines.length ? () => go(K, r, "activity") : undefined}
      >
        {past.slice(0, 3).map(l => (
          <LineItem key={l.key} l={l} />
        ))}
      </Part>
    </>
  );
}

export function ClientPanel({ K, r }: { K: App; r: ClientLine }) {
  const rec = S.records.get(r.id),
    ids = order(),
    accepted = share(r);
  return (
    <Side
      className="cls-side"
      label={r.name}
      mark={<Mark K={K} name={r.name} id={r.id} domain={r.logo ? r.domain : ""} size="" />}
      title={r.name}
      sub={[r.sector, r.town].filter(Boolean).join(" · ")}
      onClose={() => open(null)}
      bar={
        <>
          <small>{copy.st?.syncedAt ? `Synced with the CRM ${ago(copy.st.syncedAt)}` : "From the CRM"}</small>
          <Walk at={ids.indexOf(r.id)} of={ids.length} by={walk} />
        </>
      }
      footer={
        <>
          <Button
            variant="secondary"
            label="New need"
            icon={<Icon name="plus" />}
            data-cls-newneed={r.name}
            onClick={() => newNeed(r.name)}
          />
          <Button variant="primary" label="Open the page" data-cls-page="" onClick={() => go(K, r)} />
        </>
      }
    >
      <MetadataList columns="single" label={{ position: "start", width: 104 }}>
        <MetadataListItem label="Relationship">
          <Level of={r.relationship} />
        </MetadataListItem>
        <MetadataListItem label="Accepted">
          {accepted == null ? "No proposal yet" : `${accepted}%, ${r.accepted ?? 0} of ${r.sent} sent`}
        </MetadataListItem>
        <MetadataListItem label="Last contact">{agoDays(since(r))}</MetadataListItem>
        <MetadataListItem label="Placed now">{r.placedNow ?? 0}</MetadataListItem>
        <MetadataListItem label="Owner">{r.owner?.name || "Not assigned"}</MetadataListItem>
      </MetadataList>
      {!rec ? (
        <div className="cls-wait" role="status" aria-label="Reading the client">
          {[0, 1, 2, 3].map(i => (
            <Skeleton key={i} index={i} height={36} />
          ))}
        </div>
      ) : rec.client ? (
        <Record K={K} r={r} rec={rec} />
      ) : (
        <Banner
          status="warning"
          title="This client could not be read"
          description={rec.reason}
          endContent={<Button size="sm" variant="secondary" label="Try again" onClick={() => readRecord(r.id, true)} />}
        />
      )}
    </Side>
  );
}
