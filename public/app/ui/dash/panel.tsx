/* The panel beside the page: the people or the needs behind a figure. */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Heading } from "@astryxdesign/core/Heading";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import type { App, Need, Needs, Person } from "../../../../src/screen-types.ts";
import { Face, Faces, Html, Icon, Score } from "../../_kit/react/kit.tsx";
import { plus } from "../../_kit/react/page.tsx";
import { O01X } from "../data.ts";
import { closesIn, daysLeft } from "../need-dates.ts";
import { DASH, type Panel } from "../screen-dash.ts";
import { O01NEED } from "../screen-need.ts";
import { APPWORDS } from "../words.ts";
import { Logo, NeedState } from "../need-parts.tsx";
import { Mini } from "./parts.tsx";

/** What a panel shows; `count` is its one number, drawn in the head or, where a figure below says it already, on that figure. */
type Shown = {
  mark: ReactNode;
  title: string;
  sub: string;
  count: number;
  inBody?: boolean;
  need?: Need;
  /** a button that makes the whole page count only this member or client */
  only?: { on: boolean; set: (on: boolean) => void };
  body: ReactNode;
};

const tone: { [t: string]: { variant?: BadgeVariant; className?: string } } = {
  mute: { variant: "neutral" },
  ink: { variant: "neutral", className: "ms-ink" },
  sky: { variant: "cyan" },
  warn: { variant: "warning" },
  good: { variant: "success" },
  info: { variant: "info" }
};

/** people, the first ones until the rest is asked for: a step of a large team holds thousands */
function People({ K, list, first }: { K: App; list: { p: Person; step: number }[]; first: number }) {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  return (
    <>
      <List density="compact" hasDividers className="o01ds-pp">
        {(all ? list : list.slice(0, first)).map(({ p, step }) => {
          const i = K.idx(p);
          return (
            <ListItem
              key={p.id}
              className="o01ds-pr"
              startContent={<Html html={K.av(p, 30)} />}
              label={p.short || p.name || ""}
              description={p.current || ""}
              endContent={
                <span className="o01ds-pe">
                  {O01X.canContact(p) === false ? (
                    <Badge variant="error" label="Do not contact" icon={<Icon name="ban" size={12} />} />
                  ) : null}
                  <Badge
                    {...tone[DASH.STONE[step]]}
                    label={DASH.STEPS[step]}
                    icon={<Icon name={DASH.SIC[step]} size={12} />}
                  />
                  <Score of={p} />
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label={`Open the profile of ${p.short || p.name}`}
                    icon={<Icon name="arrow-up-right" />}
                    onClick={e => {
                      e.stopPropagation();
                      DASH.person(K, i);
                    }}
                  />
                </span>
              }
              onClick={() => K.openPeek(i)}
            />
          );
        })}
      </List>
      {list.length > first ? (
        <Button
          size="sm"
          variant="ghost"
          label={all ? "Show fewer" : `Show ${list.length - first} more`}
          onClick={() => setAll(!all)}
        />
      ) : null}
    </>
  );
}

function NeedCard({ K, n, v, unit, children }: { K: App; n: Need; v: number; unit: string; children?: ReactNode }) {
  return (
    <Card padding={0} className="o01ds-nb">
      <ClickableCard
        variant="transparent"
        padding={0}
        label={`Open the need ${n.need}`}
        className="o01ds-nh"
        onClick={() => DASH.need(K, n)}
      >
        <Logo K={K} n={n} size="sm" />
        <span className="t">
          <b>{n.need}</b>
          <small>{[n.client, n.clientTeam].filter(Boolean).join(" · ")}</small>
        </span>
        <Faces who={(n.own || []).map(b => DASH.youB(K, b))} size={20} />
        <span className="o01ds-nv">
          <b className="num">{v}</b>
          <small>{unit}</small>
        </span>
        <Icon name="chevron-right" className="go" />
      </ClickableCard>
      {children}
    </Card>
  );
}

const Fact = ({ children }: { children: ReactNode }) => <div className="o01ds-nf">{children}</div>;
const Cards = ({ children }: { children: ReactNode }) => <div className="o01ds-pls">{children}</div>;
const Note = ({ icon, children }: { icon: string; children: ReactNode }) => (
  <div className="o01ds-pz">
    <Icon name={icon} size={13} />
    {children}
  </div>
);
const Label = ({ text, n }: { text: string; n: number }) => (
  <Heading level={3} className="o01lab">
    {text}
    <span className="cntb">{n}</span>
  </Heading>
);
/** a few figures side by side; the first one is the panel's number */
const Stats = ({ of }: { of: [number, string][] }) => (
  <div className="o01ds-pk">
    {of.map(([v, label], i) => (
      <span key={label}>
        <b className={`num ${i ? "" : "o01ds-pc"}`}>{v}</b>
        <small>{label}</small>
      </span>
    ))}
  </div>
);
const mark = (icon: string) => (
  <span className="tile t-soft">
    <Icon name={icon} size={17} />
  </span>
);
const InboxLink = () => (
  <Button size="sm" variant="secondary" label="Open the inbox" icon={<Icon name="inbox" />} data-go="o01-inbox" />
);

