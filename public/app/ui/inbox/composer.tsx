/* The reply box of a conversation. What is typed is kept at once (screen-inbox.ts write), so no redraw and no reload loses it. */
import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Kbd } from "@astryxdesign/core/Kbd";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { useStop } from "../contact-marks.ts";
import { noAiLine, notReached } from "../ai-draft.ts";
import { SaidLine } from "../missing.tsx";
import { held, notReady, nothingConnected } from "../not-connected.ts";
import { INBOX } from "../screen-inbox.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import type { Of } from "./parts.tsx";
import { byMail } from "./said.ts";

/** a colleague holds it: it can be read, asked for, or answered from a conversation of one's own */
const ReadOnly = ({ K, t }: Of) => (
  <div className="o01ib-box o01ib-ro">
    <Icon name="lock" />
    <span>{INBOX.nameOf(K, INBOX.holder(t))} holds this thread. You can read it.</span>
    <Button
      variant="secondary"
      label="Ask for a hand-over"
      icon={<Icon name="user-check" />}
      data-s-ask={t.id}
      onClick={() => INBOX.askFor(K, t)}
    />
    <Button label="New thread" icon={<Icon name="plus" />} data-s-nt={t.p} onClick={() => INBOX.newThread(K, t.p)} />
  </div>
);
const aiSaid = (real: boolean | undefined, sample: boolean) => {
  const { ai } = INBOX.Q;
  if (ai === "wait") return "Writing…";
  if (ai === "fail") return notReached(!real, "reply");
  return ai === "ok" && !sample ? `Written by ${APPBRAND.name} AI` : "";
};
const by = (ch: string) =>
  ({
    ol: `Reply by ${APPSERVICE.email}`,
    web: `Reply by ${APPSERVICE.email}, to the address of the form`,
    rec: "Reply on a paid message"
  })[ch] || `Reply on ${APPSERVICE.network}`;

export function Composer({ K, t }: Of) {
  const { Q } = INBOX,
    [, draw] = useState(0),
    box = useRef<HTMLTextAreaElement>(null),
    p = K.P[t.p],
    stop = useStop(K, p, byMail(t.ch)),
    holder = INBOX.holder(t),
    text = INBOX.textOf(t),
    writing = Q.ai === "wait",
    sample = Q.ai === "ok" && !!Q.smp[t.id],
    said = aiSaid(t.real, sample),
    readOnly = holder != null && !INBOX.isMe(holder);
  /* as tall as its text, up to a third of the window */
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, innerHeight / 3)}px`;
    if (!Q.focus) return;
    Q.focus = false;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  });
  if (readOnly) return <ReadOnly K={K} t={t} />;
  /* sent: the keys of the screen work again (E, J, K) */
  const send = () => INBOX.send(K, t) && box.current?.blur();
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      send();
    } else if (e.key === "Escape") box.current?.blur();
    else return;
    e.stopPropagation();
  };
  return (
    <div className="o01ib-box" data-ib-box={Q.draft ? "draft" : ""}>
      {Q.draft ? (
        <div className="o01ib-from">
          <b>
            <Icon name="sparkles" /> Draft from {APPBRAND.name}
          </b>
          {(t.draft?.why || t.why || []).map(([does, how]) => (
            <small key={does} data-ib-why="" data-tip={how}>
              <Icon name="check" size={12} /> {does}
            </small>
          ))}
          {said ? <small role="status">{said}</small> : null}
        </div>
      ) : null}
      {Q.draft && sample ? <Html html={AiSampleLine.html(true)} /> : null}
      <TextArea
        ref={box}
        label={`Reply to ${p.short}`}
        isLabelHidden
        placeholder={`Write to ${K.first(p)}`}
        rows={2}
        value={text}
        onChange={v => {
          INBOX.write(t.id, v);
          if (Q.ai === "none") Q.ai = null;
          draw(n => n + 1);
        }}
        onKeyDown={onKeyDown}
        /* a reload finds the box as it was left */
        onFocus={() => INBOX.tab.put("focus", t.id)}
        onBlur={() => INBOX.tab.put("focus", "")}
        data-s-text=""
      />
      {Q.ai === "none" ? <SaidLine said={noAiLine()} /> : null}
      {stop ? (
        <small className="o01ib-dry" id="o01ib-stop" data-ib-stop="">
          <Icon name={byMail(t.ch) ? "mail-x" : "ban"} size={12} /> {stop}
        </small>
      ) : null}
      {notReady("messaging") ? (
        <SaidLine said={nothingConnected("messaging")} />
      ) : stop ? null : INBOX.liveReply(t) ? (
        <small className="o01ib-dry" data-s-live="">
          <Icon name="send" size={12} /> Send writes from your {APPSERVICE.networkName} now. Answering them yourself
          takes them out of any sequence they are in.
        </small>
      ) : Q.draft || text ? (
        <small className="o01ib-dry" data-ib-goes="">
          <Icon name="shield-check" size={12} /> {INBOX.dry(t.ch)}
        </small>
      ) : null}
      <div className="o01ib-foot">
        <small data-ib-by-channel="" data-tip={by(t.ch)}>
          <Icon name={INBOX.CH[t.ch].icon} /> <span>{by(t.ch)}</span>
        </small>
        <SegmentedControl
          size="sm"
          label="Language of the next draft"
          value={INBOX.langOf(t)}
          onChange={v => INBOX.setLang(K, t, v)}
        >
          {INBOX.LANGS.map(([id, name]) => (
            <SegmentedControlItem
              key={id}
              value={id}
              label={name}
              data-s-lang={id}
              data-tip={id === INBOX.ownLang(t) ? `${name}, like the reply` : `Write the next draft in ${name}`}
            />
          ))}
        </SegmentedControl>
        <span className="ms-end">
          <IconButton
            size="sm"
            variant="ghost"
            label="Attach a file"
            tooltip="Attach a file"
            icon={<Icon name="paperclip" />}
            onClick={() => K.toast("A file goes with a connected account: none is connected (sample)")}
          />
          {Q.draft ? (
            <>
              <Button size="sm" variant="ghost" label="Discard" data-s-undraft="" onClick={() => INBOX.discard(K, t)} />
              {[
                ["shorter", "Shorter", "scissors"],
                ["friendly", "Another", "refresh-cw"]
              ].map(([tone, label, icon]) => (
                <Button
                  key={tone}
                  size="sm"
                  variant="secondary"
                  label={label}
                  icon={<Icon name={icon} />}
                  isDisabled={writing}
                  data-s-suggest={tone}
                  onClick={() => INBOX.suggest(K, t, tone)}
                />
              ))}
            </>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              label="Draft"
              tooltip={`Put ${APPBRAND.name}'s draft in the box`}
              icon={<Icon name="sparkles" />}
              endContent={<Kbd keys="u" />}
              data-s-draft=""
              onClick={() => INBOX.draft(K, t, true)}
            />
          )}
          <Button
            size="sm"
            variant="primary"
            label="Send"
            icon={<Icon name="send" />}
            tooltip={/Mac|iPhone|iPad/.test(navigator.userAgent) ? "Send (⌘ Enter)" : "Send (Ctrl Enter)"}
            isLoading={Q.sending}
            {...(stop ? { isDisabled: true, "aria-describedby": "o01ib-stop" } : held("messaging"))}
            data-s-send=""
            onClick={send}
          />
        </span>
      </div>
    </div>
  );
}
