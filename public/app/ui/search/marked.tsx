/* A text field whose text shows what was read in it. The marks lie under the field, letter over letter, and change no width: the field keeps
   its own caret, selection and keys. */
import { type KeyboardEvent, type ReactNode, type Ref, useRef } from "react";
import { APPBRAND } from "../words.ts";
import { fld } from "./marks.ts";
import type { Piece } from "./types.ts";
import "./search.css";

const said = (p: Piece) => {
  const { name } = fld(p.key);
  if (p.excl) return `${name}: left out`;
  if (p.unsure === "years") return `Which years? ${APPBRAND.name} is not sure`;
  return p.unsure ? `${name}? ${APPBRAND.name} is not sure` : name;
};
export function Marked(props: {
  value: string;
  pieces: Piece[];
  /** the look of one piece: open, ringed, under the keyboard */
  look?: (p: Piece, i: number) => string;
  /** a click on a piece that selects nothing */
  onPiece?: (p: Piece) => void;
  onChange: (v: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onLongPaste?: (text: string) => void;
  label: string;
  hint: string;
  hook: object;
  field?: Ref<HTMLTextAreaElement>;
}) {
  const under = useRef<HTMLDivElement>(null),
    { value, pieces } = props,
    at = (x: number, y: number) => {
      const mark = document.elementsFromPoint(x, y).find(m => m.matches("mark") && under.current?.contains(m));
      return mark instanceof HTMLElement ? pieces[Number(mark.dataset.i)] : undefined;
    },
    drawn: ReactNode[] = [];
  let end = 0;
  pieces.forEach((p, i) => {
    drawn.push(
      value.slice(end, p.a),
      <mark
        key={p.a}
        data-i={i}
        data-a={p.a}
        data-k={p.key}
        className={`${p.excl ? "out" : `fam-${fld(p.key).fam}`} ${p.unsure ? "unsure" : ""} ${props.look?.(p, i) ?? ""}`}
      >
        {value.slice(p.a, p.b)}
      </mark>
    );
    end = p.b;
  });
  return (
    <div className="sch-q">
      <div className="sch-hl" data-s-hl="" aria-hidden="true" ref={under}>
        {drawn}
        {value.slice(end)}
        {"\u200b"}
      </div>
      <textarea
        ref={props.field}
        rows={2}
        spellCheck={false}
        autoComplete="off"
        aria-label={props.label}
        placeholder={props.hint}
        value={value}
        onChange={e => props.onChange(e.target.value)}
        onKeyDown={props.onKeyDown}
        onMouseMove={e => {
          const p = at(e.clientX, e.clientY);
          e.currentTarget.title = p ? said(p) : "";
        }}
        onClick={e => {
          const t = e.currentTarget,
            p = t.selectionStart === t.selectionEnd ? at(e.clientX, e.clientY) : undefined;
          if (p) props.onPiece?.(p);
        }}
        onPaste={e => {
          const text = e.clipboardData.getData("text");
          if (text.length <= 300 || !props.onLongPaste) return;
          e.preventDefault();
          props.onLongPaste(text);
        }}
        {...props.hook}
      />
    </div>
  );
}
