/* The open conversation, and another one of the same person read beside it. */
import { useLayoutEffect, useRef } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Kbd } from "@astryxdesign/core/Kbd";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { Selector } from "@astryxdesign/core/Selector";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Side } from "../../_kit/react/side.tsx";
import { Logo } from "../need-parts.tsx";
import { INBOX } from "../screen-inbox.ts";
import { Composer } from "./composer.tsx";
import { Channel, Facts, Letters, type Of, Stands, Turn } from "./parts.tsx";
import { isOpenNeed } from "./stored.ts";

/** the need of the conversation with the person's score, or what is known without one; a click opens the profile */
function NeedChip({ K, t }: Of) {
  const n = INBOX.needOf(t),
    p = K.P[t.p],
    fits = INBOX.couldFit(t),
    others = n ? 0 : INBOX.needsOf(K, p).length,
    score = isOpenNeed(INBOX.data(K), n || fits) ? p.score : null,
    words = n
      ? n.need
      : others
        ? `No need on this thread, in ${others} need${others > 1 ? "s" : ""}`
        : fits
          ? `Not in a need, could fit ${fits.need}`
          : "Not in a need";
  return (
    <Press
      label={score != null && !others ? `${words}, score ${score}` : words}
      className="o01ib-need"
      data-s-prof=""
      data-ib-chip={n ? "need" : "none"}
      onClick={() => toggle({ K, t })}
    >
      {n ? <Logo K={K} n={n} size="xs" /> : null}
      <span className={`o01ib-need-n ${n ? "" : "z"}`}>{words}</span>
      {score != null && !others ? <b className="num">{score}</b> : null}
    </Press>
  );
}
const toggle = ({ K }: Of) => INBOX.set(K, { prof: !INBOX.Q.prof });

/** who of the team holds it; another pick hands it over */
const HeldBy = ({ K, t }: Of) => {
  const team = INBOX.folk(K),
    who = INBOX.holder(t);
  return (
    <Selector
      label="Held by"
      isLabelHidden
      size="sm"
      variant="secondary"
      placeholder={INBOX.held(K, t)}
      value={team.some(([id]) => id === who) ? String(who) : undefined}
      options={team.map(([id, b]) => ({ value: String(id), label: INBOX.isMe(id) ? "You" : b.n }))}
      renderValue={() => INBOX.held(K, t)}
      hasSearch={team.length > 10}
      onChange={id => INBOX.handOver(K, t, id)}
      data-ib-held=""
    />
  );
};

