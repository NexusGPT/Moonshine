/* The line a reason is written on: the criteria picked so far, then the words. Its list offers the criteria of the need, the ones that speak
   for the choice first; the typed words can become a new criterion. */
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import type { Person } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { criteriaOf, type NeedRef, O01REASON, type Reason } from "../reason.ts";
import { APPBRAND } from "../words.ts";
import "./line.css";

const READ: { [status: string]: string } = {
  met: "Met",
  probable: "Likely",
  not_stated: "Not stated",
  not_met: "Not met"
};
const POINTS: { [status: string]: number } = { met: 9, probable: 7, not_stated: 4 };

/** The criteria as the list offers them: those that hold the typed words first, then the strongest for a yes and the weakest for a no. */
function offers(need: NeedRef, person: Person | null, kind: string, typed: string) {
  const q = typed.trim().toLowerCase(),
    { crit, read } = criteriaOf(need);
  return crit
    .map(c => {
      const r = person && read ? read(person, c) : null,
        s = r ? Number(r.v ?? POINTS[r.status] ?? 0) : 5;
      return {
        id: c.id,
        name: c.name,
        good: r ? s >= 6 : kind !== "no",
        label: !r ? "" : c.must || r.v == null ? (READ[r.status] ?? "") : `${Math.round(s)} of 10`,
        hit: q && c.name.toLowerCase().includes(q) ? 1 : 0,
        s
      };
    })
    .sort((a, b) => b.hit - a.hit || (kind === "no" ? a.s - b.s : b.s - a.s));
}

/** Puts the list under its line, or over it where there is more room, inside the window at every width. */
function place(list: HTMLElement, line: HTMLElement) {
  const b = line.getBoundingClientRect(),
    under = innerHeight - b.bottom - 14,
    over = b.top - 14,
    up = under < 240 && over > under,
    width = Math.min(Math.max(340, b.width), innerWidth - 32);
  Object.assign(list.style, {
    width: `${width}px`,
    left: `${Math.max(16, Math.min(b.left, innerWidth - 16 - width))}px`,
    top: up ? "auto" : `${b.bottom + 6}px`,
    bottom: up ? `${innerHeight - b.top + 6}px` : "auto",
    maxHeight: `${Math.min(320, up ? over : under)}px`
  });
}

