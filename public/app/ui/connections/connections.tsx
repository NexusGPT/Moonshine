/* The Connections page as React draws it: the signed-in person's own account, the connectors (what needs attention, what is
   connected, what is off) with their history beside them, and the team's accounts.
   screen-connections.ts holds the state and run.ts what the buttons do. */
import { useEffect, type ReactNode } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import type { ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head, Title } from "../../_kit/react/page.tsx";
import { CONN, type Card, type Tone } from "../screen-connections.ts";
import { APPSERVICE } from "../words.ts";
import { Body, Failed } from "./card.tsx";
import { History } from "./history.tsx";
import { Repair } from "./repair.tsx";
import { Team } from "./team.tsx";
import "./connections.css";

const { N, ME, OFFLINE, nameOf, keyOf, stateOf, when } = CONN;

const Tile = ({ c, children }: { c: Card; children: ReactNode }) => (
  // biome-ignore lint/a11y/useSemanticElements: a connector and its controls are one group, not a set of form fields
  <div role="group" data-cx-tile={keyOf(c)} aria-label={`${nameOf(c)}: ${stateOf(c)[2]}`}>
    {children}
  </div>
);
/** the line of something that is always open: its icon, its name, what it is and its state */
const Top = (props: { icon: string; name: ReactNode; said?: string; tone: Tone; state: string }) => (
  <div className="o01cx-top">
    <Icon name={props.icon} size={16} />
    <b>{props.name}</b>
    {props.said ? <small>{props.said}</small> : null}
    <Badge variant={props.tone} label={props.state} />
  </div>
);

/** the signed-in person's own account: messages go out from it */
function Own() {
  const own = CONN.own(),
    title = `Your ${APPSERVICE.networkHead} account`;
  if (OFFLINE) return null;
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
  return (
    <section data-cx-me-card="">
      <Top icon="share-2" name={title} tone={own.tone} state={own.state} />
      <div className="o01cx-body">
        <p>{own.line}</p>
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
        {ME.msg ? (
          <p role="status" className={ME.msg.ok ? "" : "o01cx-no"}>
            {ME.msg.t}
          </p>
        ) : null}
      </div>
    </section>
  );
}

const Count = ({ n }: { n: number }) => <span data-cx-n="">{n}</span>;

function Attention({ list }: { list: Card[] }) {
  if (!list.length) return null;
  return (
    <section>
      <Title said={<Count n={list.length} />}>Needs attention</Title>
      {list.map((c, i) => (
        <Tile key={keyOf(c)} c={c}>
          <Top
            icon={CONN.iconOf(c)}
            name={
              <>
                {nameOf(c)} <span>· {c.name}</span>
              </>
            }
            said={c.label}
            tone={stateOf(c)[0]}
            state={stateOf(c)[1]}
          />
          <Body c={c} note={!i} />
        </Tile>
      ))}
    </section>
  );
}

/** connectors that need nothing: one line each, a click opens it in place */
function Lines({ title, list, none }: { title: string; list: Card[]; none?: string }) {
  if (!list.length && !none) return null;
  return (
    <section>
      <Title said={<Count n={list.length} />}>{title}</Title>
      {list.length ? null : <small>{none}</small>}
      {list.map(c => {
        const k = keyOf(c),
          open = N.open === k,
          off = c.state === "switched off";
        return (
          <Tile key={k} c={c}>
            <Collapsible
              className="o01cx-line"
              isOpen={open}
              onOpenChange={on => {
                N.open = on ? k : null;
                CONN.redraw();
              }}
              trigger={
                <span className="o01cx-top" data-cx-row={k}>
                  <Icon name={CONN.iconOf(c)} size={16} />
                  <b>{nameOf(c)}</b>
                  {/* an open line whose service can be picked says it once, in the list of services */}
                  {off || (open && !OFFLINE && CONN.types(c) && CONN.PICK.of(c.kind)) ? null : (
                    <small>{c.label || c.name}</small>
                  )}
                  {c.testedAt ? <small className="o01cx-at">Tested {when(c.testedAt)}</small> : null}
                </span>
              }
            >
              {open ? <Body c={c} /> : null}
            </Collapsible>
          </Tile>
        );
      })}
    </section>
  );
}

const IS: { [state: string]: string } = {
  "waits for its key": "waits for its key",
  "not connected": "is not connected",
  "failed": "failed its last test",
  "stopped": "stopped"
};
/** what matters now, in one line */
function headline(attention: Card[]) {
  const [a, b, ...more] = attention;
  if (N.tab === "team") return "Accounts of the team";
  if (!N.cards || (!OFFLINE && !ME.d && !ME.failed)) return "Reading your connections";
  if (N.err) return "The connections could not be read";
  if (b)
    return `${nameOf(a)}${more.length ? "," : " and"} ${nameOf(b)}${more.length ? ` and ${more.length} more` : ""} need attention`;
  if (a) return `${nameOf(a)} ${IS[a.state] || "needs attention"}`;
  return CONN.own()?.does ? `Connect your ${APPSERVICE.networkHead} account` : "Everything is connected";
}

const Connections: ScreenView = ({ K }) => {
  useEffect(() => CONN.open(), []);
  const { attention, connected, off } = CONN.groups(),
    team = N.tab === "team",
    last = (N.cards || []).reduce((a, c) => (c.testedAt && c.testedAt > a ? c.testedAt : a), "");
  return (
    <div className="ms-screen o01cx">
      <Head title={headline(attention)} said={last && !team ? `Last test ${when(last)}` : null}>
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
                <Attention list={attention} />
                <Lines title="Connected" list={connected} none="No connector is connected yet." />
                <Lines title="Switched off" list={off} />
              </>
            ) : (
              <Skeleton height={320} />
            )}
          </div>
          <History />
        </div>
      )}
      <Repair />
    </div>
  );
};

export default Connections;