function Top({ K, t }: Of) {
  const { Q } = INBOX,
    p = K.P[t.p],
    c = INBOX.entry(t),
    others = INBOX.threadsOf(t.p).filter(x => x.id !== t.id);
  return (
    <header className="o01ib-top" data-ib-top="">
      <Button
        className="o01ib-back"
        size="sm"
        variant="secondary"
        label="List"
        aria-label="Back to the list"
        icon={<Icon name="arrow-left" />}
        data-s-list=""
        onClick={() => INBOX.set(K, { beside: null, prof: false })}
      />
      <Html html={K.av(p, 36)} />
      <div className="o01ib-who">
        <Press
          label={p.short}
          className="ms-open"
          data-s-prof=""
          aria-expanded={Q.prof}
          onClick={() => toggle({ K, t })}
        >
          {p.short}
        </Press>
        <span className="o01ib-facts">
          <Channel t={t} />
          <small>{INBOX.CH[t.ch].name}</small>
          <NeedChip K={K} t={t} />
        </span>
      </div>
      <div className="o01ib-does">
        <HeldBy K={K} t={t} />
        {others.length ? (
          <DropdownMenu
            button={{
              label: `Read beside ${others.length}`,
              size: "sm",
              variant: "secondary",
              icon: <Icon name="columns-2" />
            }}
            alignment="end"
            items={others.map(o => ({
              id: o.id,
              label: <Facts K={K} t={o} />,
              description: <Turn K={K} t={o} />,
              onClick: () => INBOX.set(K, { beside: o.id, prof: false })
            }))}
          />
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          label="Profile"
          icon={<Icon name="user" />}
          aria-pressed={Q.prof}
          data-s-prof=""
          onClick={() => toggle({ K, t })}
        />
        {c.status === "done" ? (
          <Button
            size="sm"
            variant="secondary"
            label="Reopen"
            icon={<Icon name="rotate-ccw" />}
            data-s-reopen=""
            onClick={() => INBOX.reopen(K, t)}
          />
        ) : (
          <Button
            size="sm"
            variant="secondary"
            label="Done"
            icon={<Icon name="check" />}
            endContent={<Kbd keys="e" />}
            isDisabled={!INBOX.waits(t)}
            data-s-done=""
            onClick={() => INBOX.done(K)}
          />
        )}
        <MoreMenu
          size="sm"
          variant="secondary"
          alignment="end"
          label="More actions"
          icon={<Icon name="ellipsis" />}
          items={[
            {
              label: "Mark as unread",
              icon: <Icon name="mail" />,
              onClick: () => INBOX.change(K, t, { unread: true }, "marked as unread.", true)
            },
            {
              label: c.snooze ? "Wake now" : "Snooze until tomorrow 09:00",
              icon: <Icon name="alarm-clock" />,
              onClick: () => INBOX.snooze(K, t)
            },
            {
              label: c.archived ? "Back to the inbox" : "Archive",
              icon: <Icon name={c.archived ? "archive-restore" : "archive"} />,
              onClick: () => INBOX.archive(K, t)
            }
          ]}
        />
      </div>
    </header>
  );
}

export function Conversation({ K, t }: Of) {
  const n = INBOX.needOf(t),
    replies = INBOX.entry(t).replies?.length || 0,
    end = useRef<HTMLDivElement>(null);
  /* the letters are laid from the bottom (inbox.css), so a box that grows never hides the last one; one just written is shown */
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new message is what starts it
  useLayoutEffect(() => {
    end.current?.scrollTo(0, 0);
  }, [replies, t.msgs.length]);
  return (
    <section className="o01ib-conv" aria-label={`Thread with ${K.P[t.p].short}`} data-ib-conversation="">
      <Top K={K} t={t} />
      <Stands K={K} t={t} />
      <div className="o01ib-scroll o01ib-end" ref={end}>
        {t.msgs.length || replies ? (
          <Letters K={K} t={t} />
        ) : (
          <EmptyState
            className="o01ib-new"
            isCompact
            headingLevel={2}
            data-ib-new=""
            icon={<Icon name="mail-plus" size={20} />}
            title={`A new thread on ${INBOX.CH[t.ch].name}${n ? ` for ${n.need}` : ""}`}
            description="Write the first message below."
          />
        )}
      </div>
      <Composer K={K} t={t} />
    </section>
  );
}

/** read-only, never merged with the open one */
export function OtherThread({ K, t }: Of) {
  const who = INBOX.holder(t),
    mine = INBOX.isMe(who),
    title = mine ? "Your other thread" : `${who == null ? "Nobody" : INBOX.nameOf(K, who)}'s thread`;
  return (
    <Side
      className="o01ib-beside"
      label={`${title}, read beside`}
      title={title}
      sub={<Facts K={K} t={t} />}
      end={<Badge label="Read-only" />}
      onClose={() => INBOX.set(K, { beside: null })}
      footer={
        <>
          {who != null && !mine ? (
            <Button
              variant="secondary"
              label="Ask for a hand-over"
              icon={<Icon name="user-check" />}
              data-s-ask={t.id}
              onClick={() => INBOX.askFor(K, t)}
            />
          ) : null}
          <Button
            variant="secondary"
            label="Open it"
            tooltip="Open as the main thread"
            icon={<Icon name="arrow-left-right" />}
            data-s-main={t.id}
            onClick={() => INBOX.go(K, t.id)}
          />
        </>
      }
    >
      <Stands K={K} t={t} />
      {t.msgs.length || INBOX.entry(t).replies?.length ? (
        <Letters K={K} t={t} />
      ) : (
        <EmptyState isCompact headingLevel={3} title="No message yet in this thread" />
      )}
    </Side>
  );
}
