/* The list of the Inbox: the people, each with their conversations, those that wait on the reader first. */
import { useLayoutEffect, useRef } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Kbd } from "@astryxdesign/core/Kbd";
import { List, ListItem } from "@astryxdesign/core/List";
import { VisuallyHidden } from "@astryxdesign/core/VisuallyHidden";
import type { App } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { INBOX } from "../screen-inbox.ts";
import { size } from "../needs/angles.ts";
import { Facts, NewThreadRow, type Of } from "./parts.tsx";
import { meansOf } from "./said.ts";
import { ageOf, asleep } from "./times.ts";
import type { Thread } from "./types.ts";

/** how long the person has waited, against the longest wait of the Inbox; the time of the last message when nobody waits */
function When({ t }: { t: Thread }) {
  const min = INBOX.waited(t),
    hours = (m: number) => m / 60;
  if (min == null) return <small className="num">{asleep(INBOX.entry(t), t.since) ? "Snoozed" : t.time}</small>;
  return (
    <small className={`o01ib-late num ${INBOX.turnOf(t) === "me" ? "w" : ""}`} data-ib-late="">
      <i aria-hidden="true" style={{ "--v": size(hours(min), hours(INBOX.longest())) }} />
      {ageOf(min)}
    </small>
  );
}
/** whose turn it is; on the reader's own conversations the wait already says it */
function Whose({ K, t }: Of) {
  const whose = INBOX.turnOf(t),
    said = INBOX.turn(K, t);
  if (whose === "me" && INBOX.holder(t) != null)
    return (
      <VisuallyHidden>
        <span data-ib-turn={whose}>{said}</span>
      </VisuallyHidden>
    );
  return (
    <span className="o01ib-turn" data-ib-turn={whose}>
      {said}
    </span>
  );
}
const Name = ({ K, t, unread, quiet }: Of & { unread: boolean; quiet?: boolean }) => (
  <span className="o01ib-name">
    <b className={unread ? "un" : ""}>{K.P[t.p].short}</b>
    {quiet ? null : <When t={t} />}
    {unread ? <i className="o01ib-dot" role="img" aria-label="Unread" /> : null}
  </span>
);
/** one conversation; under its person when they have several */
function Line({ K, t, under }: Of & { under?: boolean }) {
  const c = INBOX.entry(t),
    said = INBOX.last(K, t),
    note = t.msgs.at(-1)?.note,
    means = INBOX.waited(t) == null ? "" : meansOf(t);
  return (
    <ListItem
      className={`o01ib-line ${under ? "under" : ""} ${INBOX.Q.beside === t.id ? "beside" : ""}`}
      startContent={under ? undefined : <Html html={K.av(K.P[t.p], 32)} />}
      label={
        under ? (
          <span className="o01ib-name">
            <Facts K={K} t={t} />
            <When t={t} />
            {c.unread ? <i className="o01ib-dot" role="img" aria-label="Unread" /> : null}
          </span>
        ) : (
          <Name K={K} t={t} unread={!!c.unread} />
        )
      }
      description={
        <span className="o01ib-sub">
          {under ? null : <Facts K={K} t={t} />}
          <span className="o01ib-last">
            <Whose K={K} t={t} />
            <span>
              {means ? <b data-ib-means="">{means}: </b> : null}
              {note ? <b data-ib-undelivered="">{note} </b> : null}
              {said?.by ? `${said.by}: ` : ""}
              {said?.text}
            </span>
          </span>
        </span>
      }
      isSelected={INBOX.Q.sel === t.id}
      onClick={() => INBOX.go(K, t.id)}
      data-s-th={t.id}
      data-ib-under={under ? "" : undefined}
    />
  );
}
/** a person with several conversations: the one that waits the most speaks for them until they are unfolded */
function Person({ K, p, ts }: { K: App; p: number; ts: Thread[] }) {
  const open = INBOX.Q.open.has(p),
    turns = ["me", "col", "cand"],
    first = ts.toSorted((a, b) => turns.indexOf(INBOX.turnOf(a)) - turns.indexOf(INBOX.turnOf(b)))[0];
  return (
    <>
      <ListItem
        className="o01ib-line"
        startContent={<Html html={K.av(K.P[p], 32)} />}
        label={<Name K={K} t={first} unread={!open && ts.some(t => INBOX.entry(t).unread)} quiet={open} />}
        description={
          <span className="o01ib-last">
            <span>{ts.length} threads</span>
            {open ? null : <Whose K={K} t={first} />}
          </span>
        }
        endContent={
          <>
            <VisuallyHidden>{open ? "Unfolded" : "Folded"}</VisuallyHidden>
            <Icon name={open ? "chevron-down" : "chevron-right"} />
          </>
        }
        onClick={() => INBOX.fold(K, p)}
        data-s-fold={p}
      />
      {open ? ts.map(t => <Line key={t.id} K={K} t={t} under />) : null}
      {open ? (
        <li className="o01ib-under">
          <NewThreadRow K={K} p={p} />
        </li>
      ) : null}
    </>
  );
}

export function Threads({ K }: { K: App }) {
  const { Q } = INBOX,
    groups = INBOX.groups(K),
    box = useRef<HTMLDivElement>(null),
    hidden = !!Q.sel && !groups.some(g => g.ts.some(t => t.id === Q.sel)),
    mine = INBOX.count().length;
  /* the place in the list is the tab's: it comes back after a reload and after another screen */
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = Number(INBOX.tab.get("top")) || 0;
  }, []);
  /* a key moved the selection out of sight */
  // biome-ignore lint/correctness/useExhaustiveDependencies: the open conversation is what starts it
  useLayoutEffect(() => {
    box.current?.querySelector("[data-s-th][data-selected]")?.scrollIntoView({ block: "nearest" });
  }, [Q.sel]);
  return (
    <section className="o01ib-list" aria-label="Threads, by person" data-ib-list="" data-n-me={mine}>
      <div className="o01ib-scroll" ref={box} onScroll={e => INBOX.tab.put("top", String(e.currentTarget.scrollTop))}>
        {INBOX.reading() === "fail" ? (
          <Banner
            status="error"
            title="Your replies could not be read"
            endContent={<Button size="sm" label="Try again" onClick={() => INBOX.readAgain(K)} />}
          />
        ) : null}
        {hidden ? (
          <p className="o01ib-hidden" role="status">
            <span>The open thread is hidden by the filters.</span>
            <Button size="sm" variant="ghost" label="Show it" data-s-show="" onClick={() => INBOX.clear(K)} />
          </p>
        ) : null}
        {groups.length ? (
          <List>
            {groups.map(g =>
              g.ts.length === 1 ? <Line key={g.p} K={K} t={g.ts[0]} /> : <Person key={g.p} K={K} p={g.p} ts={g.ts} />
            )}
          </List>
        ) : (
          <EmptyState
            isCompact
            headingLevel={2}
            icon={<Icon name={Q.q ? "search-x" : "inbox"} size={20} />}
            title={
              Q.q
                ? "No thread holds these words"
                : Q.turn === "me"
                  ? "Nothing waits here"
                  : "No thread with these filters"
            }
          />
        )}
      </div>
      <footer>
        <Kbd keys="j" /> <Kbd keys="k" /> move
      </footer>
    </section>
  );
}
