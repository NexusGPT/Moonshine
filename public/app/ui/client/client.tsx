/* The page of one client: the painting with its name, its nine tabs and what the CRM says of it beside them. page.ts holds the state. */
import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { List, ListItem } from "@astryxdesign/core/List";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { Beside, Side, Walk } from "../../_kit/react/side.tsx";
import { CP, byRecord } from "../people/copy.ts";
import { PersonPanel } from "../people/panel.tsx";
import { beside } from "../people/state.ts";
import { Activity } from "./activity.tsx";
import { Candidates } from "./candidates.tsx";
import { Contacts } from "./contacts.tsx";
import { Conversations } from "./conversations.tsx";
import { Importing } from "./copy-age.tsx";
import { Files } from "./files-tab.tsx";
import { needLines } from "./needs.ts";
import { Needs } from "./needs-tab.tsx";
import { Notes, countNotes } from "./notes.tsx";
import { Overview } from "./overview.tsx";
import { Q, TABS, arrive, enter, nameSaid, on, openPerson, pickTab, reload, tabNow, walk, type TabId } from "./page.ts";
import { LineState, Mark } from "./parts.tsx";
import { Rail } from "./rail.tsx";
import { data, docOf, needsOf, talksOf, visitOf } from "./record.ts";
import { Teams } from "./teams.tsx";
import { timeline } from "./timeline.ts";
import type { ClientMissing, Visit } from "./types.ts";
import "../people/people.css";
import "./client.css";

const VIEWS: { [tab in TabId]: (of: { v: Visit }) => React.ReactNode } = {
  overview: Overview,
  activity: Activity,
  conversations: Conversations,
  candidates: Candidates,
  needs: Needs,
  teams: Teams,
  contacts: Contacts,
  notes: Notes,
  files: Files
};
const countsOf = (v: Visit): { [tab in TabId]: number | null } => ({
  overview: null,
  activity: timeline(v, Q.more).length,
  conversations: talksOf(v).length,
  candidates: v.rec.proposals.total,
  needs: needLines(v).length,
  teams: v.rec.teams.length,
  contacts: v.rec.contacts.filter(c => !c.removedAt).length,
  notes: countNotes(v.rec),
  files: docOf(v.rec.client.id).files.length
});

/** a person of Candidates beside the page: the panel of the People page, once their record is read */
function Person({ K, id }: { K: App; id: string }) {
  const { record } = beside,
    line = record?.person ?? CP.byId.get(id),
    way = { ids: Q.ids, walk, close: () => openPerson(null) };
  if (line) return <PersonPanel K={K} r={{ id, line, p: byRecord(K).get(id) }} way={way} />;
  return (
    <Side
      label="A person"
      title={record?.fail ? "This person could not be read" : "Reading the record"}
      sub={record?.fail}
      onClose={way.close}
      bar={<Walk at={Q.ids.indexOf(id)} of={Q.ids.length} by={walk} />}
    >
      {record?.fail ? null : <Wait lines={6} />}
    </Side>
  );
}

const Wait = ({ lines }: { lines: number }) => (
  <div className="cl-wait" role="status" aria-label="Reading the client">
    {Array.from({ length: lines }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: lines without content, always in this order
      <Skeleton key={i} index={i} height={i ? 40 : 64} />
    ))}
  </div>
);