function stepPanel(K: App, X: Needs, k: string, i: number): Shown {
  const p = k === "week" ? "week" : DASH.per(),
    at = k === "stage" /* those who stand at the step now, not everyone who reached it */,
    step = DASH.STEPS[i],
    needs = X.needs.map(n => ({ n, v: (at ? DASH.now(DASH.cnt(n, p)) : DASH.cnt(n, p))[i] })),
    here = needs.filter(x => x.v),
    none = needs.length - here.length;
  return {
    mark: mark(DASH.SIC[i]),
    title: k === "week" ? `${step} this week` : at ? `At ${step.toLowerCase()} now` : step,
    sub:
      k === "week" ? "Added in the last seven days" : at ? "Not at the next step yet" : "Reached this step or further",
    count: here.reduce((a, x) => a + x.v, 0),
    body: (
      <Cards>
        {here.map(({ n, v }) => (
          <NeedCard key={n.i} K={K} n={n} v={v} unit={v === 1 ? "person" : "people"}>
            <People
              K={K}
              first={5}
              list={DASH.counted(n, p)
                .people.filter(x => (at ? x.step === i : x.step >= i))
                .sort((a, b) => (b.p.score || 0) - (a.p.score || 0))}
            />
          </NeedCard>
        ))}
        {none ? (
          <Note icon="circle-minus">{`${none === 1 ? "1 need has" : `${none} needs have`} nobody here`}</Note>
        ) : null}
      </Cards>
    )
  };
}

/** a need with its six figures, its state and its last day */
function Facts({ K, n, v, unit }: { K: App; n: Need; v: number; unit: string }) {
  return (
    <NeedCard K={K} n={n} v={v} unit={unit}>
      <Fact>
        <Mini c={DASH.cnt(n, DASH.per())} />
        <span className="o01ds-nm">
          <NeedState n={n} />
          <Closes n={n} />
        </span>
      </Fact>
    </NeedCard>
  );
}

const STATE: { [a: string]: [title: string, icon: string, pick: (ns: Need[]) => Need[]] } = {
  all: ["Open needs", "briefcase", ns => ns],
  run: ["Active needs", "briefcase", ns => ns.filter(n => n.state !== "paused")],
  paused: ["Paused needs", "pause", ns => ns.filter(n => n.state === "paused")],
  soon: ["Closing within 10 days", "calendar-clock", ns => DASH.closingSoon(ns)],
  closed: ["Closed needs", "archive", () => []]
};

function statePanel(K: App, X: Needs, a: string): Shown {
  const [title, icon, pick] = STATE[a],
    ns = pick(X.needs),
    count = a === "closed" ? DASH.D.closed : ns.length;
  return {
    mark: mark(icon),
    title,
    sub: "Now",
    count,
    body: (
      <Cards>
        {ns.map(n => (
          <Facts key={n.i} K={K} n={n} v={DASH.cnt(n, DASH.per())[0]} unit="sourced" />
        ))}
        {ns.length ? null : (
          <Note icon={icon}>{count ? "They are listed under Needs, Closed" : "No need here now"}</Note>
        )}
      </Cards>
    )
  };
}

function clientPanel(K: App, X: Needs, i: number): Shown {
  const { name, needs } = DASH.byClient(X)[i],
    teams = [...new Set(needs.flatMap(n => (n.clientTeam ? [n.clientTeam] : [])))],
    c = DASH.sumOf(needs, DASH.per());
  return {
    mark: <Logo K={K} n={needs[0]} size="" />,
    title: name,
    sub: [needs[0].domain, teams.join(", ")].filter(Boolean).join(" · ") || plus(needs.length, "need"),
    count: c[0],
    inBody: true,
    only: { on: DASH.D.client === name, set: on => DASH.client(K, on ? name : "") },
    body: (
      <>
        <Stats
          of={[
            [c[0], "sourced"],
            [c[1], "selected"],
            [c[3], "replied"],
            [c[5], "submitted"]
          ]}
        />
        <Label text="Needs" n={needs.length} />
        <Cards>
          {needs.map(n => (
            <Facts key={n.i} K={K} n={n} v={DASH.cnt(n, DASH.per())[0]} unit="sourced" />
          ))}
        </Cards>
      </>
    )
  };
}

function Closes({ n }: { n: Need }) {
  const d = daysLeft(n.closes);
  return (
    <span className={d != null && d <= 10 ? "w" : ""}>
      <Icon name="calendar" size={12} />
      {n.closes ? `${n.closes}${d == null ? "" : ` · ${closesIn(d).toLowerCase()}`}` : "No closing date"}
    </span>
  );
}

function repliesPanel(K: App, X: Needs): Shown {
  const by = DASH.replies(),
    ns = X.needs.filter(n => by[n.i]),
    count = DASH.waiting(K, X),
    rest = count - ns.reduce((a, n) => a + by[n.i], 0);
  return {
    mark: mark("reply"),
    title: "Replies waiting",
    sub: "Conversations of the Inbox that wait for an answer",
    count,
    body: (
      <Cards>
        {ns.map(n => (
          <NeedCard key={n.i} K={K} n={n} v={by[n.i]} unit="waiting" />
        ))}
        {rest > 0 ? <Note icon="inbox">{`${rest} more on no open need`}</Note> : null}
        <InboxLink />
      </Cards>
    )
  };
}

