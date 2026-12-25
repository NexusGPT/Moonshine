/* One step in the editor: its channel, its wait, its text with the variables in it, and the preview for one person. */
import { useLayoutEffect, useRef } from "react";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App } from "../../../../src/screen-types.ts";
import { Face, Html, Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { noAiLine } from "../ai-draft.ts";
import { SaidLine } from "../missing.tsx";
import { held, notReady, nothingConnected } from "../not-connected.ts";
import { SEQ } from "../screen-sequences.ts";
import type { Seq } from "./types.ts";
import { APPBRAND, APPSENDING, APPSERVICE } from "../words.ts";
import { Channel, Rich } from "./parts.tsx";

type Of = { K: App; s: Seq };

/* ---- the text: the page's own editable field, with each variable as one word the caret steps over ---- */
const variable = (k: string) => {
  const el = document.createElement("span");
  el.className = "o01sq-var";
  el.contentEditable = "false";
  el.dataset.v = k;
  el.textContent = SEQ.VARS[k];
  return el;
};
/** the text in the field, its variables written as {first} */
const read = (el: Node): string => {
  let s = "";
  for (const n of el.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) s += n.textContent;
    else if (n instanceof HTMLElement && n.dataset.v) s += `{${n.dataset.v}}`;
    else if (n.nodeName === "BR") s += "\n";
    else if (n.nodeName === "DIV" || n.nodeName === "P") s += (s && !s.endsWith("\n") ? "\n" : "") + read(n);
    else s += n.textContent;
  }
  return s;
};
const draw = (el: HTMLElement, text: string) =>
  el.replaceChildren(
    ...text
      .split(/(\{\w+\}|\n)/)
      .filter(Boolean)
      .map(part =>
        part === "\n"
          ? document.createElement("br")
          : SEQ.VARS[part.slice(1, -1)] && part.startsWith("{")
            ? variable(part.slice(1, -1))
            : part
      )
  );
/** puts the caret at the end of the field, unless it stands in it already */
const caretIn = (el: HTMLElement) => {
  const sel = getSelection();
  if (!sel || (sel.rangeCount && el.contains(sel.anchorNode))) return sel;
  el.focus();
  sel.selectAllChildren(el);
  sel.collapseToEnd();
  return sel;
};
/** puts a variable where the caret is */
const insert = (el: HTMLElement, k: string) => {
  const sel = caretIn(el);
  if (!sel) return;
  el.focus();
  const r = sel.getRangeAt(0),
    space = document.createTextNode(" ");
  r.deleteContents();
  r.insertNode(space);
  r.insertNode(variable(k));
  r.setStartAfter(space);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};

function Message({ K, text }: { K: App; text: string }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    /* drawn only when the text is another one than the field holds: what is being typed and the caret stay */
    if (el.current && read(el.current) !== text) draw(el.current, text);
    if (!SEQ.Q.focus) return;
    SEQ.Q.focus = false;
    if (el.current && matchMedia("(min-width: 761px)").matches) caretIn(el.current);
  });
  return (
    <>
      <div className="o01sq-row">
        <small>Insert</small>
        <span className="o01sq-does">
          {Object.entries(SEQ.VARS).map(([k, label]) => (
            <Button
              key={k}
              size="sm"
              variant="secondary"
              label={label}
              icon={<Icon name="braces" size={12} />}
              data-sq-var={k}
              onMouseDown={e => e.preventDefault()} /* the caret stays in the text */
              onClick={() => el.current && insert(el.current, k)}
            />
          ))}
        </span>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a text area cannot hold the variables as whole words */}
      <div
        ref={el}
        className="o01sq-field"
        role="textbox"
        tabIndex={0}
        aria-multiline="true"
        aria-label="Message"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        data-sq-tx=""
        onInput={e => SEQ.setText(K, read(e.currentTarget))}
      />
    </>
  );
}

