/* The Inbox as React draws it, as tall as the window: the painting with who waits and the filters, and under it the list, the
   conversation and what stands beside it, each scrolling on its own. screen-inbox.ts holds the state; every control calls it. */
import { useEffect } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Blank, Head, plus } from "../../_kit/react/page.tsx";
import { Logo } from "../need-parts.tsx";
import { INBOX } from "../screen-inbox.ts";
import { APPSERVICE } from "../words.ts";
import { Threads } from "./list.tsx";
import { Sign } from "./parts.tsx";
import { Profile } from "./profile.tsx";
import { Conversation, OtherThread } from "./thread.tsx";
import { waitsSaid } from "./times.ts";
import { AddToNeed, NewThread } from "./windows.tsx";
import "./inbox.css";

function Filters({ K }: { K: App }) {
  const { Q } = INBOX,
    X = INBOX.data(K),
    f = INBOX.filters(K),
    many = (n: number) => plus(n, "thread");
  return (
    <>
      <div className="o01ib-turns">
        <SegmentedControl label="Whose turn" value={Q.turn} onChange={turn => INBOX.set(K, { turn })}>
          {f.turn.map(({ id, label, n }) => (
            <SegmentedControlItem key={id} value={id} label={`${label} ${n}`} data-s-turn={id} />
          ))}
        </SegmentedControl>
      </div>
      <Selector
        containerClassName="o01ib-pick"
        label="Need"
        isLabelHidden
        variant="secondary"
        hasSearch={f.need.length > 10}
        value={String(Q.need ?? "all")}
        onChange={v => INBOX.set(K, { need: v === "all" ? null : Number(v) })}
        options={[
          { value: "all", label: "Any need" },
          ...f.need.map(({ need, n }) => ({
            value: String(need.i),
            label: need.need,
            description: `${X.needClosed(need)?.text ?? need.client} · ${many(n)}`,
            icon: <Logo K={K} n={need} size="xs" />
          }))
        ]}
        data-ib-filter="need"
      />
      <Selector
        containerClassName="o01ib-pick"
        label="Channel"
        isLabelHidden
        variant="secondary"
        value={Q.ch}
        onChange={ch => INBOX.set(K, { ch })}
        options={[
          { value: "all", label: "Any channel" },
          ...f.ch.map(({ id, label, n, ...sign }) => ({
            value: id,
            label,
            description: many(n),
            icon: <Sign {...sign} />
          }))
        ]}
        data-ib-filter="channel"
      />
      <Selector
        containerClassName="o01ib-pick"
        label="Held by"
        isLabelHidden
        variant="secondary"
        hasSearch={f.who.length > 10}
        value={String(Q.who ?? "all")}
        onChange={v => INBOX.pickWho(K, v)}
        options={[
          { value: "all", label: "Held by anyone" },
          ...f.who.map(({ id, label, n }) => ({ value: id, label, description: many(n) }))
        ]}
        data-ib-filter="who"
      />
      {INBOX.filtered() ? (
        <Button
          variant="secondary"
          label="Clear filters"
          icon={<Icon name="x" />}
          data-s-clear=""
          onClick={() => INBOX.clear(K)}
        />
      ) : null}
      <div className="o01ib-find ms-end">
        <TextInput
          label="Find a person"
          isLabelHidden
          placeholder="Find a person"
          startIcon={<Icon name="search" />}
          hasClear
          value={Q.q}
          onChange={q => INBOX.set(K, { q })}
          data-s-find=""
        />
      </div>
    </>
  );
}

/** no conversation at all: what comes here, and the accounts that bring it */
function First({ K }: { K: App }) {
  const on = INBOX.accounts(),
    all = on.network && on.email,
    state = INBOX.reading();
  return (
    <Blank
      data-e29-empty="inbox"
      title="No conversation yet"
      said={`The replies to your messages arrive here, from ${APPSERVICE.network} and from your mailbox.${all ? " Both are connected." : ""}`}
      does={
        state === "fail" || all ? null : (
          <>
            {on.network ? null : (
              <Button
                label={`Connect ${APPSERVICE.network}`}
                icon={<Sign icon="share-2" logo={APPSERVICE.networkLogo} />}
                data-go="o01-connections"
                data-e29-conn="network"
              />
            )}
            {on.email ? null : (
              <Button
                label="Connect your mailbox"
                icon={<Icon name="mail" />}
                data-go="o01-connections"
                data-e29-conn="email"
              />
            )}
          </>
        )
      }
    >
      {state === "fail" ? (
        <Banner
          status="error"
          title="Your replies could not be read"
          endContent={<Button size="sm" label="Try again" onClick={() => INBOX.readAgain(K)} />}
        />
      ) : null}
    </Blank>
  );
}
/** the app's own conversations are being read: the shape of the list, never "nothing here" too early */
const Reading = () => (
  <div className="ms-screen">
    <Head title="Reading your conversations" />
    <div className="o01ib-wait" role="status" aria-label="Reading your conversations">
      {["a", "b", "c", "d", "e", "f"].map(id => (
        <Skeleton key={id} height={56} />
      ))}
    </div>
  </div>
);

/** no conversation is open */
function Rest({ K }: { K: App }) {
  const wait = INBOX.count().length;
  return (
    <EmptyState
      className="o01ib-rest"
      headingLevel={2}
      icon={<Icon name={wait ? "inbox" : "check-check"} size={22} />}
      title={wait ? "Pick a conversation" : "Nothing to answer"}
      description={wait ? "Those that wait on you stand first in the list." : "The next replies land here."}
      actions={
        !wait && INBOX.filtered() ? (
          <Button
            variant="secondary"
            label="See every thread"
            icon={<Icon name="inbox" />}
            data-ib-every=""
            onClick={() => INBOX.clear(K)}
          />
        ) : null
      }
    />
  );
}

const Inbox: ScreenView = ({ K, state }) => {
  const t = INBOX.open(K, state),
    { Q } = INBOX,
    other = INBOX.thread(Q.beside);
  useEffect(INBOX.readAccounts, []);
  if (INBOX.isEmpty(K)) return INBOX.reading() === "wait" ? <Reading /> : <First K={K} />;
  /* each person who waits on the reader, with their longest wait */
  const late = new Map<number, number | null>();
  for (const x of INBOX.count()) late.set(x.p, Math.max(late.get(x.p) ?? 0, INBOX.waited(x) ?? 0) || null);
  const people = late.size,
    said = waitsSaid([...late.values()].filter(m => m != null)),
    side = t && Q.prof ? <Profile key={t.id} K={K} t={t} /> : other ? <OtherThread K={K} t={other} /> : null;
  return (
    <div className={`ms-screen o01ib-screen ${t ? "one" : ""}`}>
      <Head
        title={people ? `${people} ${people === 1 ? "person waits" : "people wait"} on you` : "Nobody waits on you"}
        said={[said, INBOX.data(K).real ? "" : "sample conversations"].filter(Boolean).join(" · ") || null}
      >
        <Filters K={K} />
      </Head>
      <div className={`o01ib-desk ${side ? "with" : ""}`}>
        <Threads K={K} />
        {t ? <Conversation key={t.id} K={K} t={t} /> : <Rest K={K} />}
        {side}
      </div>
      {t && Q.add ? <AddToNeed K={K} t={t} /> : null}
      {Q.nt ? <NewThread K={K} nt={Q.nt} /> : null}
    </div>
  );
};

export default Inbox;
