/* The dashboard as React draws it: the painting with the team and who waits for it, the funnel and the
   figures beside it (tiles.tsx), the team, the clients and the needs, and the panel beside.
   screen-dash.ts holds the figures and the state; every control calls it, and it asks the page to draw again. */
import "./dash.css";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import type { App, Needs, ScreenView } from "../../../../src/screen-types.ts";
import { Face, Faces, Icon } from "../../_kit/react/kit.tsx";
import { O01ME } from "../data.ts";
import { closesIn, daysLeft } from "../need-dates.ts";
import { DASH } from "../screen-dash.ts";
import { APPBRAND, APPWORDS } from "../words.ts";
import { SidePanel } from "./panel.tsx";
import { Figure, Num, Row } from "./parts.tsx";
import { Clients, Funnel, Head, Stand, States, Week } from "./tiles.tsx";

function Filters({ K }: { K: App }) {
  const { D } = DASH,
    names = DASH.clients(DASH.data(K));
  return (
    <div className="o01ds-fil">
      <SegmentedControl label="Period" value={D.per} onChange={p => DASH.period(K, p)}>
        {DASH.PER.map(([id, label]) => (
          <SegmentedControlItem key={id} value={id} label={label} data-s-per={id} />
        ))}
      </SegmentedControl>
      <Selector
        label="Client"
        isLabelHidden
        variant="secondary"
        options={[{ value: "all", label: "All clients" }, ...names.map((n, i) => ({ value: String(i), label: n }))]}
        value={D.client ? String(names.indexOf(D.client)) : "all"}
        onChange={v => DASH.client(K, v === "all" ? "" : names[+v])}
      />
      {D.member ? (
        <Button
          variant="secondary"
          label={`Only ${D.member}: show everyone`}
          endContent={<Icon name="x" size={13} />}
          onClick={() => DASH.member(K, "")}
        >
          {D.member}
        </Button>
      ) : null}
    </div>
  );
}

/** an agency that gives the app its own name gets its own colour, not Moonshine's painting */
const sky = () => (APPBRAND.name === "Moonshine" ? "o01ds-sky" : "o01ds-sky own");

/* asked for with the code of the screen, not once the page is drawn: the painting and its typeface are there from the start */
if (APPBRAND.name === "Moonshine") new Image().src = new URL("./moonrise.webp", import.meta.url).href;
document.fonts.load('500 22px "EB Garamond"');

/** The painting: the team, who waits for it, and what the page counts. */
function Moonrise({ K, X }: { K: App; X: Needs }) {
  const wait = DASH.waiting(K, X),
    waits = DASH.waits(X),
    team = O01ME?.team || K.T.name;
  return (
    <header className={sky()}>
      <Heading level={1}>{/\bteam$/i.test(team) ? team : `${team} team`}</Heading>
      <Filters K={K} />
      <Figure K={K} k="replies" a="all" label={`${wait} waiting for an answer: see who`} className="o01ds-say">
        {wait ? `${wait} ${wait === 1 ? "person waits" : "people wait"} for an answer` : "Nobody waits for an answer"}
        {wait ? <Faces who={DASH.team().flatMap((b, i) => (waits[i] ? [DASH.youB(K, b)] : []))} size={20} /> : null}
        <Icon name="arrow-right" size={18} />
      </Figure>
    </header>
  );
}