function memberPanel(K: App, X: Needs, i: number): Shown {
  const b = DASH.team()[i],
    p = DASH.per(),
    ns = DASH.owned(X, b),
    c = DASH.sumOf(ns, p);
  return {
    mark: <Face who={DASH.youB(K, b)} size={36} />,
    title: DASH.youN(K, b) + (b.me ? " (you)" : ""),
    sub: [APPWORDS.role(b.lead ? "lead" : "recruiter"), (b.ind || []).join(", ")].filter(Boolean).join(" · "),
    count: c[1],
    inBody: true,
    only: { on: DASH.D.member === b.n, set: on => DASH.member(K, on ? b.n : "") },
    body: (
      <>
        <Stats
          of={[
            [c[1], "selected"],
            [DASH.waits(X)[i], "replies waiting"],
            [c[4], "at interview"]
          ]}
        />
        <Label text="Needs" n={ns.length} />
        <Cards>
          {ns.map(n => (
            <NeedCard key={n.i} K={K} n={n} v={DASH.cnt(n, p)[1]} unit="selected">
              <Fact>
                <Mini c={DASH.cnt(n, p)} />
              </Fact>
            </NeedCard>
          ))}
        </Cards>
      </>
    )
  };
}

function needPanel(K: App, X: Needs, i: number): Shown {
  const n = X.needs[i],
    p = DASH.per(),
    c = DASH.cnt(n, p),
    ran = O01NEED.lastRun(n),
    ppl = DASH.counted(n, p).people.toSorted((a, b) => b.step - a.step);
  return {
    mark: mark("briefcase"),
    title: n.need,
    sub: [n.client, n.clientTeam].filter(Boolean).join(" · "),
    count: c[0],
    inBody: true,
    need: n,
    body: (
      <>
        <Fact>
          <Mini c={c} />
          <span className="o01ds-nm">
            <NeedState n={n} />
            <Closes n={n} />
            {ran ? (
              <span>
                <Icon name="clock" size={12} />
                Last run {ran}
              </span>
            ) : null}
            <Faces who={(n.own || []).map(b => DASH.youB(K, b))} size={20} />
          </span>
        </Fact>
        {ppl.length ? (
          <>
            <Label text="People" n={ppl.length} />
            <Card padding={0} className="o01ds-nb">
              <People K={K} first={20} list={ppl} />
            </Card>
          </>
        ) : c[0] ? null : (
          <Note icon="users">Nobody in this need yet</Note>
        )}
      </>
    )
  };
}

const shown = (K: App, X: Needs, { k, a }: Panel): Shown => {
  if (k === "replies") return repliesPanel(K, X);
  if (k === "member") return memberPanel(K, X, +a);
  if (k === "need") return needPanel(K, X, +a);
  if (k === "client") return clientPanel(K, X, +a);
  if (k === "state") return statePanel(K, X, String(a));
  return stepPanel(K, X, k, +a);
};

export function SidePanel({ K, X, of }: { K: App; X: Needs; of: Panel }) {
  const s = shown(K, X, of),
    { need, only } = s,
    body = useRef<HTMLDivElement>(null),
    [more, setMore] = useState(false);
  /* a fade at the foot of the panel while more is below */
  const look = () => {
    const b = body.current;
    if (b) setMore(b.scrollHeight - b.scrollTop - b.clientHeight > 4);
  };
  useLayoutEffect(look);
  return (
    <aside className={`o01pn o01ds-pn ${more ? "o01ds-more" : ""}`} aria-label={s.title}>
      <header>
        {s.mark}
        <div className="tt">
          <b>
            {s.title}
            {s.inBody ? null : <span className="num o01ds-pc">{s.count}</span>}
          </b>
          <small>{s.sub}</small>
        </div>
        <IconButton
          variant="ghost"
          label="Close"
          tooltip="Close (Esc)"
          icon={<Icon name="x" size={16} />}
          data-s-close=""
          onClick={() => DASH.close(K)}
        />
      </header>
      {/* another figure starts at the top, with its first people */}
      <div key={`${of.k} ${of.a}`} className="o01pb o01ds-pbd" ref={body} onScroll={look}>
        {s.body}
      </div>
      <footer>
        {only ? (
          <Button
            variant="secondary"
            label={only.on ? "Show everything" : "Show only this"}
            icon={<Icon name="filter" />}
            onClick={() => only.set(!only.on)}
          />
        ) : null}
        {need ? (
          <Button
            variant="primary"
            label="Open the need"
            icon={<Icon name="briefcase" />}
            onClick={() => DASH.need(K, need)}
          />
        ) : (
          <Button variant="primary" label="Open in Needs" icon={<Icon name="briefcase" />} data-go="o01-needs" />
        )}
      </footer>
    </aside>
  );
}
