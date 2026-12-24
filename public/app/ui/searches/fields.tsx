/* Every field of the search in one window: a click on a value includes it, a second one leaves it out, a third clears it. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App, SearchField, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { SECS } from "../search/lists.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { R, again, data, nameOf } from "./base.ts";
import { matchApp, readable } from "./in-app.ts";
import { critFrom } from "./keep.ts";
import { saveFields, turnField } from "./moves.ts";

const fixed = (g: SearchField) => ["range", "options", "toggles"].includes(g.kind ?? "");
const valuesOf = (g: SearchField) =>
  g.kind === "range"
    ? (g.presets || []).map(r => `${r[0]} to ${r[1]}${g.unit ? ` ${g.unit}` : ""}`)
    : g.kind === "toggles"
      ? (g.opts || []).map(o => String(o[0]))
      : [...g.inc, ...g.exc, ...(g.sug || []), ...(g.opts || []).map(o => String(o[0]))];

function Line({ K, g }: { K: App; g: SearchField }) {
  const [typed, setTyped] = useState(""),
    c = R.fd?.f[g.id] ?? { inc: [], exc: [] };
  return (
    <div>
      <dt>
        <Icon name={g.ic} />
        {g.l}
        {readable({ ...c, id: g.id, l: g.l, ic: g.ic }) ? null : (
          <small data-tip={`Read on ${APPSERVICE.search} only`}>
            <Icon name="search" size={12} />
          </small>
        )}
      </dt>
      <dd>
        {[...new Set([...c.inc, ...c.exc, ...valuesOf(g)])].map(v => {
          const on = c.inc.includes(v),
            out = c.exc.includes(v);
          return (
            <Button
              key={v}
              size="sm"
              variant={on ? "secondary" : "ghost"}
              className={out ? "srs-not" : on ? "srs-on" : ""}
              label={out ? `not ${v}` : v}
              icon={on || out ? <Icon name={out ? "ban" : "check"} /> : undefined}
              aria-pressed={on || out}
              data-tip={on ? "Included. Click to leave it out" : out ? "Left out. Click to clear" : "Click to include"}
              data-sr-fv={g.id}
              data-v={v}
              onClick={() => turnField(K, g, v)}
            />
          );
        })}
        {fixed(g) ? null : (
          <TextInput
            size="sm"
            label={`Add a value to ${g.l}`}
            isLabelHidden
            placeholder="Add a value"
            value={typed}
            onChange={setTyped}
            data-sr-fadd={g.id}
            onKeyDown={e => {
              const v = typed.trim();
              if (e.key !== "Enter" || !v) return;
              e.preventDefault();
              if (!c.inc.includes(v)) turnField(K, g, v);
              setTyped("");
            }}
          />
        )}
      </dd>
    </div>
  );
}

export function FieldsWindow({ K, S }: { K: App; S: SearchRec }) {
  const X = data(K),
    D = R.fd;
  if (!D) return null;
  const crit = critFrom(X, D.f, []),
    shut = () => {
      R.fd = null;
      again(K);
    };
  return (
    <Window
      title="Search fields"
      sub={nameOf(S)}
      width={860}
      className="srs-win"
      onClose={shut}
      footer={
        <>
          <small data-sr-fhits="">
            {matchApp(K, X, crit).length} of {K.P.length} people in {APPBRAND.name} match {crit.length}{" "}
            {crit.length === 1 ? "field" : "fields"}
          </small>
          <span className="ms-end">
            <Button variant="secondary" label="Cancel" onClick={shut} />
            <Button variant="primary" label="Save the fields" data-sr-fsave="" onClick={() => saveFields(K, S)} />
          </span>
        </>
      }
    >
      <SegmentedControl
        label="Source"
        value={D.src}
        onChange={v => {
          D.src = v;
          again(K);
        }}
      >
        {[
          ["LinkedIn", APPSERVICE.searchHead],
          ["CRM", "CRM"],
          ["Moonshine", `People in ${APPBRAND.name}`]
        ].map(([v, l]) => (
          <SegmentedControlItem key={v} value={v} label={l} data-sr-fsrc={v} />
        ))}
      </SegmentedControl>
      {SECS.map(([sec, name]) => {
        const list = X.groups.filter(g => g.sec === sec);
        return list.length ? (
          <section key={sec}>
            <Title>{name}</Title>
            <dl className="srs-fields">
              {list.map(g => (
                <Line key={g.id} K={K} g={g} />
              ))}
            </dl>
          </section>
        ) : null;
      })}
    </Window>
  );
}
