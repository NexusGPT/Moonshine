/* The box of a new search: the sentence with what is read in it, the small menu of one piece, a file in the place of the sentence, the
   sources and Run search. */
import { useEffect, useLayoutEffect, useRef } from "react";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { IconButton } from "@astryxdesign/core/IconButton";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Popover } from "@astryxdesign/core/Popover";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { AppStore } from "../store.ts";
import { Pill } from "../table/cells.tsx";
import { SaidLine } from "../missing.tsx";
import { unread } from "../search-asked.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { Marked } from "./marked.tsx";
import { ADD, SIX, piecesOf, wordOf } from "./marks.ts";
import { type Row, boxKey, closeMenu, menuOf, openAdd, openPiece, pick, pressWord, typed, undo } from "./pieces.ts";
import { canRun, run } from "./run.ts";
import { onAnswer } from "./service.ts";
import { AV, B, FILE, M, SR, avLabel, data } from "./state.ts";
import { fileFinds, takeFile, takePaste } from "./visit.ts";

export const SOURCES = [
  { id: "LinkedIn", icon: "linkedin", label: () => APPSERVICE.searchHead },
  { id: "CRM", icon: "database", label: () => "CRM" }
];
export function pressSource(K: App, id: string) {
  if (!M.src.delete(id)) M.src.add(id);
  SR().src = [...M.src];
  AppStore.save("ui.search");
  K.redraw();
}

/** a word with the part that was typed in bold */
export function Found({ text, typed: q = "" }: { text: string; typed?: string }) {
  const plain = (s: string) => [...s].map(c => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "")[0] ?? c).join(""),
    i = q.trim() ? plain(text).toLowerCase().indexOf(plain(q.trim()).toLowerCase()) : -1,
    end = i + q.trim().length;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, end)}</mark>
      {text.slice(end)}
    </>
  );
}

function Menu({ K, X }: { K: App; X: Needs }) {
  const el = useRef<HTMLDivElement>(null),
    m = menuOf(X),
    mo = B.menu;
  useLayoutEffect(() => {
    /* under what was clicked, inside the box */
    const box = el.current?.parentElement,
      from =
        mo?.from === "add"
          ? "[data-s-addf]"
          : mo?.from === "mark"
            ? `[data-s-mark="${mo.k}"]`
            : `[data-s-hl] [data-a="${mo?.a}"]`,
      a = box?.querySelector(from)?.getBoundingClientRect();
    if (!el.current || !box || !a) return;
    const b = box.getBoundingClientRect();
    el.current.style.top = `${a.bottom - b.top + 6}px`;
    el.current.style.left = `${Math.max(10, Math.min(a.left - b.left, b.width - el.current.offsetWidth - 10))}px`;
  });
  useEffect(() => {
    const press = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-s-menu],[data-s-mark],[data-s-addf]")) return;
      closeMenu();
      K.redraw();
    };
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, [K]);
  if (!m || !mo) return null;
  const line = (r: Row, i: number) => (
    <Press
      key={`${r.act}${r.label}`}
      label={r.label}
      className={i === B.mi ? "on" : ""}
      data-s-mo={i}
      onClick={() => {
        pick(X, i);
        K.redraw();
      }}
    >
      <Icon name={r.icon} />
      <span>
        <Found text={r.label} typed={r.typed} />
      </span>
      {r.tag ? <small>{r.tag}</small> : null}
      {r.more ? <Icon name="chevron-right" /> : null}
    </Press>
  );
  return (
    <div className="sch-menu" ref={el} data-s-menu="" data-view={mo.view} role="dialog" aria-label={m.name}>
      <b>
        <Icon name={m.icon} />
        {m.name}
        {m.unsure ? "?" : ""}
      </b>
      {m.find ? (
        <TextInput
          key={`${mo.view}${mo.from}`}
          size="sm"
          label={m.find}
          isLabelHidden
          hasAutoFocus={mo.from !== "piece"}
          startIcon={<Icon name="search" />}
          placeholder={m.find}
          value={mo.q}
          data-s-mq=""
          onChange={v => {
            mo.q = v;
            B.mi = 0;
            K.redraw();
          }}
        />
      ) : null}
      {m.question ? <small>{m.question}</small> : null}
      {m.rows.map(line)}
      {m.acts.length ? <hr /> : null}
      {m.acts.map((r, i) => line(r, m.rows.length + i))}
      {m.foot ? <small>{m.foot}</small> : null}
    </div>
  );
}

