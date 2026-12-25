/* Home as React draws it: the painting with the greeting and what the page is filtered by, the first steps, four figures, the
   people selected per week beside the funnel, and the latest needs beside the tasks. screen-home.ts holds the figures. */
import { Button } from "@astryxdesign/core/Button";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { DropdownMenu, DropdownMenuItem } from "@astryxdesign/core/DropdownMenu";
import { Kbd } from "@astryxdesign/core/Kbd";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import type { ReactNode } from "react";
import type { App, Need, Needs, ScreenView } from "../../../../src/screen-types.ts";
import { Faces, Icon } from "../../_kit/react/kit.tsx";
import { Figure, Figures, Head, Title, plus } from "../../_kit/react/page.tsx";
import { Logo, NeedState } from "../need-parts.tsx";
import { openNeed } from "../needs-list.ts";
import * as home from "../screen-home.ts";
import { Funnel, Weeks } from "./charts.tsx";
import { APPWORDS } from "../words.ts";
import { AboutCopy, First, Steps } from "./setup.tsx";
import { Tasks } from "./tasks.tsx";
import "./home.css";

/** the steps a need is read by at a glance: who was found, who was interviewed, who went to the client */
const ENDS = [0, 4, 5];
type Of = { K: App; X: Needs; ns: Need[] };

function Filters({ K, X }: { K: App; X: Needs }) {
  const { client, mine } = home.view(),
    names = home.clients(X);
  return (
    <>
      <SegmentedControl
        label="Whose needs"
        value={mine ? "mine" : "all"}
        onChange={v => home.choose(K, { mine: v === "mine" })}
      >
        <SegmentedControlItem value="all" label="All needs" />
        <SegmentedControlItem value="mine" label="My needs" data-s-mine="" />
      </SegmentedControl>
      <Selector
        label="Client"
        isLabelHidden
        variant="secondary"
        hasSearch={names.length > 10}
        options={[{ value: "all", label: "All clients" }, ...names.map((n, i) => ({ value: String(i), label: n }))]}
        value={names.includes(client) ? String(names.indexOf(client)) : "all"}
        onChange={v => home.choose(K, { client: v === "all" ? "" : names[+v] })}
        data-s-client=""
      />
    </>
  );
}

/** What a person can start from here. */
const Create = ({ K, open }: { K: App; open: boolean }) => (
  <div className="ms-end">
    <DropdownMenu
      button={{ label: "Create new", variant: "secondary", icon: <Icon name="plus" />, "data-s-new": "" }}
      hasChevron
      alignment="end"
      menuWidth={320}
      isMenuOpen={open}
      onOpenChange={on => K.setState(on ? "create" : "loaded")}
    >
      <DropdownMenuItem
        icon={<Icon name="briefcase" />}
        label="Need"
        description="A client's request, with its searches and its people"
        endContent={<Kbd keys="n" />}
        data-go="o01-newneed"
      />
      <DropdownMenuItem
        icon={<Icon name="workflow" />}
        label="Sequence"
        description="Steps of contact on a schedule"
        endContent={<Kbd keys="s" />}
        data-go="o01-sequences"
      />
    </DropdownMenu>
  </div>
);

function Four({ K, ns }: Of) {
  const paused = ns.filter(n => n.state === "paused").length,
    fresh = ns.map(home.review),
    review = fresh.reduce((a, n) => a + n, 0),
    waits = home.waiting(K);
  const figure = (name: string, n: number, go: string, note: ReactNode = null, late = false) => (
    <ClickableCard
      className="o01hm-open"
      variant="transparent"
      padding={0}
      label={`${name}: ${n}`}
      data-go={go}
      data-hm-fig={name}
    >
      <Figure name={name} value={<span className={`o01hm-fig ${late ? "w" : ""}`}>{n}</span>} quiet={!n}>
        {note ? <small>{note}</small> : null}
      </Figure>
    </ClickableCard>
  );
  return (
    <section className="o01hm-four">
      <Figures>
        {figure(
          "Open needs",
          ns.length,
          "o01-needs",
          paused
            ? `${ns.length - paused} active, ${paused} paused`
            : ns.length > 1
              ? "all active"
              : ns.length
                ? "active"
                : null
        )}
        {figure(
          "People to review",
          review,
          "o01-people",
          review ? `in ${plus(fresh.filter(Boolean).length, "need")}` : null
        )}
        {figure(
          "Replies waiting",
          waits,
          "o01-inbox",
          /* the Inbox has one figure for every need: said when the rest of the page shows fewer */
          home.filtered() ? "in all needs" : null,
          waits > 0
        )}
        {figure("Interviews", home.reachedBy(K, ns)[4], "o01-people")}
      </Figures>
    </section>
  );
}

