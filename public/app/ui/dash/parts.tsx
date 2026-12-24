/* What the page and its panel both draw. */
import type { ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import type { App } from "../../../../src/screen-types.ts";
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

export const Num = ({ v, className = "" }: { v: number; className?: string }) => (
  <td className={`r num ${className} ${v ? "" : "z"}`}>{v}</td>
);

/** the people as one line, a part for each step */
export const Bar = ({ parts, label }: { parts: number[]; label: string }) => (
  <span className="o01ds-bar" role="img" aria-label={label}>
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

export const plus = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
export const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);