export function Line(props: {
  need: NeedRef;
  /** whose reading decides which criteria are good and which weak; null asks about several people at once */
  person: Person | null;
  kind: string;
  label?: string;
  value: Reason;
  onChange: (r: Reason) => void;
  /** Enter, with nothing highlighted in the list and a reason that can be saved */
  onSave: () => void;
}) {
  const { need, value: r, onChange } = props,
    box = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    menu = useRef<HTMLDivElement>(null),
    [open, setOpen] = useState(false),
    [at, setAt] = useState(-1),
    typed = r.text.trim(),
    list = open ? offers(need, props.person, props.kind, typed) : [],
    many = list.length + (typed.length >= 3 ? 1 : 0),
    nameOf = (id: string) => criteriaOf(need).crit.find(c => c.id === id)?.name ?? id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the line grows with its tokens, and the list follows it
  useLayoutEffect(() => {
    if (!open || !menu.current || !box.current) return;
    if (!menu.current.matches(":popover-open")) menu.current.showPopover();
    place(menu.current, box.current);
  }, [open, r]);
  useEffect(() => {
    if (!open) return;
    const follow = () => menu.current && box.current && place(menu.current, box.current);
    addEventListener("resize", follow);
    addEventListener("scroll", follow, true);
    return () => {
      removeEventListener("resize", follow);
      removeEventListener("scroll", follow, true);
    };
  }, [open]);
  useEffect(() => {
    if (at >= 0) menu.current?.querySelector(`[data-rs-mi="${at}"]`)?.scrollIntoView({ block: "nearest" });
  }, [at]);

  const show = (on: boolean) => {
      setOpen(on);
      setAt(-1);
    },
    pick = (i: number) => {
      const c = list[i];
      if (c) {
        const to = c.good ? "good" : "weak",
          rest = { good: r.good.filter(id => id !== c.id), weak: r.weak.filter(id => id !== c.id) };
        onChange({ ...r, ...rest, [to]: [...rest[to], c.id], text: "" });
      } else if (typed.length >= 3) onChange({ ...r, new: [...r.new, typed], text: "" });
      show(false);
      input.current?.focus();
    },
    take = (from: "good" | "weak" | "new", v: string) => {
      onChange({ ...r, [from]: r[from].filter(x => x !== v) });
      input.current?.focus();
    },
    onKeyDown = (e: KeyboardEvent) => {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (step) {
        e.preventDefault();
        /* past either end nothing is highlighted, and Enter saves the words */
        setAt((((((open ? at : -1) + 1 + step) % (many + 1)) + many + 1) % (many + 1)) - 1);
        setOpen(true);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (open && at >= 0) pick(at);
        else if (O01REASON.valid(r)) props.onSave();
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        e.stopPropagation();
        show(false);
      } else if (e.key === "Backspace" && !r.text) {
        const from = r.new.length ? "new" : r.weak.length ? "weak" : "good",
          last = r[from].at(-1);
        if (last) take(from, last);
      }
    };
  const token = (from: "good" | "weak" | "new", v: string) => (
      <Token
        key={from + v}
        size="sm"
        color={from === "good" ? "green" : from === "weak" ? "orange" : "blue"}
        icon={<Icon name={from === "good" ? "thumbs-up" : from === "weak" ? "thumbs-down" : "plus"} size={12} />}
        label={from === "new" ? v : nameOf(v)}
        onRemove={() => take(from, v)}
        data-rs-tk={from}
      />
    ),
    row = (i: number, tone: string, icon: string, words: string, small: string) => (
      // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useKeyWithClickEvents: the text box keeps the focus and works the list with the arrows
      <div
        key={i}
        role="option"
        aria-selected={i === at}
        className={i === at ? "on" : ""}
        data-rs-mi={i}
        onClick={() => pick(i)}
      >
        <Icon name={icon} className={tone} />
        <span>{words}</span>
        <small>{small}</small>
      </div>
    );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a click beside the words goes to the text box inside
    <div
      className="rs-line"
      ref={box}
      data-rs-line=""
      onClick={e => {
        if (e.target instanceof Element && e.target.closest("button,[data-rs-menu]")) return;
        input.current?.focus();
        if (!r.text) show(true);
      }}
    >
      {r.good.map(id => token("good", id))}
      {r.weak.map(id => token("weak", id))}
      {r.new.map(t => token("new", t))}
      <TextInput
        ref={input}
        size="sm"
        containerClassName="rs-in"
        controlClassName="rs-type"
        label={props.label ?? "Why?"}
        isLabelHidden
        placeholder={r.good.length + r.weak.length + r.new.length ? "" : "Why? Type, or pick a criterion"}
        value={r.text}
        hasSpellCheck={false}
        autoComplete="off"
        data-rs-in=""
        onChange={text => {
          onChange({ ...r, text });
          show(!!text.trim());
        }}
        onKeyDown={onKeyDown}
        onBlur={() => show(false)}
      />
      {open ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: a press on the list leaves the focus in the text box
        <div className="rs-menu" popover="manual" ref={menu} data-rs-menu="" onMouseDown={e => e.preventDefault()}>
          <b>Criteria of this need</b>
          <div role="listbox" aria-label="Criteria of this need">
            {list.map((c, i) => row(i, c.good ? "g" : "w", c.good ? "thumbs-up" : "thumbs-down", c.name, c.label))}
            {many > list.length
              ? row(list.length, "b", "plus", `New criterion: "${typed}"`, `${APPBRAND.name} writes it`)
              : null}
          </div>
          {O01REASON.sampleAnswers() ? <Html html={AiSampleLine.html(true)} /> : null}
        </div>
      ) : null}
    </div>
  );
}
