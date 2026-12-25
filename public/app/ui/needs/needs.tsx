/* The list of needs as React draws it: the painting with what the list counts and its controls, the needs as cards or as a
   table, and the open requests of the CRM under them. needs-list.ts holds the state; every control calls it. */
import { useEffect } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { List, ListItem } from "@astryxdesign/core/List";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App, Needs, ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head, Title, plus } from "../../_kit/react/page.tsx";
import { Sky } from "../../_kit/react/sky.tsx";
import { SaidLine } from "../missing.tsx";
import { Logo } from "../need-parts.tsx";
import * as list from "../needs-list.ts";
import type { CopyLine } from "../screen-need.ts";
import { O01NEEDLIST } from "../screen-need.ts";
import { notReady } from "../not-connected.ts";
import { APPBRAND } from "../words.ts";
import { Cards, Table } from "./rows.tsx";
import "./needs.css";

function Controls({ K, X, view }: { K: App; X: Needs; view: string }) {
  const u = list.ui(),
    [open, closed] = ["open", "closed"].map(tab => list.listed(K, X, tab).length);
  return (
    <>
      <SegmentedControl
        label="Open or closed"
        value={u.tab === "closed" ? "closed" : "open"}
        onChange={t => list.pickTab(K, t)}
      >
        <SegmentedControlItem value="open" label={`Open ${open}`} data-s-tab="open" />
        <SegmentedControlItem value="closed" label={`Closed ${closed}`} data-s-tab="closed" />
      </SegmentedControl>
      <SegmentedControl label="Whose needs" value={String(u.scope)} onChange={s => list.pickScope(K, +s)}>
        {["Mine", "My team", "All teams"].map((label, i) => (
          <SegmentedControlItem key={label} value={String(i)} label={label} data-s-scope={String(i)} />
        ))}
      </SegmentedControl>
      <div className="o01nl-find ms-end">
        <TextInput
          label="Search the needs"
          isLabelHidden
          placeholder="Client, team or title"
          startIcon={<Icon name="search" />}
          hasClear
          value={u.q}
          onChange={q => list.search(K, q)}
          data-s-nq=""
        />
      </div>
      <SegmentedControl className="o01nl-view" label="Show as" value={view} onChange={v => list.pickView(K, v)}>
        <SegmentedControlItem value="cards" label="Cards" icon={<Icon name="layout-grid" />} data-s-view="cards" />
        <SegmentedControlItem value="table" label="Table" icon={<Icon name="table-2" />} data-s-view="table" />
      </SegmentedControl>
    </>
  );
}

function None({ K, X }: { K: App; X: Needs }) {
  const why = list.whyNone(K, X),
    button = {
      clear: (
        <Button key="clear" label="Clear the search" icon={<Icon name="x" />} onClick={() => list.search(K, "")} />
      ),
      open: (
        <Button
          key="open"
          label="See the open needs"
          icon={<Icon name="briefcase" />}
          onClick={() => list.pickTab(K, "open")}
        />
      ),
      closed: (
        <Button
          key="closed"
          label="See the closed needs"
          icon={<Icon name="archive" />}
          onClick={() => list.pickTab(K, "closed")}
        />
      ),
      all: (
        <Button key="all" label="Show all teams" icon={<Icon name="users" />} onClick={() => list.pickScope(K, 2)} />
      ),
      new: <Button key="new" label="New need" icon={<Icon name="plus" />} data-go="o01-newneed" />
    };
  return (
    <EmptyState
      className="o01nl-none"
      data-s-nempty={why.key}
      headingLevel={2}
      icon={<Icon name={why.icon} size={22} />}
      title={why.title}
      description={why.text}
      actions={why.does.map(d => button[d])}
    />
  );
}

/** the open requests of the CRM that are no need yet, each with the button that makes it one */
function FromCrm({ K, X }: { K: App; X: Needs }) {
  const { rows, total, st, busy } = list.requests(X),
    old = list.copyOld(X);
  useEffect(() => {
    if (old) list.readCopy(K, X);
  }, [K, X, old]);
  const q = list.ui().q.trim(),
    wait = list.noRequests(K, X),
    line = wait
      ? null
      : st === "off"
        ? "The CRM copy did not answer."
        : st === "wait"
          ? "Reading the open requests of the CRM"
          : rows.length
            ? ""
            : q
              ? `No open request in the CRM matches “${q}”.`
              : X.needs.some(n => n.boId)
                ? "Every open request of the CRM is a need already"
                : "No open request in the CRM";
  return (
    <Card className="o01nl-crm">
      <Title
        said={wait ? null : total && !line ? `${plus(total, "open request")} with no need yet` : line}
        end={
          st === "off" && !wait ? (
            <Button size="sm" variant="secondary" label="Try again" onClick={() => list.readCopy(K, X)} />
          ) : null
        }
      >
        From the CRM
      </Title>
      <SaidLine said={wait} />
      {line || wait ? null : (
        <List hasDividers>
          {rows.map((r, i) => (
            <Request key={r.id ?? r.si} K={K} X={X} r={r} i={i} />
          ))}
        </List>
      )}
      {!line && !wait && total > rows.length ? (
        <Button
          size="sm"
          variant="ghost"
          label={`Show more, ${rows.length} of ${total} shown`}
          isLoading={busy}
          onClick={() => list.moreRequests(K, X)}
        />
      ) : null}
    </Card>
  );
}