function StepList({ K, s }: Of) {
  const { Q } = SEQ;
  return (
    <nav className="o01sq-nav" aria-label="Steps">
      <Button
        size="sm"
        variant="ghost"
        label="All steps"
        icon={<Icon name="arrow-left" />}
        data-sq-back=""
        onClick={() => SEQ.back(K)}
      />
      <List density="compact">
        {s.steps.map((x, i) => (
          <ListItem
            // biome-ignore lint/suspicious/noArrayIndexKey: a step is known by its place
            key={i}
            isSelected={Q.step === i}
            startContent={<Channel ch={x.ch} size={16} />}
            label={`Step ${i + 1} · ${SEQ.CH[x.ch].s}`}
            description={i ? `Day ${SEQ.dayAt(s, i)}, after ${x.d} days` : "Day 0"}
            endContent={x.ok ? <Icon name="check" className="o01sq-ok" /> : null}
            data-sq-si={x.ok ? "checked" : ""}
            data-sq-step={String(i)}
            onClick={() => SEQ.edit(K, i)}
          />
        ))}
      </List>
      {SEQ.locked(s) ? null : (
        <Button
          size="sm"
          variant="ghost"
          label="Add a step"
          icon={<Icon name="plus" />}
          data-sq-addst=""
          onClick={() => SEQ.addStep(K)}
        />
      )}
    </nav>
  );
}

function From({ from, K }: { from: string; K: App }) {
  const a = SEQ.account(from);
  return (
    <div className="o01sq-row">
      <small>From</small>
      {a.is === "on" || a.is === "sample" ? (
        <span className="o01sq-does">
          <Face who={SEQ.me(K)} size={20} />
          <b>Your {a.name}</b>
          <small>{a.is === "on" ? "Signed in" : "A sample account, not connected for real"}</small>
        </span>
      ) : (
        <span className="o01sq-does">
          <b className="w">{a.cap} is not connected</b>
          <Button
            size="sm"
            variant="ghost"
            label="Connections"
            endContent={<Icon name="arrow-right" />}
            data-go="o01-connections"
          />
        </span>
      )}
    </div>
  );
}

/** how long the text is once filled for the first person: letters where the service has a limit, words in a mail */
function Length({ K, s, text, max }: Of & { text: string; max?: number }) {
  const filled = SEQ.fill(text, SEQ.valuesFor(K, s, SEQ.people(K, s)[0]));
  return (
    <small className={max && filled.length > max ? "o01sq-bad" : ""} data-sq-cnt="">
      <b className="num">{max ? filled.length : filled.split(/\s+/).filter(Boolean).length}</b>{" "}
      {max ? `of ${max.toLocaleString("en")} characters once filled` : "words"}
    </small>
  );
}

