/* The page of one need as React draws it: the painting with its name and state, the funnel of its people, and its four parts. The state
   and every rule are in screen-need.ts (O01NEEDPAGE); this page draws them and calls them. */
import { useEffect, useReducer, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import type { Need, ScreenView } from "../../../../src/screen-types.ts";
import { Count, Faces, Icon, Press } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { Logo, NeedState, Ribbon } from "../need-parts.tsx";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { APPSERVICE } from "../words.ts";
import { Brief } from "./brief.tsx";
import { KeepDocument } from "./document.tsx";
import { factOf, requestOf, startOf } from "./facts.ts";
import { Notes } from "./notes.tsx";
import { ClientLink, many, noClient, type PartOf } from "./parts.tsx";
import { People } from "./people.tsx";
import { PersonPanel } from "./person.tsx";
import { Searches } from "./searches.tsx";
import "./need.css";

function About({ n }: { n: Need }) {
  const request = requestOf(n),
    rest = [
      n.clientTeam,
      request?.reference ? `Ref ${request.reference}` : "",
      request ? `Start ${startOf(request)}` : "",
      n.state === "filled"
        ? n.filledAt
          ? `filled on ${P.dayTxt(String(n.filledAt).slice(0, 10))}`
          : ""
        : n.closes
          ? `closes ${factOf(n, "closes").said}`
          : ""
    ].filter(Boolean);
  return (
    <>
      <ClientLink n={n} />
      {rest.map(x => ` · ${x}`)}
    </>
  );
}

function Actions({ n }: { n: Need }) {
  const paused = n.state === "paused",
    word = paused ? "Resume the searches" : "Pause the searches";
  return (
    <span className="ms-end nd-acts">
      {P.shut(n) ? (
        <Button
          size="sm"
          variant="secondary"
          label="Reopen"
          icon={<Icon name="rotate-ccw" />}
          data-nx-reopen=""
          onClick={() => P.reopen(n)}
        />
      ) : (
        <>
          {n.state === "filled" ? null : (
            <Button
              size="sm"
              variant="secondary"
              label={word}
              icon={<Icon name={paused ? "play" : "pause"} />}
              data-s-nst={paused ? "running" : "paused"}
              onClick={() => P.setState(n, paused ? "running" : "paused")}
            >
              {paused ? "Resume" : "Pause"}
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            label="Close need"
            icon={<Icon name="circle-check" />}
            data-nx-close=""
            onClick={e => P.closeNeed(n, e.currentTarget)}
          />
        </>
      )}
    </span>
  );
}

/** the six steps over their ribbon; a step shows its people and those further, and a click filters the table by it */
function Funnel({ n }: { n: Need }) {
  const { saved, c, cl, cb, found, by } = P.figures(n),
    { step } = P.Q,
    folded = P.isFolded(),
    layers = saved
      ? [{ name: "All sources", v: c, col: "var(--c0)" }]
      : [
          { name: APPSERVICE.searchHead, v: cl, col: "var(--c0)" },
          { name: "CRM", v: cb, col: "var(--c1)" }
        ];
  const share = (i: number) =>
    i && c[i - 1] && c[i] ? `${Math.round((100 * c[i]) / c[i - 1])}% of ${P.STEPS[i - 1].toLowerCase()}` : "\u00a0";
  return (
    <section className={`nd-fun ${folded ? "fold" : ""}`} aria-label="Funnel" data-s-funnel="">
      <div className="nd-leg">
        {layers.map(l => (
          <span key={l.name}>
            <i style={{ background: l.col }} />
            {l.name} <b className="num">{many(l.v[0])}</b>
          </span>
        ))}
        {saved ? <small>sample</small> : null}
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          label={folded ? "Open the funnel" : "Fold the funnel"}
          icon={<Icon name={folded ? "chevron-down" : "chevron-up"} />}
          aria-pressed={folded}
          data-tip={folded ? "Open the funnel  F" : "Fold the funnel  F"}
          data-s-fold=""
          onClick={() => P.fold()}
        />
      </div>
      <div className="ms-six">
        {folded ? null : <Ribbon layers={layers.map(({ v, col }) => ({ v, col }))} look={{ h: 92, pad: 0.1 }} />}
        {P.STEPS.map((l, i) => (
          <Press
            label={[l, c[i], share(i)].filter(x => x !== "").join(" ")}
            key={l}
            className={`ms-step ${step === i ? "on" : ""}`}
            style={{ "--v": c[0] ? Math.min(1, c[i] / c[0]) : 0 }}
            aria-pressed={step === i}
            data-s-step={i}
            data-s-sourced={!i && found ? found : undefined}
            data-tip={!i && found ? `Found by ${by} ${by === 1 ? "search" : "searches"}` : undefined}
            onClick={() => P.pickStep(i)}
          >
            <span className="l">{l}</span>
            <Count n={c[i]} run={0} />
            {folded ? null : <small>{share(i)}</small>}
          </Press>
        ))}
      </div>
    </section>
  );
}

const NoNeed = () => (
  <div className="ms-screen">
    <EmptyState
      data-s-noneed=""
      headingLevel={2}
      icon={<Icon name="briefcase" size={22} />}
      title="No need yet"
      description="A need is a role a client asks you to fill."
      actions={
        <Button
          variant="primary"
          label="Create a need from a CRM request"
          icon={<Icon name="plus" />}
          data-go="o01-newneed"
        />
      }
    />
  </div>
);

const NeedPage: ScreenView = ({ K, state }) => {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useState(() => P.arrive());
  const n = P.enter(K, state),
    { tab, person } = P.Q;
  useEffect(() => {
    /* what "Search with its filters" and a picked step show is the table: it comes to the top */
    if (state !== "loaded") document.querySelector("#view [data-tp]")?.scrollIntoView({ block: "start" });
  }, [state]);
  if (!n) return <NoNeed />;
  const count: { [tab: string]: number } = {
      people: P.peopleCount(n),
      searches: P.searchesOf(n).length,
      notes: P.noteCount(n)
    },
    beside = tab === "people" && person != null ? K.P[person] : null,
    part: PartOf = { K, n, bump };
  return (
    <div className={`ms-screen nd ${beside ? "open" : ""}`}>
      <div className="nd-main">
        <Head
          title={
            <span className="nd-title">
              {noClient(n) ? null : <Logo K={K} n={n} size="sm" />}
              <span>{n.need}</span>
            </span>
          }
          said={<About n={n} />}
        >
          {P.isDraft(n) ? <Badge label="Draft" /> : <NeedState n={n} />}
          <Faces who={(n.own || []).map(b => P.asMe(b))} />
          <Actions n={n} />
        </Head>
        <KeepDocument {...part} />
        <div className="ms-page">
          <Funnel n={n} />
          <div>
            <TabList
              role="tablist"
              edge="outsetStart"
              value={tab}
              onChange={P.pickTab}
              hasDivider
              aria-label="Parts of the need"
            >
              {P.TABS.map(t => (
                <Tab
                  key={t.id}
                  value={t.id}
                  label={t.id === "brief" ? t.l : `${t.l} ${many(count[t.id])}`}
                  icon={<Icon name={t.ic} />}
                  panelId="nd-part"
                  data-s-tab={t.id}
                />
              ))}
            </TabList>
            <div className="nd-part" id="nd-part" role="tabpanel" data-tp={tab} key={tab}>
              {tab === "brief" ? (
                <Brief {...part} />
              ) : tab === "people" ? (
                <People {...part} />
              ) : tab === "searches" ? (
                <Searches {...part} />
              ) : (
                <Notes {...part} />
              )}
            </div>
          </div>
        </div>
      </div>
      {beside ? <PersonPanel key={person} K={K} p={beside} /> : null}
    </div>
  );
};

export default NeedPage;