function Recent({ K, X, ns }: Of) {
  const shown = ns.slice(0, 4),
    owned = shown.some(n => n.own?.length);
  return (
    <section className="o01hm-needs" data-hm-recent="">
      <Title
        said={
          ns.length ? (
            <span data-hm-count={ns.length}>
              {ns.length > shown.length ? `${shown.length} of ${ns.length}` : ns.length}
            </span>
          ) : null
        }
        end={
          <Button
            size="sm"
            variant="ghost"
            label="All needs"
            endContent={<Icon name="arrow-right" />}
            data-go="o01-needs"
            data-hm-all=""
          />
        }
      >
        Recent needs
      </Title>
      {shown.length ? (
        <table className="ms-table">
          <thead>
            <tr>
              <th>Need</th>
              {ENDS.map(k => (
                <th key={k} className="r">
                  {APPWORDS.stage(k)}
                </th>
              ))}
              {owned ? <th className="c-own">Members</th> : null}
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(n => {
              const c = home.reached(K, n),
                i = X.needs.indexOf(n);
              return (
                /* the whole row takes the click, its name takes the keyboard */
                <tr key={i} data-open="" data-s-open={String(i)} onClick={() => openNeed(K, X, n)}>
                  <td>
                    <span className="ms-who">
                      <Logo K={K} n={n} size="sm" />
                      <span>
                        <Button variant="ghost" className="ms-open" label={n.need} />
                        <small>{[n.client, n.clientTeam].filter(Boolean).join(" · ")}</small>
                      </span>
                    </span>
                  </td>
                  {ENDS.map(k => (
                    <td key={k} data-l={APPWORDS.stage(k).toLowerCase()} className={`r num ${c[k] ? "" : "z"}`}>
                      {c[k]}
                    </td>
                  ))}
                  {owned ? (
                    <td className="c-own">
                      <Faces who={home.owners(n)} size={20} />
                    </td>
                  ) : null}
                  <td className="c-state">
                    <NeedState n={n} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <NoNeed K={K} />
      )}
    </section>
  );
}

const NoNeed = ({ K }: { K: App }) => (
  <p className="o01hm-none">
    {home.filtered() ? "No open need for this filter." : "No open need."}
    {home.filtered() ? (
      <Button
        size="sm"
        variant="secondary"
        label="Show all needs"
        onClick={() => home.choose(K, { client: "", mine: false })}
      />
    ) : (
      <Button size="sm" variant="secondary" label="Create a need" icon={<Icon name="plus" />} data-go="o01-newneed" />
    )}
  </p>
);

const Home: ScreenView = ({ K, state }) => {
  const X = home.data(K);
  if (X.real && !X.count(X.needs)) return <First K={K} />;
  const ns = home.needs(X);
  return (
    <div className="ms-screen o01hm">
      <Head title={home.greeting(K)}>
        <Filters K={K} X={X} />
        <Create K={K} open={state === "create"} />
      </Head>
      <div className="ms-page">
        <Steps K={K} />
        <AboutCopy K={K} />
        <Four K={K} X={X} ns={ns} />
        <Weeks K={K} X={X} />
        <Funnel K={K} ns={ns} />
        <Recent K={K} X={X} ns={ns} />
        <Tasks K={K} X={X} />
      </div>
    </div>
  );
};

export default Home;