export function Editor({ K, s }: Of) {
  const { Q } = SEQ,
    i = Q.step,
    x = s.steps[i],
    c = SEQ.CH[x.ch],
    locked = SEQ.locked(s),
    kinds = locked ? [x.ch] : SEQ.kinds(i),
    ai = Q.ai?.step === x ? Q.ai : null,
    /* a campaign's invitation has no note; one kept from before shows, to be taken away */
    bare = SEQ.campaigns() && x.ch === "inv" && !x.b.trim();
  return (
    <div className="o01sq-edit">
      <StepList K={K} s={s} />
      <section className="o01sq-ed" data-sq-editor="">
        <Title
          said={`Day ${SEQ.dayAt(s, i)}`}
          end={
            locked ? null : (
              <Button
                size="sm"
                variant="ghost"
                label="Remove this step"
                icon={<Icon name="trash-2" />}
                isDisabled={s.steps.length < 2}
                data-sq-del=""
                onClick={() => SEQ.removeStep(K)}
              />
            )
          }
        >
          {kinds.length > 1 ? `Step ${i + 1}` : c.l}
        </Title>
        {locked ? <small>{SEQ.LOCKED}.</small> : null}
        {kinds.length > 1 ? (
          <SegmentedControl
            className="o01sq-kinds"
            label="Channel of the step"
            value={x.ch}
            onChange={ch => SEQ.setChannel(K, ch)}
          >
            {kinds.map(k => (
              <SegmentedControlItem
                key={k}
                value={k}
                label={SEQ.CH[k].s}
                icon={<Icon name={SEQ.CH[k].ic} />}
                data-sq-ch={k}
              />
            ))}
          </SegmentedControl>
        ) : null}
        <div className="o01sq-row">
          <small>{i ? "Wait" : "Goes"}</small>
          <span className="o01sq-does">
            {i ? (
              <>
                <span className="o01sq-daysin">
                  <NumberInput
                    label="Days to wait"
                    isLabelHidden
                    size="sm"
                    min={3}
                    max={28}
                    isIntegerOnly
                    hasNumberSteppers
                    units="days"
                    isDisabled={locked}
                    value={x.d}
                    onChange={d => SEQ.setDays(K, d)}
                    data-sq-days=""
                  />
                </span>
                after step {i}
                {x.cond ? `, ${x.cond.toLowerCase()}` : ""}
              </>
            ) : (
              "when a person is added"
            )}
            <small>
              {i ? `at ${APPSENDING.start}` : `${APPSENDING.start} to ${APPSENDING.end}`}{" "}
              {SEQ.rule(s, 1) ? "on weekdays" : "every day"}, {APPSENDING.place} time
            </small>
          </span>
        </div>
        <From K={K} from={c.from} />
        {c.subj ? (
          <div className="o01sq-row">
            <small>Subject</small>
            <TextInput
              label="Subject"
              isLabelHidden
              isReadOnly={locked}
              value={x.subj || ""}
              onChange={v => SEQ.setSubject(K, v)}
              data-sq-subj=""
            />
          </div>
        ) : null}
        {bare ? (
          <small>An invitation goes with no note.</small>
        ) : locked ? (
          <div className="o01sq-text">
            <Rich text={x.b} />
          </div>
        ) : (
          <Message K={K} text={x.b} />
        )}
        {ai?.none ? <SaidLine said={noAiLine()} /> : null}
        <div className="o01sq-does">
          <Length K={K} s={s} text={x.b} max={c.max} />
          {ai?.note ? <small className="w">{ai.note}</small> : null}
          {locked || bare ? null : (
            <span className="ms-end o01sq-does">
              <SegmentedControl
                size="sm"
                label="Language of the next draft"
                value={SEQ.draftLang(s, i)}
                onChange={l => SEQ.setDraftLang(K, l)}
              >
                {Object.entries(SEQ.LANGS).map(([k, label]) => (
                  <SegmentedControlItem key={k} value={k} label={label} data-sq-wl={k} />
                ))}
              </SegmentedControl>
              <Button
                size="sm"
                variant="secondary"
                label="Write with AI"
                icon={<Icon name="sparkles" />}
                isLoading={ai?.busy}
                data-sq-ai=""
                onClick={() => SEQ.write(K)}
              />
            </span>
          )}
        </div>
        <footer className="o01sq-does">
          <Button
            variant={s.fresh && !x.ok ? "primary" : "secondary"}
            label={x.ok ? "Checked" : "Mark as checked"}
            icon={<Icon name={x.ok ? "check-check" : "check"} />}
            aria-pressed={!!x.ok}
            data-sq-ok=""
            onClick={() => SEQ.check(K)}
          />
          <Button
            variant="secondary"
            label="Preview with a person"
            icon={<Icon name="eye" />}
            data-sq-prev={String(i)}
            onClick={() => SEQ.preview(K, i)}
          />
        </footer>
      </section>
    </div>
  );
}