/** the words under the text: what a search can say, with a check once it is said, and one quiet line on what just happened */
function Words({ K, X }: { K: App; X: Needs }) {
  if (!M.q.trim()) return null;
  const said = new Set(
      piecesOf(M.q)
        .filter(p => !p.unsure && !p.excl)
        .map(p => p.key)
    ),
    six = SIX.map(w => w[0]),
    act = (f: () => void) => () => {
      f();
      K.redraw();
    };
  return (
    <>
      <div className="sch-words" data-s-row="">
        {[...six, ...[...said].filter(k => !six.includes(k))].map(k => (
          <Press
            key={k}
            label={wordOf(k)}
            className={`${said.has(k) ? "ok" : ""} ${B.ringK === k ? "on" : ""}`}
            data-s-mark={k}
            onClick={act(() => pressWord(k))}
          >
            {said.has(k) ? <Icon name="check" size={12} /> : null}
            {wordOf(k)}
          </Press>
        ))}
        <Press label="Add a field" data-s-addf="" onClick={act(openAdd)}>
          <Icon name="plus" size={12} />
          Add a field
        </Press>
        {M.svcWait ? (
          <span data-s-wait="">
            <Icon name="hourglass" size={12} />
            Reading
          </span>
        ) : null}
        {X.real ? null : <Pill tone="mute" icon="flask-conical" label="Sample" />}
      </div>
      {M.svcNo ? (
        <small className="sch-ln" data-s-noans="">
          The reading service did not answer: these marks are a first reading by this page
        </small>
      ) : null}
      {B.kf >= 0 ? (
        <small className="sch-ln" data-s-khint="">
          <kbd>←</kbd> <kbd>→</kbd> move from piece to piece · <kbd>Enter</kbd> opens its menu · <kbd>Esc</kbd> back to
          the text
        </small>
      ) : null}
      {B.done ? (
        <small className="sch-ln" data-s-done="" role="status">
          {B.done.t}
          {B.undo ? <Button size="sm" variant="ghost" label="Undo" data-s-bundo="" onClick={act(undo)} /> : null}
        </small>
      ) : null}
    </>
  );
}

/** the file in the box and which of the six fields it holds */
function FileInBox({ K, narrow }: { K: App; narrow: (v: string) => void }) {
  const f = M.file,
    finds = fileFinds(K),
    miss = finds.find(x => !x.found);
  if (!f) return null;
  return (
    <div className="sch-file">
      <div data-s-filerow="">
        <Icon name={f.ic} size={18} />
        <span className="sch-who">
          <b>{f.name}</b>
          <small>{f.meta}</small>
        </span>
        {f.unread ? (
          <Pill tone="mute" icon="info" label="Not read here" />
        ) : (
          <Pill tone="good" icon="check" label="Read" />
        )}
        <IconButton
          size="sm"
          variant="ghost"
          label="Remove the file"
          tooltip="Remove"
          icon={<Icon name="x" />}
          data-s-nofile=""
          onClick={() => {
            M.file = null;
            K.setState("loaded");
          }}
        />
      </div>
      <Finds list={finds} />
      {f.text && M.ai?.off ? (
        <div data-s-ainote="">
          <SaidLine said={unread()} />
        </div>
      ) : (
        <small>Read from the file by the agent of this search</small>
      )}
      {miss ? (
        <div className="sch-toks">
          <small>Add {miss.label.toLowerCase()}</small>
          {ADD[miss.label].map(v => (
            <Button
              key={v}
              size="sm"
              variant="secondary"
              label={v}
              icon={<Icon name="plus" />}
              data-s-add={v}
              onClick={() => narrow(v)}
            />
          ))}
        </div>
      ) : (
        <small>{APPBRAND.name} has what it needs for a first search</small>
      )}
    </div>
  );
}
/** the six fields, found or not said */
export const Finds = ({ list }: { list: { label: string; icon: string; found: boolean }[] }) => (
  <ul className="sch-finds">
    {list.map(x => (
      <li key={x.label} className={x.found ? "" : "z"}>
        <Icon name={x.found ? "check" : x.icon} />
        {x.label} <small>{x.found ? "found" : "not said"}</small>
      </li>
    ))}
  </ul>
);