function TheNeeds({ K, X }: { K: App; X: Needs }) {
  const { closed } = DASH.D;
  return (
    <section className="o01ds-all">
      <Head title="Needs">
        <small className="o01ds-open-n">
          {X.needs.length} open{closed ? `, ${closed} closed` : ""}
        </small>
      </Head>
      <table>
        <thead>
          <tr>
            <th>Need</th>
            <th className="c-own">Owners</th>
            {DASH.SHORT.map((s, i) => (
              <th key={s} className={`r c-n c-${i}`}>
                {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {X.needs.map((n, j) => {
            const d = daysLeft(n.closes),
              c = DASH.cnt(n, DASH.per());
            return (
              <Row
                key={n.i}
                K={K}
                k="need"
                a={j}
                className="o01ds-ndr"
                label={n.need}
                name={
                  <span className="who two">
                    <b title={n.need}>{n.need}</b>
                    <small>
                      {n.client}
                      {n.state === "paused" ? " · paused" : ""}
                      {d != null && d >= 0 && d <= 10 ? <em className="w"> · {closesIn(d).toLowerCase()}</em> : null}
                    </small>
                  </span>
                }
              >
                <td className="c-own">
                  <Faces who={(n.own || []).map(b => DASH.youB(K, b))} size={20} />
                </td>
                {c.map((v, i) => (
                  <Num key={DASH.SHORT[i]} v={v} className={`c-n c-${i}`} />
                ))}
              </Row>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function TheTeam({ K, X }: { K: App; X: Needs }) {
  const waits = DASH.waits(X);
  return (
    <section>
      <Head title="Team" />
      <table>
        <thead>
          <tr>
            <th>Member</th>
            <th className="r c-s" data-tip="Open needs the member owns">
              Needs
            </th>
            <th className="r c-n">{APPWORDS.short(1)}</th>
            <th
              className="r c-n"
              data-tip="Replies that wait in the member's needs; a need with two owners counts for both"
            >
              Waiting
            </th>
            <th className="r c-w" data-tip="People who reached an interview in the member's needs">
              Interviews
            </th>
          </tr>
        </thead>
        <tbody>
          {DASH.team().map((b, i) => {
            const name = DASH.youN(K, b),
              ns = DASH.owned(X, b),
              c = DASH.sumOf(ns, DASH.per());
            return (
              <Row
                key={b.n}
                K={K}
                k="member"
                a={i}
                className="o01ds-mr"
                label={name}
                name={
                  <span className="who">
                    <Face who={DASH.youB(K, b)} size={24} />
                    <b title={name}>
                      {name}
                      {b.me ? <small> you</small> : null}
                    </b>
                  </span>
                }
              >
                <Num v={ns.length} />
                <Num v={c[1]} />
                <Num v={waits[i]} className={waits[i] ? "w" : ""} />
                <Num v={c[4]} />
              </Row>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

const Dashboard: ScreenView = ({ K, state }) => {
  const X = DASH.read(K, state),
    { pn } = DASH.D;
  /* no page of zeros is drawn while nothing exists */
  if (!X)
    return (
      <div className="o01ds" data-e29-empty="dash">
        <header className={`${sky()} first`}>
          <Heading level={1}>Your first need starts it all</Heading>
          <p>
            Create one from a CRM request. This page then counts the people found, contacted, replied and interviewed.
          </p>
          <Button
            label="Start from a CRM request"
            icon={<Icon name="database" />}
            aria-haspopup="dialog"
            data-e29-dcrm=""
          />
        </header>
      </div>
    );
  return (
    // biome-ignore lint/a11y: on a small screen the panel lies over the page: a tap beside it closes it, as Escape and its Close button do
    <div
      className={`o01ds ${pn ? "open" : ""}`}
      onClick={e => {
        if (pn && e.target === e.currentTarget && DASH.SMALL.matches) DASH.close(K);
      }}
    >
      <div className="o01ds-main">
        <Moonrise K={K} X={X} />
        <div className="o01ds-page">
          <Funnel K={K} X={X} />
          <div className="o01ds-side">
            <States K={K} X={X} />
            <Stand K={K} X={X} />
          </div>
          <Week K={K} X={X} />
          <TheTeam K={K} X={X} />
          <Clients K={K} X={X} />
          <TheNeeds K={K} X={X} />
        </div>
      </div>
      {pn ? <SidePanel K={K} X={X} of={pn} /> : null}
    </div>
  );
};

export default Dashboard;