const Request = ({ K, X, r, i }: { K: App; X: Needs; r: CopyLine; i: number }) => (
  <ListItem
    data-s-bgrow={String(i)}
    startContent={<Logo K={K} n={{ client: r.c || "?", domain: "", tone: "soft" }} size="sm" />}
    label={r.t || "Untitled request"}
    description={[
      r.c || "No client in the CRM",
      r.team,
      String(r.d || "").replace(/^Received /, ""),
      r.ad ? `answer by ${r.ad}` : ""
    ]
      .filter(Boolean)
      .join(" · ")}
    endContent={
      <Button
        size="sm"
        variant="secondary"
        label={`Create the need ${r.t}`}
        icon={<Icon name="plus" />}
        data-s-bgnew={String(i)}
        clickAction={() => list.createNeed(K, X, r)}
      >
        Create the need
      </Button>
    }
  />
);

/** no need in any tab: what a need is, and the ways to start one */
function First({ K }: { K: App }) {
  const { list: rows, total } = list.newest;
  useEffect(() => {
    list.readNewest(K);
  }, [K]);
  return (
    <div className="ms-screen o01nl" data-e29-needs="">
      <Sky className="first">
        <Heading level={1}>No need yet</Heading>
        <p>
          A need is a role a client asks you to fill. {APPBRAND.name} finds the people for it, scores them and follows
          your messages.
        </p>
        <div className="o01nl-ways">
          {notReady("crm") ? null : (
            <Button
              label="Start from a CRM request"
              icon={<Icon name="database" />}
              data-e29-crm=""
              onClick={() => list.startNeed(K)}
            />
          )}
          <Button
            label="From a job description"
            icon={<Icon name="file-text" />}
            data-e29-jd=""
            onClick={() => list.startFromText(K)}
          />
          <Button label="Start empty" data-e29-blank="" onClick={() => list.startNeed(K)} />
        </div>
        {rows.length ? (
          <Card className="o01nl-new" data-e29-rq="">
            <Title
              said={`${total} open`}
              end={
                <Button size="sm" variant="ghost" label="See all" data-e29-all="" onClick={() => list.startNeed(K)} />
              }
            >
              From the CRM
            </Title>
            <List hasDividers>
              {rows.map(r => (
                <ListItem
                  key={r.id}
                  label={r.t || "Untitled request"}
                  description={[r.c || "No client in the CRM", r.day ? `received ${r.day}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                  endContent={
                    <Button
                      size="sm"
                      variant="secondary"
                      label={`Start ${r.t}`}
                      data-e29-start=""
                      onClick={() => list.startNeed(K, r)}
                    >
                      Start
                    </Button>
                  }
                />
              ))}
            </List>
          </Card>
        ) : null}
      </Sky>
    </div>
  );
}

const NeedsList: ScreenView = ({ K, state }) => {
  const X = O01NEEDLIST.data(K);
  useEffect(() => {
    const redraw = () => K.redraw();
    list.PHONE.addEventListener("change", redraw);
    return () => list.PHONE.removeEventListener("change", redraw);
  }, [K]);
  if (!X.count(X.needs)) return <First K={K} />;
  const all = list.listed(K, X),
    ns = list.found(all),
    view = list.viewOf(state),
    closed = list.ui().tab === "closed",
    wait = closed ? 0 : all.reduce((a, n) => a + O01NEEDLIST.review(n), 0);
  return (
    <div className="ms-screen o01nl">
      <Head
        title={`${all.length || "No"} ${closed ? "closed" : "open"} need${all.length === 1 ? "" : "s"}`}
        said={wait ? `${plus(wait, "new person", "new people")} to review` : null}
      >
        <Controls K={K} X={X} view={view} />
      </Head>
      <div className="ms-page">
        {!ns.length ? (
          <None K={K} X={X} />
        ) : view === "table" ? (
          <Table K={K} X={X} ns={ns} closed={closed} />
        ) : (
          <Cards K={K} X={X} ns={ns} />
        )}
        {closed ? null : <FromCrm K={K} X={X} />}
      </div>
    </div>
  );
};

export default NeedsList;
