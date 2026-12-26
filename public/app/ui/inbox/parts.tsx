/* What the parts of the Inbox share: who holds a conversation, its channel and need, its messages. */
import { hueOf } from "../../_kit/mark.ts";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import type { App, Need } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import type { Who } from "../inbox-team.ts";
import { Logo } from "../need-parts.tsx";
import { INBOX } from "../screen-inbox.ts";
import { ServiceMark } from "../service-mark.tsx";
import { ageOf } from "./times.ts";
import type { Channel as Look, Thread } from "./types.ts";

export type Of = { K: App; t: Thread };

const Mate = ({ K, who, size }: { K: App; who: Who | undefined; size: 20 | 28 }) => (
  <Avatar
    name={INBOX.isMe(who) ? INBOX.myName(K) : INBOX.nameOf(K, who)}
    size={size}
    tooltip={false}
    className={INBOX.isMe(who) ? "ms-me" : ""}
    data-hue={INBOX.isMe(who) ? undefined : hueOf(INBOX.nameOf(K, who))}
  />
);
/** who of the team holds it; only another than the reader is drawn */
export function Holder({ K, t }: Of) {
  const who = INBOX.holder(t),
    held = INBOX.held(K, t);
  return (
    <span
      className="o01ib-hold"
      data-held={who == null ? "nobody" : INBOX.isMe(who) ? "me" : "colleague"}
      role="img"
      aria-label={held}
      data-tip={held}
    >
      {who == null ? (
        <Icon name="user-round-plus" size={12} />
      ) : INBOX.isMe(who) ? null : (
        <Mate K={K} who={who} size={20} />
      )}
    </span>
  );
}
/** the service's own logo when it brings one */
export const Sign = ({ icon, logo, size = 16 }: Pick<Look, "icon" | "logo"> & { size?: number }) =>
  logo ? <ServiceMark {...logo} size={size} /> : <Icon name={icon} size={size} />;
export const Channel = ({ t }: { t: Thread }) => {
  const c = INBOX.CH[t.ch];
  return (
    <span className="o01ib-ch" data-ib-channel="" data-tip={c.name} role="img" aria-label={c.name}>
      <Sign {...c} />
    </span>
  );
};
export function Closed({ K, need }: { K: App; need: Need | null }) {
  const c = need && INBOX.data(K).needClosed(need);
  return c ? <Badge className={c.tone === "ink" ? "ms-ink" : ""} label={c.text} data-ib-closed="" /> : null;
}
/** the three things every conversation names: its channel, its need, who holds it */
export function Facts({ K, t }: Of) {
  const n = INBOX.needOf(t);
  return (
    <span className="o01ib-facts" data-ib-facts="">
      <Channel t={t} />
      {n ? <Logo K={K} n={n} size="xs" /> : null}
      <span className={n ? "" : "z"} data-ib-need="" data-tip={n ? `${n.need}, ${n.client}` : "Not in a need yet"}>
        {n ? n.need : "No need yet"}
      </span>
      <Closed K={K} need={n} />
      <Holder K={K} t={t} />
    </span>
  );
}
/** whose turn it is, and how long the person has waited */
export const Turn = ({ K, t }: Of) => {
  const whose = INBOX.turnOf(t),
    min = INBOX.waited(t);
  return (
    <span className={`o01ib-turn ${whose === "me" ? "w" : ""}`} data-ib-turn={whose}>
      {INBOX.turn(K, t)}
      {min == null ? "" : ` · ${ageOf(min)}`}
    </span>
  );
};

/** one message, signed: who wrote it, to whom, when, and its channel when it is not the conversation's own */
function Letter({ K, t, i }: Of & { i: number }) {
  const m = t.msgs[i],
    p = K.P[t.p],
    theirs = m.by === "them",
    via = INBOX.viaOf(t, i);
  return (
    <article data-ib-by={theirs ? "them" : INBOX.isMe(m.by) ? "me" : "colleague"}>
      {theirs ? <Html html={K.av(p, 28)} /> : <Mate K={K} who={m.by} size={28} />}
      <div>
        <header>
          <b>{theirs ? p.short : INBOX.isMe(m.by) ? "You" : INBOX.nameOf(K, m.by)}</b>
          <small>to {INBOX.toOf(K, t, i)}</small>
          {via ? (
            <small>
              <Sign {...via} size={12} /> {via.name}
            </small>
          ) : null}
          <small className="num">{m.at}</small>
          {m.tr ? (
            <small>
              <Icon name="languages" size={12} /> Written in {t.lang}, shown in English
            </small>
          ) : null}
        </header>
        <p>{m.t}</p>
        {m.note ? (
          <small className="o01ib-dry" data-ib-undelivered="">
            <Icon name="circle-alert" size={12} /> {m.note}
          </small>
        ) : null}
        {m.file ? (
          <div className="o01ib-file" data-ib-file="">
            <Icon name="file-text" size={18} />
            <span>
              <b>{m.file[0]}</b>
              <small>{m.file[1]}</small>
            </span>
            <Button
              size="sm"
              variant="secondary"
              label="Open"
              onClick={() => K.toast("The CV comes with a connected account: this one is a sample")}
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}
/** what was written here in a dry run: nothing left the app */
const Unsent = ({ K, t }: Of) =>
  (INBOX.entry(t).replies || []).map(({ by = 0, ...r }, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a reply is known by its place, none is ever taken away
    <article key={i} data-ib-by={INBOX.isMe(by) ? "me" : "colleague"} data-ib-dry="">
      <Mate K={K} who={by} size={28} />
      <div>
        <header>
          <b>{INBOX.isMe(by) ? "You" : INBOX.nameOf(K, by)}</b>
          <small>to {K.first(K.P[t.p])}</small>
          <small className="num">{INBOX.writtenOn(r)}</small>
        </header>
        <p>{r.t}</p>
        <small className="o01ib-dry">
          <Icon name="shield-check" size={12} /> {INBOX.isMe(by) ? INBOX.dry(r.ch || t.ch) : "Not sent: dry run."}
        </small>
      </div>
    </article>
  ));
export const Letters = ({ K, t }: Of) => (
  <div className="o01ib-letters">
    {t.msgs.map((m, i) =>
      m.day ? (
        // biome-ignore lint/suspicious/noArrayIndexKey: a line is known by its place
        <div key={i} className="o01ib-day">
          {m.day}
        </div>
      ) : (
        // biome-ignore lint/suspicious/noArrayIndexKey: a line is known by its place
        <Letter key={i} K={K} t={t} i={i} />
      )
    )}
    <Unsent K={K} t={t} />
  </div>
);
export const Stands = ({ K, t }: Of) => (
  <p className="o01ib-stands" role="status">
    <Icon name="clock" size={13} />
    <span>{INBOX.stateLine(K, t)}</span>
  </p>
);
export const NewThreadRow = ({ K, p }: { K: App; p: number }) => (
  <Button
    size="sm"
    variant="ghost"
    className="o01ib-start"
    icon={<Icon name="plus" />}
    label={`New thread with ${K.first(K.P[p])}`}
    data-s-nt={p}
    onClick={() => INBOX.newThread(K, p)}
  />
);
