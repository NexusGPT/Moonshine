/* The Connections page as React draws it: the signed-in person's own account, the connectors (what needs attention, what is
   sample data, what is off, what works) with their history beside them, and the team's accounts.
   screen-connections.ts holds the state and run.ts what the buttons do. */
import { useEffect } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Item } from "@astryxdesign/core/Item";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import type { ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head, Title } from "../../_kit/react/page.tsx";
import { CONN, type Card } from "../screen-connections.ts";
import { APPSERVICE } from "../words.ts";
import { builtIn, Failed, Mark, Row } from "./card.tsx";
import { History } from "./history.tsx";
import { nextStep, readAgain } from "./run.ts";
import { Team } from "./team.tsx";
import "./connections.css";

const { N, ME, OFFLINE, nameOf, keyOf, when } = CONN;

/** the signed-in person's own account: messages go out from it */
function Own() {
  const own = CONN.own(),
    title = `Your ${APPSERVICE.networkHead} account`;
  if (OFFLINE || (ME.d && N.cards && !own)) return null;
  if (!own)
    return (
      <section data-cx-me-card="">
        {ME.failed ? (
          <Failed title={`${title} could not be read here.`} again={CONN.loadMe} data-cx-me-again="" />
        ) : (
          <Skeleton height={64} />
        )}
      </section>
    );
  if ("waits" in own)
    return (
      <section data-cx-me-card="">
        <p className="o01cx-top">{own.waits}</p>
      </section>
    );
  return (
    <section data-cx-me-card="">
      <div className="o01cx-top">
        <Item
          className="o01cx-item"
          startContent={<Mark logo={APPSERVICE.networkLogo} icon="share-2" />}
          label={<b>{title}</b>}
          description={own.line}
          endContent={own.does ? null : <Badge variant={own.tone} label={own.state} />}
        />
        {own.does ? (
          <div className="o01cx-key">
            <Button
              variant="secondary"
              label={own.does}
              isLoading={ME.busy}
              onClick={() => CONN.signIn()}
              data-cx-me=""
            />
            {ME.link ? (
              <Button variant="secondary" label="Open the sign-in page" href={ME.link} target="_blank" rel="noopener" />
            ) : null}
          </div>
        ) : null}
      </div>
      {ME.msg ? (
        <div className="o01cx-body">
          <p role="status" className={ME.msg.ok ? "" : "o01cx-no"}>
            {ME.msg.t}
          </p>
        </div>
      ) : null}
    </section>
  );
}

const Count = ({ n }: { n: number }) => <span data-cx-n="">{n}</span>;

/** @param first only the first row is the next step: a page of black buttons has no next step
    @param quiet none is: a service that broke comes first */
function Group(props: {
  title: string;
  list: Card[];
  words?: string;
  first?: boolean;
  quiet?: boolean;
  said?: boolean;
}) {
  const { title, list, words, first, quiet, said } = props;
  if (!list.length && !words) return null;
  return (
    <section>
      <Title said={<Count n={list.length} />}>{title}</Title>
      {words ? <small>{words}</small> : null}
      {list.map((c, i) => (
        <Row key={keyOf(c)} c={c} quiet={quiet || (first && i > 0)} said={said} />
      ))}
    </section>
  );
}

const IS: { [state: string]: string } = {
  "failed": "failed its last test",
  "stopped": "stopped"
};
/** what matters now, in one line */
function headline({ attention, never, sample }: ReturnType<typeof CONN.groups>) {
  const [a, b, ...more] = attention;
  if (N.tab === "team") return "Accounts of the team";
  if (!N.cards || (!OFFLINE && !ME.d && !ME.failed)) return "Reading your connections";
  if (N.err) return "The connections could not be read";
  if (b)
    return `${nameOf(a)}${more.length ? "," : " and"} ${nameOf(b)}${more.length ? ` and ${more.length} more` : ""} need attention`;
  if (a) return `${nameOf(a)} ${IS[a.state] || "needs attention"}`;
  const own = CONN.own();
  if (sample.length || never.length) return "Connect your own services";
  return own && "does" in own && own.does
    ? `Connect your ${APPSERVICE.networkHead} account`
    : "Everything is connected";
}

const Connections: ScreenView = ({ K }) => {
  useEffect(() => {
    /* messaging connected just before a reload: the person's own sign-in is offered now */
    if (!OFFLINE) CONN.open().then(nextStep);
    else CONN.open();
  }, []);
  /* another service was connected: the page is read again once no window is open */
  useEffect(() => void readAgain());
  /* the copy of a connected CRM is followed while the page is open */
  useEffect(() => {
    if (!OFFLINE && N.cards?.some(CONN.canCopy)) CONN.COPY.follow();
  });
  const list = CONN.groups(),
    team = N.tab === "team",
    last = (N.cards || []).reduce((a, c) => (c.testedAt && c.testedAt > a ? c.testedAt : a), "");
  return (
    <div className="ms-screen o01cx">
      <Head title={headline(list)} said={last && !team ? `Last test ${when(last)}` : null}>
        <SegmentedControl
          label="Connections"
          value={team ? "team" : "connectors"}
          onChange={tab => {
            N.tab = tab;
            CONN.redraw();
          }}
        >
          <SegmentedControlItem
            value="connectors"
            label="Connectors"
            icon={<Icon name="plug" />}
            data-cn-tab="connectors"
          />
          <SegmentedControlItem value="team" label="Team" icon={<Icon name="users-round" />} data-cn-tab="team" />
        </SegmentedControl>
      </Head>
      {team ? (
        <Team K={K} />
      ) : (
        <div className="ms-page o01cx-page">
          <div className="ms-page o01cx-main">
            {N.err ? <Failed title={N.err} again={CONN.load} /> : null}
            <Own />
            {N.cards ? (
              <>
                <Group title="Needs attention" list={list.attention} said />
                <Group
                  title="Not connected"
                  list={[...list.never, ...list.off]}
                  first
                  quiet={list.attention.length > 0}
                />
                <Group
                  title="Sample data"
                  list={list.sample}
                  words={
                    list.sample.length ? "Invented, so you can look around. Connect your own to start working." : ""
                  }
                />
                <Group
                  title="Connected"
                  list={list.connected.filter(c => !builtIn(c))}
                  words={list.connected.length ? "" : "No connector is connected yet."}
                />
                <Group title="Part of the app" list={list.connected.filter(builtIn)} />
              </>
            ) : (
              <Skeleton height={320} />
            )}
          </div>
          <History />
        </div>
      )}
    </div>
  );
};

export default Connections;