/** which candidates of the CRM: free now, free soon, or every one of them */
function Availability({ K }: { K: App }) {
  const a = AV(),
    set = (to: Partial<typeof a>) => {
      Object.assign(a, to);
      AppStore.save("ui.search");
      K.redraw();
    };
  return (
    <Popover
      label="Availability in the CRM"
      placement="below"
      alignment="start"
      content={
        <div className="sch-av" data-s-avm="">
          <b>Availability in the CRM</b>
          <CheckboxInput
            label="Available now"
            description="On the bench"
            value={a.now}
            onChange={now => set({ now })}
            data-s-avnow=""
          />
          <CheckboxInput
            label={`Free soon, within ${a.days} days`}
            value={a.soon}
            onChange={soon => set({ soon })}
            data-s-avsoon=""
          />
          <NumberInput
            size="sm"
            label="Days"
            min={1}
            max={365}
            value={a.days}
            onChange={n => set({ days: Math.max(1, Math.min(365, Math.round(n ?? 60))) })}
            data-s-avdays=""
          />
          <small>Nothing ticked: every candidate of the CRM.</small>
        </div>
      }
    >
      <Button
        size="sm"
        variant="ghost"
        label={avLabel(a)}
        endContent={<Icon name="chevron-down" />}
        data-tip="Availability in the CRM"
        data-s-av=""
      />
    </Popover>
  );
}

export function Box({ K, state }: { K: App; state: string }) {
  const X = data(K),
    file = state === "file",
    chosen = useRef<HTMLInputElement>(null),
    field = useRef<HTMLTextAreaElement>(null),
    narrow = (v: string) => {
      M.fq = v;
      K.redraw();
    };
  useEffect(() => {
    onAnswer(() => K.redraw());
    return () => onAnswer(() => {});
  }, [K]);
  return (
    <div
      className="sch-box"
      onKeyDownCapture={e => {
        const t = e.target;
        if (file || !(t instanceof Element) || !t.matches("textarea, [data-s-mq], [data-s-mq] input")) return;
        const inText = t === field.current,
          used = boxKey(X, {
            key: e.key,
            mod: e.metaKey || e.ctrlKey || e.altKey,
            shift: e.shiftKey,
            inText
          });
        if (!used) return;
        e.preventDefault();
        e.stopPropagation();
        K.redraw();
        if (e.key === "Escape") field.current?.focus({ preventScroll: true });
      }}
    >
      <Marked
        field={field}
        value={file ? M.fq : M.q}
        pieces={file ? [] : piecesOf(M.q)}
        look={(p, i) =>
          `${B.menu?.a === p.a ? "open" : ""} ${B.ring?.includes(p.t.toLowerCase()) ? "hit" : ""} ${B.kf === i ? "kf" : ""}`
        }
        label="Who do you look for"
        hint={file ? "Add a sentence to narrow it" : "Describe who you are looking for: a job title, a place, years…"}
        hook={{ "data-s-q": "" }}
        onChange={v => {
          if (file) return narrow(v);
          typed(v);
          K.redraw();
        }}
        onPiece={p => {
          openPiece(p.a);
          K.redraw();
        }}
        onLongPaste={text => takePaste(K, text)}
      />
      {file ? (
        <FileInBox K={K} narrow={v => narrow([M.fq.replace(/[\s,]+$/, ""), v].filter(Boolean).join(", "))} />
      ) : (
        <Words K={K} X={X} />
      )}
      <div className="sch-bar">
        <IconButton
          size="sm"
          variant="ghost"
          label="Add a file"
          data-tip="Add a file: a need, a job description or a profile"
          icon={<Icon name="paperclip" size={16} />}
          data-s-file=""
          onClick={() => {
            if (X.real) return chosen.current?.click();
            M.file = M.file || FILE;
            K.setState("file");
          }}
        />
        <input
          ref={chosen}
          type="file"
          hidden
          accept=".pdf,.doc,.docx,.txt,.md,text/plain"
          data-s-fpick=""
          onChange={e => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) takeFile(K, f);
          }}
        />
        <small>Search in</small>
        {SOURCES.map(s => (
          <ToggleButton
            key={s.id}
            size="sm"
            label={s.label()}
            icon={<Icon name={s.icon} />}
            isPressed={M.src.has(s.id)}
            data-s-src={s.id}
            onPressedChange={() => pressSource(K, s.id)}
          >
            {s.label()}
          </ToggleButton>
        ))}
        {M.src.has("CRM") && X.crm.available ? <Availability K={K} /> : null}
        <Button
          className="ms-end"
          variant="primary"
          label="Run search"
          icon={<Icon name="play" />}
          isDisabled={!canRun(K, state)}
          data-tip="Run search  ⌘↵"
          data-s-run=""
          onClick={() => run(K)}
        />
      </div>
      <small data-tip="People found by an earlier search of the firm are always in the results">
        <Icon name="history" size={12} /> Earlier searches always included
      </small>
      {!file && B.menu ? <Menu K={K} X={X} /> : null}
    </div>
  );
}