/** The message as one person of the data gets it, with every value it was filled with. */
export function Preview({ K, s }: Of) {
  const { Q } = SEQ,
    x = s.steps[Q.step],
    c = SEQ.CH[x.ch],
    all = SEQ.readers(K, s),
    at = Q.who % Math.max(1, all.length),
    p = all.at(at),
    v = SEQ.valuesFor(K, s, p),
    used = Object.keys(SEQ.VARS).filter(k => `${x.b}${x.subj || ""}`.includes(`{${k}}`)),
    missing = used.filter(k => !v[k]).length,
    from = SEQ.account(c.from).name,
    source = (k: string) =>
      k === "title" || k === "sector"
        ? "from the need"
        : k === "me"
          ? "from your account"
          : `from the ${APPSERVICE.searchName} profile`;
  return (
    <Window
      title={`Preview of step ${Q.step + 1}, ${c.l}`}
      sub={x.ch === "inv" ? "Invitation with a note" : null}
      width={920}
      onClose={() => SEQ.back(K)}
      footer={
        <>
          <Button
            variant="secondary"
            label="Send a test to myself"
            icon={<Icon name="send" />}
            {...held("messaging")}
            data-sq-test=""
            onClick={() => SEQ.test(K)}
          />
          {notReady("messaging") ? (
            <SaidLine said={nothingConnected("messaging")} />
          ) : (
            <small>{SEQ.dryRuns() ? "Every send is a dry run" : "The test is a dry run"}</small>
          )}
          <span className="ms-end">
            <Button variant="secondary" label="Close" onClick={() => SEQ.back(K)} />
            <Button
              variant="primary"
              label="Looks right"
              icon={<Icon name="check" />}
              data-sq-okpv=""
              onClick={() => SEQ.looksRight(K)}
            />
          </span>
        </>
      }
    >
      <div className="o01sq-reader" data-sq-preview="">
        {p ? <Html html={K.av(p, 30)} /> : null}
        <span>
          <b>{p ? p.short : "No one to preview it with yet"}</b>
          <small className="num">
            {p ? `${at + 1} of ${all.length} people` : "Each person's own values stand here once you have people"}
          </small>
        </span>
        <IconButton
          size="sm"
          variant="secondary"
          label="Previous person"
          isDisabled={all.length < 2}
          icon={<Icon name="chevron-left" />}
          data-sq-who="-1"
          onClick={() => SEQ.reader(K, -1)}
        />
        <IconButton
          size="sm"
          variant="secondary"
          label="Next person"
          isDisabled={all.length < 2}
          icon={<Icon name="chevron-right" />}
          data-sq-who="1"
          onClick={() => SEQ.reader(K, 1)}
        />
      </div>
      <div className="o01sq-pvb">
        <section>
          <div className="o01sq-bubble">
            {x.subj ? (
              <p className="o01sq-subject">
                <small>Subject</small> <Rich text={x.subj} values={v} />
              </p>
            ) : null}
            <Rich text={x.b} values={v} />
          </div>
          {notReady("messaging") ? null : (
            <small className="o01sq-dry" data-sq-dry="">
              {Q.tested || (
                <>
                  <b>Not sent: dry run.</b> Would go from your {from} at{" "}
                  {Q.step ? APPSENDING.start : SEQ.clock(SEQ.goesFirst(s))}
                </>
              )}
            </small>
          )}
        </section>
        <aside>
          <Title>{p ? "Filled for this person" : "Filled for each person"}</Title>
          <MetadataList label={{ position: "top" }}>
            {[
              ...used.map(k => (
                <MetadataListItem key={k} label={`${SEQ.VARS[k]}, ${source(k)}`}>
                  {v[k] || (p ? <b className="w">Not on the profile</b> : "From the profile")}
                </MetadataListItem>
              )),
              <MetadataListItem key="length" label="Length">
                {SEQ.fill(x.b, v).length}
                {c.max ? ` of ${c.max.toLocaleString("en")}` : ""} characters
              </MetadataListItem>
            ]}
          </MetadataList>
          {!p ? null : missing ? (
            <small className="w">
              This person misses {missing} value{missing === 1 ? "" : "s"}. Edit the text, or {APPBRAND.name} skips the
              step for this person.
            </small>
          ) : (
            <small className="o01sq-ok">
              <Icon name="check" /> Every value is filled for this person
            </small>
          )}
        </aside>
      </div>
    </Window>
  );
}
