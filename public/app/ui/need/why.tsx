/* Why a person is selected or skipped, asked in place on one line: nothing changes before it is saved. */
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import type { App, Person } from "../../../../src/screen-types.ts";
import { type LineApi, O01REASON, type Reason } from "../reason.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import "./why.css";

export function Why(props: {
  K: App;
  p: Person;
  /** what is asked; its reason is what was typed so far, kept here through a redraw */
  ask: { kind: string; reason: Reason | null } | null;
  /** the line while it is on screen, else null */
  onLine: (line: LineApi | null) => void;
  /** its list of criteria opens over it, where the line stands at the foot of a panel */
  up?: boolean;
  onChange?: (r: Reason) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    { K, p, ask } = props,
    kind = ask?.kind ?? "yes",
    [ok, setOk] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the line is made once for this person and this question
  useEffect(() => {
    if (!host.current) return;
    const X = P.data(K),
      line = O01REASON.line(host.current, {
        K,
        X,
        need: X.open,
        person: p,
        kind,
        up: props.up,
        onChange: r => {
          if (ask) ask.reason = r;
          setOk(O01REASON.valid(r));
          props.onChange?.({ ...r, good: [...r.good], weak: [...r.weak] });
        },
        onSave: props.onSave
      });
    if (ask?.reason) line.set(ask.reason);
    props.onLine(line);
    line.focus();
    return () => {
      props.onLine(null);
      line.destroy();
    };
  }, [p, kind]);
  return (
    <div className="nd-why" data-s-rspanel="">
      <div data-s-rsline="" ref={host} />
      <Button size="sm" variant="ghost" label="Cancel" data-s-rsundo="" onClick={props.onCancel} />
      <Button
        size="sm"
        variant="primary"
        label={kind === "yes" ? "Select" : "Skip"}
        isDisabled={!ok}
        data-s-rssave=""
        onClick={props.onSave}
      />
    </div>
  );
}
