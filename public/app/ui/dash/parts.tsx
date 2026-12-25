/* What the page and its panel both draw. */
import type { ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import type { App } from "../../../../src/screen-types.ts";
import { size } from "../needs/angles.ts";
import { DASH } from "../screen-dash.ts";

/** A figure that opens the panel with what it counts; `label` is what a screen reader hears. */
export function Figure(props: {
  K: App;
  k: string;
  a: string | number;
  label: string;
  className: string;
  style?: React.CSSProperties;
  children: ReactNode;
}) {
  const { K, k, a, label, className, style, children } = props;
  return (
    <ClickableCard
      variant="transparent"
      padding={0}
      label={label}
      className={`o01ds-fig ${className} ${picked(k, a) ? "on" : ""}`}
      style={style}
      data-s-k={k}
      data-s-a={String(a)}
      onClick={() => DASH.pick(K, k, a)}
    >
      {children}
    </ClickableCard>
  );
}

export const picked = (k: string, a: string | number) => DASH.D.pn?.k === k && DASH.D.pn.a === a;

/** a need's six figures on one line */
export const Mini = ({ c }: { c: number[] }) => (
  <div className="o01ds-mini">
    {DASH.SHORT.map((s, i) => (
      <span key={s}>
        <b className={`num ${c[i] ? "" : "z"}`}>{c[i]}</b>
        <small>{s}</small>
      </span>
    ))}
  </div>
);

/** a table's row that opens the panel: the whole row takes the click, its name takes the keyboard */
export function Row(props: {
  K: App;
  k: string;
  a: number;
  className: string;
  label: string;
  name: ReactNode;
  children: ReactNode;
}) {
  const { K, k, a, className, label, name, children } = props;
  return (
    <tr
      className={`${className} ${picked(k, a) ? "on" : ""}`}
      data-s-k={k}
      data-s-a={String(a)}
      onClick={() => DASH.pick(K, k, a)}
    >
      <td>
        <Button variant="ghost" className="o01ds-open" label={`${label}: open the details`}>
          {name}
        </Button>
      </td>
      {children}
    </tr>
  );
}

/** @param top the biggest figure it is read with: it then has its size under it */
export const Num = ({ v, top, className = "" }: { v: number; top?: number; className?: string }) => (
  <td className={`r num ${className} ${v ? "" : "z"}`}>
    {v}
    {top ? <i className="ms-size" style={{ "--v": size(v, top) }} /> : null}
  </td>
);

/** the people as one line, a part for each step
 *  @param size how long the line is, against the longest one beside it (0 to 1) */
export const Bar = ({ parts, label, size = 1 }: { parts: number[]; label: string; size?: number }) => (
  <span className="o01ds-bar" role="img" aria-label={label} style={{ width: `${size * 100}%` }}>
    {parts.map((v, i) =>
      v ? (
        <i
          key={DASH.STEPS[i]}
          style={{ flexGrow: v, background: DASH.SCOL[i] }}
          data-tip={`${v} at ${DASH.STEPS[i].toLowerCase()} now`}
        />
      ) : null
    )}
  </span>
);

export const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);
