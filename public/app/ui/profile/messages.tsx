/* The Messages part: the sequence they are in, what was said, and the box that answers. With messaging connected every send is a dry run; without, nothing goes. */
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextArea } from "@astryxdesign/core/TextArea";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import "../inbox/inbox.css";
import { noAiLine, notReached } from "../ai-draft.ts";
import { SaidLine } from "../missing.tsx";
import { held, notReady, nothingConnected } from "../not-connected.ts";
import { isReal, noContact } from "../people/members.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { closed, openSequences } from "./actions.ts";
import { LANGS, type Said, ai, keepDraft, langOf, notSent, send, setLang, talkOf, writeDraft } from "./talk.ts";

type Of = { K: App; p: Person };

/** one message, as the Inbox shows it */
export const Letter = ({ K, p, m, from }: Of & { m: Said; from?: string }) => (
  <article data-ib-by={m.them ? "them" : "me"} data-ib-dry={m.dry ? "" : undefined}>
    {m.them ? <Html html={K.av(p, 28)} /> : <Icon name={m.dry ? "pencil" : "send"} size={16} />}
    <div>
      <header>
        <b>{m.by}</b>
        {m.step ? <small>{m.step}</small> : null}
        <small className="num">{m.when}</small>
      </header>
      <p>{m.text}</p>
      {m.dry && !notReady("messaging") ? (
        <small className="o01ib-dry">
          <Icon name="shield-check" size={12} /> {notSent(from)}
        </small>
      ) : null}
    </div>
  </article>
);

function Answer({ K, p }: Of) {
  const [, draw] = useState(0),
    /* read here, not passed in: typing draws this box alone */
    draft = talkOf(K, p).draft ?? "",
    mine = ai.of === p ? ai.st : null,
    said =
      mine === "sample" || mine === "fail"
        ? notReached(mine === "sample" || !isReal(K), "message")
        : mine === "wait"
          ? "Writing…"
          : "";
  return (
    <div className="pf-answer">
      <div className="o01ib-foot">
        <SegmentedControl
          size="sm"
          label={`Language of the next message ${APPBRAND.name} writes`}
          value={langOf(p)}
          onChange={to => setLang(K, p, to)}
        >
          {LANGS.map(([id, label, name]) => (
            <SegmentedControlItem key={id} value={id} label={label} data-pf-lang={id} data-tip={name} />
          ))}
        </SegmentedControl>
        <Button
          size="sm"
          variant="secondary"
          label="Write a draft"
          icon={<Icon name="sparkles" />}
          isLoading={mine === "wait"}
          data-pf-write=""
          onClick={() => writeDraft(K, p)}
        />
        {said ? (
          <small role="status" data-pf-aino="">
            {said}
          </small>
        ) : null}
      </div>
      {mine === "sample" && draft ? <Html html={AiSampleLine.html(true)} /> : null}
      <TextArea
        label={`Answer ${K.first(p)}`}
        isLabelHidden
        placeholder={`Write to ${K.first(p)}`}
        rows={3}
        value={draft}
        onChange={v => {
          keepDraft(K, p, v);
          if (ai.st === "none") ai.of = null;
          draw(n => n + 1);
        }}
        data-pf-draft=""
      />
      {mine === "none" ? <SaidLine said={noAiLine()} /> : null}
      <SaidLine said={nothingConnected("messaging")} />
      <div className="o01ib-foot">
        {notReady("messaging") ? null : (
          <small>
            <Icon name="shield-check" size={12} /> Dry run: nothing leaves {APPBRAND.name}
          </small>
        )}
        <span className="ms-end">
          <Button
            size="sm"
            variant="secondary"
            label="Send"
            icon={<Icon name="send" />}
            isDisabled={!draft.trim()}
            {...held("messaging")}
            data-tip={`From your ${APPSERVICE.networkName}`}
            data-pf-send=""
            onClick={() => send(K, p)}
          />
        </span>
      </div>
    </div>
  );
}

export function Messages({ K, p }: Of) {
  const { sequence, far, said, draft } = talkOf(K, p),
    end = useRef<HTMLDivElement>(null),
    first = K.first(p),
    stop = noContact(K, p);
  /* the last message is the one in sight */
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new message is what starts it
  useLayoutEffect(() => {
    const pane = end.current?.closest("[data-pf-pane]");
    if (pane) pane.scrollTop = pane.scrollHeight;
  }, [p, said.length]);
  return (
    <div ref={end}>
      {stop ? (
        <EmptyState
          isCompact
          headingLevel={2}
          data-pf-dnc=""
          icon={<Icon name="ban" size={20} />}
          title="Do not contact"
          description={`The CRM marks ${first} as "Do not contact". ${APPBRAND.name} offers no message, sequence or send for this person.`}
        />
      ) : null}
      {sequence ? (
        <p className="pf-seq">
          <Icon name="workflow" size={16} />
          <span>
            <b>{sequence}</b>
            <small>{far}</small>
          </span>
        </p>
      ) : null}
      {said.length ? (
        <div className="o01ib-letters">
          {said.map((m, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a message has no id and the list keeps its order
            <Letter key={i} K={K} p={p} m={m} />
          ))}
        </div>
      ) : stop ? null : (
        <EmptyState
          isCompact
          headingLevel={2}
          icon={<Icon name="message-square-dashed" size={20} />}
          title="No message yet"
          description={sequence ? undefined : `Add ${first} to a sequence. Each step is shown here before it goes.`}
          actions={
            sequence || closed(K) ? undefined : (
              <Button
                size="sm"
                variant="secondary"
                label="Add to a sequence"
                icon={<Icon name="workflow" />}
                onClick={() => openSequences(K, true)}
              />
            )
          }
        />
      )}
      {draft == null ? null : <Answer K={K} p={p} />}
    </div>
  );
}