/** no record of the client: two clients of the name, none, or a copy that did not answer */
function Gone({ K, a }: { K: App; a: ClientMissing }) {
  const X = data(K),
    here = needsOf(X, nameSaid()),
    go = (id: string) => K.go("o01-client", null, `client=${encodeURIComponent(id)}`),
    /* what the copy says of a record it does not hold; any other reason is a read that failed */
    failed = !!a.reason && !/does not hold/.test(a.reason);
  if (a.matches?.length)
    return (
      <section data-cl2-state="pick">
        <List header={`${a.matches.length} clients carry the name ${nameSaid()}`} hasDividers>
          {a.matches.map(m => (
            <ListItem
              key={m.id}
              data-cl2-id={m.id}
              startContent={<Mark K={K} name={m.name} id={m.id} size="sm" />}
              label={m.name}
              description={m.town || "No town stated"}
              endContent={<Icon name="chevron-right" />}
              onClick={() => go(m.id)}
            />
          ))}
        </List>
      </section>
    );
  return (
    <>
      <EmptyState
        data-cl2-state={a.empty ? "empty" : "missing"}
        headingLevel={2}
        icon={<Icon name={failed || a.empty ? "cloud-off" : "search-x"} size={22} />}
        title={
          a.empty ? "The CRM copy is empty" : failed ? "This client could not be read" : "This client was not found"
        }
        description={
          a.unnamed
            ? "Pick a client from the Clients list."
            : a.empty
              ? "Clients come with the first import from the CRM."
              : failed
                ? a.reason
                : `There is no client named ${nameSaid()} in the CRM.`
        }
        actions={
          <>
            {failed ? <Button label="Try again" onClick={reload} /> : null}
            <Button
              variant="secondary"
              label="Back to Clients"
              data-cl2-toclients=""
              onClick={() => K.go("o01-clients")}
            />
          </>
        }
      />
      {here.length ? (
        <List header="Its needs here" hasDividers>
          {here.map(n => {
            const i = X.needs.indexOf(n);
            return (
              <ListItem
                key={i}
                label={n.need}
                description={n.clientTeam || undefined}
                endContent={<LineState l={{ key: "", title: n.need, team: "", said: "", open: true, need: n }} />}
                onClick={() => K.go("o01-need", null, `need=${i}`)}
              />
            );
          })}
        </List>
      ) : null}
    </>
  );
}

function Header({ K, v }: { K: App; v: Visit | null }) {
  const c = v?.rec.client,
    since = /^\d{4}/.exec(c?.since ?? "")?.[0],
    said = [c?.sector, [c?.town, c?.country].filter(Boolean).join(", "), since && `In the CRM since ${since}`];
  return (
    <Head
      title={
        <span className="cl-title">
          {c ? <Mark K={K} name={c.name} id={c.id} domain={c.domain} size="sm" /> : null}
          <span data-cl2-name="">{nameSaid()}</span>
        </span>
      }
      said={said.filter(Boolean).join(" · ") || null}
    >
      {c?.state?.label ? <Badge label={c.state.label} /> : null}
      {c?.removedAt ? <Badge label="Gone from the CRM" icon={<Icon name="archive" size={12} />} /> : null}
      <Button
        size="sm"
        variant="secondary"
        label="Find people"
        icon={<Icon name="user-plus" />}
        onClick={() => K.go("o01-people")}
      />
    </Head>
  );
}

const ClientPage: ScreenView = ({ K }) => {
  enter();
  useState(() => arrive());
  const v = Q.rec && visitOf(K, Q.rec),
    tab = tabNow(),
    View = VIEWS[tab],
    counts = v && countsOf(v);
  return (
    <Beside className="cl-page" side={Q.person ? <Person key={Q.person} K={K} id={Q.person} /> : null}>
      <Header K={K} v={v} />
      <div className="ms-page">
        <Importing on={on} />
        {!v ? (
          Q.gone ? (
            <Gone K={K} a={Q.gone} />
          ) : (
            <Wait lines={7} />
          )
        ) : (
          <>
            <TabList
              role="tablist"
              edge="outsetStart"
              value={tab}
              onChange={pickTab}
              hasDivider
              aria-label="Parts of the client"
            >
              {TABS.map(t => (
                <Tab
                  key={t.id}
                  value={t.id}
                  label={counts?.[t.id] == null ? t.label : `${t.label} ${counts[t.id]?.toLocaleString("en-GB")}`}
                  icon={<Icon name={t.icon} />}
                  panelId="cl-tab"
                  data-cl2-tab={t.id}
                />
              ))}
            </TabList>
            <div className="cl-two">
              <div id="cl-tab" role="tabpanel" data-cl2-panel={tab} key={`${Q.key}:${tab}`}>
                <View v={v} />
              </div>
              <Rail key={Q.key} v={v} />
            </div>
          </>
        )}
      </div>
    </Beside>
  );
};

export default ClientPage;
