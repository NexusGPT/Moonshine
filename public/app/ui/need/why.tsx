/* Why a person is selected or skipped, asked in place on one line: nothing changes before it is saved. */
import { useEffect, useRef } from "react";
import { Button } from "@astryxdesign/core/Button";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Line } from "../reason/line.tsx";
import { O01REASON, type Reason } from "../reason.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import "./why.css";

export function Why(props: {
  K: App;
  p: Person;
  /** what is asked, and what is written so far */
  ask: { kind: string; reason: Reason };
  onChange: (r: Reason) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { K, p, ask, onSave } = props,
    host = useRef<HTMLDivElement>(null);
  useEffect(() => host.current?.querySelector("input")?.focus(), []);
  return (
    <div className="nd-why" data-s-rspanel="" ref={host}>
      <div data-s-rsline="">
        <Line
          need={P.data(K).open}
          person={p}
          kind={ask.kind}
          value={ask.reason}
          onChange={props.onChange}
          onSave={onSave}
        />
      </div>
      <Button size="sm" variant="ghost" label="Cancel" data-s-rsundo="" onClick={props.onCancel} />
      <Button
        size="sm"
        variant="primary"
        label={ask.kind === "yes" ? "Select" : "Skip"}
        isDisabled={!O01REASON.valid(ask.reason)}
        data-s-rssave=""
        onClick={onSave}
      />
    </div>
  );
}
