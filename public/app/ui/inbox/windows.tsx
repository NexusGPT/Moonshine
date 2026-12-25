/* The two windows over the Inbox: a new conversation with a person, and the need a person joins. */
import type { ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import type { App, Need } from "../../../../src/screen-types.ts";
import { Faces, Icon, Score } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { useStop } from "../contact-marks.ts";
import { Logo } from "../need-parts.tsx";
import { INBOX } from "../screen-inbox.ts";
import { APPBRAND } from "../words.ts";
import { byMail } from "./said.ts";
import { isOpenNeed } from "./stored.ts";
import type { Starting } from "./types.ts";
import type { Of } from "./parts.tsx";

const Needs = (props: {
  K: App;
  value: number | null;
  onPick: (at: number) => void;
  sub?: (n: Need) => string;
  end?: (n: Need) => ReactNode;
}) => (
  <RadioList label="Need" value={String(props.value ?? "")} onChange={v => props.onPick(Number(v))}>
    {INBOX.data(props.K)
      .openNeeds()
      .map(({ n }) => (
        <RadioListItem
          key={n.i}
          value={String(n.i)}
          label={n.need}
          description={props.sub ? props.sub(n) : n.client}
          startContent={
            <span className="o01ib-mark">
              <Logo K={props.K} n={n} size="sm" />
            </span>
          }
          endContent={props.end?.(n)}
          data-s-pick={n.i}
        />
      ))}
  </RadioList>
);

/** the kinds a new conversation can start on */
const STARTS = ["li", "rec", "ol"];

export function NewThread({ K, nt }: { K: App; nt: Starting }) {
  const close = () => INBOX.set(K, { nt: null }),
    mail = useStop(K, K.P[nt.p], true),
    elsewhere = useStop(K, K.P[nt.p], false),
    stop = (ch: string) => (byMail(ch) ? mail : elsewhere),
    taken = (ch: string) => INBOX.taken(nt.p, ch, nt.need),
    from = (ch: string) => `From your ${byMail(ch) ? "email" : "network"}`;
  return (
    <Window
      className="o01ib-win"
      title={`New thread with ${K.first(K.P[nt.p])}`}
      sub="Nothing is sent. The thread opens empty, held by you."
      width={520}
      onClose={close}
      footer={
        <span className="ms-end">
          <Button variant="secondary" label="Cancel" onClick={close} />
          <Button
            variant="primary"
            label="Start the thread"
            isDisabled={!!stop(nt.ch) || taken(nt.ch) || nt.need == null}
            data-s-ntok=""
            onClick={() => INBOX.startThread(K)}
          />
        </span>
      }
    >
      <div className="o01ib-nt">
        <RadioList label="Channel" value={nt.ch} onChange={ch => INBOX.set(K, { nt: { ...nt, ch } })}>
          {STARTS.map(ch => (
            <RadioListItem
              key={ch}
              value={ch}
              label={INBOX.CH[ch].name}
              description={stop(ch) || (taken(ch) ? "You already hold this thread for this need" : from(ch))}
              startContent={
                <span className="o01ib-mark">
                  <Icon name={INBOX.CH[ch].icon} size={16} />
                </span>
              }
              isDisabled={!!stop(ch) || taken(ch)}
              data-s-ntch={ch}
            />
          ))}
        </RadioList>
        <Needs K={K} value={nt.need} onPick={need => INBOX.set(K, { nt: { ...nt, need } })} />
      </div>
    </Window>
  );
}

export function AddToNeed({ K, t }: Of) {
  const X = INBOX.data(K),
    p = K.P[t.p],
    { pick } = INBOX.Q,
    close = () => INBOX.set(K, { add: false, pick: null });
  return (
    <Window
      className="o01ib-win"
      title={`Add ${K.first(p)} to a need`}
      sub={`Nothing is sent. The person joins the need as Selected, then ${APPBRAND.name} reads the profile.`}
      width={560}
      onClose={close}
      footer={
        <span className="ms-end">
          <Button variant="secondary" label="Cancel" onClick={close} />
          <Button
            variant="primary"
            label={pick == null ? "Pick a need" : `Add to ${X.needs[pick].need}`}
            isDisabled={pick == null}
            data-s-addok=""
            onClick={() => INBOX.add(K, t)}
          />
        </span>
      }
    >
      <Needs
        K={K}
        value={pick}
        onPick={at => INBOX.set(K, { pick: at })}
        sub={n => [n.client, n.clientTeam].filter(Boolean).join(" · ")}
        end={n => (
          <span className="o01ib-pickend">
            <Faces who={n.own || []} size={20} />
            {isOpenNeed(X, n) ? <Score of={p} /> : null}
          </span>
        )}
      />
    </Window>
  );
}
