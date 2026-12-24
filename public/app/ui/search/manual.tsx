/* The window Select manually: the fields in their sections, the one that is open, and beside it the search as it stands. */
import { Badge } from "@astryxdesign/core/Badge";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import type { App, SearchField } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { sourceReady } from "../search-asked.ts";
import { SOURCES, pressSource } from "./box.tsx";
import { FieldOf } from "./field.tsx";
import { SECS } from "./lists.ts";
import { change, fieldOf, manualCount, nOf, openField } from "./manual.ts";
import { M, data, fmt } from "./state.ts";

const sum = (list: SearchField[]) => list.reduce((n, g) => n + nOf(g), 0);

function Sections({ K }: { K: App }) {
  const X = data(K),
    open = fieldOf(X),
    q = M.ff.trim().toLowerCase(),
    secs = SECS.map(([id, label]) => ({
      id,
      label,
      fields: X.groups.filter(g => g.sec === id && g.l.toLowerCase().includes(q))
    })).filter(s => s.fields.length);
  return (
    <nav aria-label="Fields">
      <TextInput
        size="sm"
        label="Find a field"
        isLabelHidden
        startIcon={<Icon name="search" />}
        placeholder="Find a field"
        value={M.ff}
        data-s-ff=""
        onChange={v => {
          M.ff = v;
          K.redraw();
        }}
      />
      {secs.map(s => {
        const shown = !!q || M.sec.has(s.id) || s.fields.includes(open);
        return (
          <div key={s.id}>
            <Press
              label={s.label}
              aria-expanded={shown}
              data-s-sec={s.id}
              onClick={() => {
                if (!M.sec.delete(s.id)) M.sec.add(s.id);
                K.redraw();
              }}
            >
              <Icon name={shown ? "chevron-down" : "chevron-right"} />
              <span>{s.label}</span>
              {sum(s.fields) ? <Badge label={String(sum(s.fields))} /> : null}
              <small className="num">{s.fields.length}</small>
            </Press>
            {shown
              ? s.fields.map(g => (
                  <Press
                    key={g.id}
                    label={g.l}
                    aria-current={g === open || undefined}
                    data-s-grp={g.id}
                    onClick={() => openField(K, g.id)}
                  >
                    <Icon name={g.ic} />
                    <span>{g.l}</span>
                    {nOf(g) ? <Badge label={String(nOf(g))} /> : null}
                  </Press>
                ))
              : null}
          </div>
        );
      })}
      <small>{secs.length ? `${X.groups.length - 1} fields of ${APPSERVICE.search}` : "No field with this name"}</small>
    </nav>
  );
}

function Summary({ K, total }: { K: App; total: number }) {
  const X = data(K),
    crm = Math.round(total * 0.075),
    of: { [source: string]: number } = { LinkedIn: total - crm, CRM: crm };
  return (
    <aside>
      <Title>Where {APPBRAND.name} searches</Title>
      <div className="sch-toks" data-s-where="">
        {SOURCES.filter(s => sourceReady(s.id)).map(s => (
          <ToggleButton
            key={s.id}
            size="sm"
            label={s.label()}
            icon={<Icon name={s.icon} />}
            isPressed={M.src.has(s.id)}
            tooltip={M.src.has(s.id) ? "Click to leave it out" : "Click to search it"}
            data-s-src={s.id}
            onPressedChange={() => pressSource(K, s.id)}
          >
            {s.label()} <small className="num">{!M.src.has(s.id) ? "off" : X.real ? "on" : fmt(of[s.id])}</small>
          </ToggleButton>
        ))}
      </div>
      <small>Earlier searches always included</small>
      <div data-s-sumhead="">
        <Title said={sum(X.groups)}>Your search</Title>
      </div>
      {X.groups.filter(nOf).map(g => (
        <Press key={g.id} label={g.l} className="sch-sum" data-s-sum={g.id} onClick={() => openField(K, g.id)}>
          <small>{g.l}</small>
          <span>
            {g.inc.join(", ")}
            {g.exc.map(v => (
              <s key={v}>{v}</s>
            ))}
          </span>
        </Press>
      ))}
    </aside>
  );
}

export function Manual({ K }: { K: App }) {
  const X = data(K),
    g = fieldOf(X),
    /* every count and share here is invented: only the sample mode shows them */
    total = X.real ? 0 : manualCount(X);
  return (
    <div className="sch-man">
      <Sections K={K} />
      <div className="sch-form" key={g.id}>
        <Title
          end={
            g.opt ? (
              <SegmentedControl
                size="sm"
                label={`When, for ${g.l.toLowerCase()}`}
                value={String(g.oi || 0)}
                onChange={v =>
                  change(K, () => {
                    g.oi = Number(v);
                  })
                }
              >
                {g.opt.map((o, i) => (
                  <SegmentedControlItem key={o} value={String(i)} label={o} data-s-o={i} />
                ))}
              </SegmentedControl>
            ) : null
          }
        >
          {g.l}
        </Title>
        {g.note ? <small>{g.note}</small> : null}
        <FieldOf K={K} g={g} total={total} />
      </div>
      <Summary K={K} total={total} />
    </div>
  );
}
