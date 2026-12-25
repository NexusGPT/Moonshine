/* One field of Select manually, by its kind: a range, a few switches, a list of options, a Boolean expression, or values from a long list. */
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Kbd } from "@astryxdesign/core/Kbd";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import type { App, SearchField } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { APPSERVICE } from "../words.ts";
import { Found } from "./box.tsx";
import { hsh, nrm, rlab, setExpr, setRange, srcTip } from "./lists.ts";
import { type Line, T, add, change, drop, linesOf, listKey, pin, skipped, takeLine, toggle } from "./manual.ts";
import { data, fmt } from "./state.ts";
import { ReadsAs } from "./texts.tsx";

type Of = { K: App; g: SearchField };
const Toks = ({ children }: { children: ReactNode }) => <div className="sch-toks">{children}</div>;

/** where the values of a field come from */
const Source = ({ g, n }: { g: SearchField; n?: number }) => (
  <small data-s-from="" data-tip={g.live ? g.gap : srcTip(g)}>
    <Icon name="linkedin" size={12} />{" "}
    {g.live ? `Searched in ${APPSERVICE.search}` : `${APPSERVICE.searchHead} list, ${fmt(n ?? 0)} values`}
  </small>
);

function Range({ K, g, total }: Of & { total: number }) {
  const { min = 0, max = 0, hist = [], presets = [] } = g,
    [from, to] = g.range || [min, max],
    all = hist.reduce((a, b) => a + b, 0),
    top = Math.max(...hist),
    step = (max - min) / hist.length,
    set = (r: number[] | null) => change(K, () => setRange(g, r)),
    end = (i: 0 | 1, n: number | null) => {
      const r = [g.range?.[0] ?? null, g.range?.[1] ?? null];
      r[i] = n;
      if (r[0] == null && r[1] == null) return set(null);
      const a = Math.max(min, r[0] ?? min),
        b = Math.min(max, r[1] ?? max);
      set([Math.min(a, b), Math.max(a, b)]);
    };
  return (
    <>
      {total ? (
        <div className={`sch-hist ${g.range ? "" : "off"}`}>
          {hist.map((h, i) => {
            const lo = min + i * step;
            return (
              <i
                key={lo}
                className={g.range && lo + step > from && lo < to ? "on" : ""}
                style={{ height: `${Math.max(6, Math.round((h / top) * 100))}%` }}
                data-tip={`${Math.round(lo)} to ${Math.round(lo + step)} ${g.unit ?? ""}: ${fmt(Math.round((total * h) / all))} people`}
              />
            );
          })}
        </div>
      ) : null}
      <div className="sch-axis num">
        {[0, 0.25, 0.5, 0.75, 1].map(f => (
          <small key={f}>
            {Math.round(min + (max - min) * f)}
            {f === 1 && g.unit ? "+" : ""}
          </small>
        ))}
      </div>
      <div className="sch-ends">
        {([0, 1] as const).map(i => (
          <NumberInput
            key={i}
            size="sm"
            label={i ? "To" : "From"}
            hasClear
            min={min}
            max={max}
            placeholder={String(i ? max : min)}
            value={g.range?.[i] ?? null}
            onChange={n => end(i, n)}
            data-s-r={i}
          />
        ))}
        {g.unit ? <small>{g.unit}</small> : null}
        {g.range ? (
          <Button
            size="sm"
            variant="ghost"
            label="Clear"
            icon={<Icon name="x" />}
            data-s-rp=""
            onClick={() => set(null)}
          />
        ) : (
          <small>No limit set</small>
        )}
      </div>
      <section>
        <Title>Usual ranges</Title>
        <Toks>
          {presets.map(([a, b]) => (
            <Button
              key={`${a}-${b}`}
              size="sm"
              variant="secondary"
              label={rlab({ ...g, range: [a, b] })}
              aria-pressed={!!g.range && from === a && to === b}
              data-s-rp={`${a}-${b}`}
              onClick={() => set([a, b])}
            />
          ))}
        </Toks>
      </section>
    </>
  );
}

const Switches = ({ K, g, total }: Of & { total: number }) => (
  <ul className="sch-opts">
    {(g.opts || []).map(([v, says, share]) => (
      <li key={v}>
        <Switch
          label={String(v)}
          description={String(says)}
          labelSpacing="spread"
          labelPosition="start"
          value={g.inc.includes(String(v))}
          onChange={() => toggle(K, String(v))}
          data-s-opt={v}
        />
        {total ? <small className="num">{fmt(Math.round((total * Number(share)) / 100))} people</small> : null}
      </li>
    ))}
  </ul>
);

function Options({ K, g, total }: Of & { total: number }) {
  const [q, setQ] = useState(""),
    opts = g.opts || [],
    shown = opts.filter(([v]) => nrm(v).includes(nrm(q.trim())));
  return (
    <>
      {g.list && opts.length > 6 ? (
        <TextInput
          size="sm"
          label={`Find in ${opts.length} values`}
          isLabelHidden
          startIcon={<Icon name="search" />}
          placeholder={`Find in ${opts.length} values`}
          value={q}
          onChange={setQ}
          onEnter={() => shown[0] && toggle(K, String(shown[0][0]))}
          data-s-of=""
        />
      ) : null}
      {g.list ? <Source g={g} n={opts.length} /> : null}
      <ul className="sch-opts">
        {shown.map(([v, share]) => {
          const on = g.inc.includes(String(v));
          return (
            <li key={v}>
              <Press
                label={String(v)}
                role={g.one ? "radio" : "checkbox"}
                aria-checked={on}
                data-s-opt={v}
                onClick={() => toggle(K, String(v))}
              >
                <Icon name={on ? "check" : g.one ? "circle" : "square"} />
                <span>
                  <Found text={String(v)} typed={q} />
                </span>
                {total ? (
                  <>
                    <i style={{ "--v": Number(share) / 100 }} />
                    <small className="num">{fmt(Math.round((total * Number(share)) / 100))}</small>
                  </>
                ) : null}
              </Press>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const SIGNS = ["AND", "OR", "NOT", "( )", '" "'];
function Expression({ K, g }: Of) {
  const field = useRef<HTMLTextAreaElement>(null),
    skip = skipped(g),
    set = (v: string) => {
      change(K, () => setExpr(g, v));
      field.current?.focus();
    };
  return (
    <>
      <textarea
        ref={field}
        className="sch-expr"
        rows={4}
        spellCheck={false}
        aria-label="Expression"
        placeholder='"contract management" AND (FIDIC OR NEC)'
        value={g.expr || ""}
        data-s-kexpr=""
        onChange={e => set(e.target.value)}
      />
      <Toks>
        {SIGNS.map(o => (
          <Button
            key={o}
            size="sm"
            variant="secondary"
            label={o}
            data-s-kop={o}
            onClick={() => set(`${g.expr ? `${g.expr.trimEnd()} ` : ""}${o} `)}
          />
        ))}
        {(g.sug || []).map(v => (
          <Button
            key={v}
            size="sm"
            variant="ghost"
            label={v}
            icon={<Icon name="plus" />}
            data-s-ksug={v}
            onClick={() => {
              g.sug = (g.sug || []).filter(x => x !== v);
              set(`${g.expr?.trim() ? `${g.expr.trim()} AND ` : ""}${v}`);
            }}
          />
        ))}
      </Toks>
      <ReadsAs text={g.expr || ""} />
      {g.stop ? (
        <small className={skip ? "w" : ""} data-s-kstop="" data-tip={g.stop.join(", ")}>
          {skip ? (
            <>
              {APPSERVICE.searchCap} ignores <b>{skip.gone.join(", ")}</b> inside {skip.phrase}. It finds {skip.left}.
            </>
          ) : (
            `${APPSERVICE.searchCap} skips ${g.stop.length} small words inside a phrase, such as of, the, after`
          )}
        </small>
      ) : null}
    </>
  );
}

/** the search box over the values of a field: up, down and Enter walk it, Shift Enter leaves a value out */
function Finder({ K, g }: Of) {
  const box = useRef<HTMLDivElement>(null),
    { parts, none, foot } = linesOf(g),
    q = T.q.trim();
  useEffect(() => {
    box.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" });
    const press = (e: PointerEvent) => {
      if (!T.open || (e.target instanceof Node && box.current?.contains(e.target))) return;
      T.open = false;
      K.redraw();
    };
    document.addEventListener("pointerdown", press);
    return () => document.removeEventListener("pointerdown", press);
  });
  let i = -1;
  const row = (l: Line) => {
    i++;
    const chosen = g.inc.includes(l.v),
      out = g.exc.includes(l.v),
      sign = l.group ? "layers" : l.typed ? "plus" : out ? "ban" : chosen ? "check" : "";
    return (
      <li key={l.v} className={i === T.i ? "on" : ""}>
        <Press
          label={l.typed ?? l.v}
          data-s-tav={l.group ? undefined : l.v}
          data-s-tag={l.group ? l.v : undefined}
          data-s-typed={l.typed ? "" : undefined}
          tabIndex={-1}
          onMouseDown={e => e.preventDefault()}
          onClick={() => takeLine(K, l, false)}
        >
          {sign ? <Icon name={sign} /> : <i />}
          <span>
            {l.typed ?? <Found text={l.v} typed={q} />}
            {l.sub ? <small>{l.sub}</small> : null}
          </span>
          {l.group ? (
            <small className="num">
              {l.group.chosen ? `${l.group.chosen} added · ` : ""}
              {l.group.of}
            </small>
          ) : l.kind ? (
            <small>{l.kind}</small>
          ) : null}
        </Press>
        {l.group || l.typed ? null : (
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            label={`Leave out ${l.v}`}
            data-tip="Doesn't have"
            icon={<Icon name="ban" />}
            data-s-taex={l.v}
            tabIndex={-1}
            onMouseDown={e => e.preventDefault()}
            onClick={() => takeLine(K, l, true)}
          />
        )}
      </li>
    );
  };
  return (
    <div className="sch-find" ref={box}>
      <TextInput
        label={`Search ${g.l.toLowerCase()}`}
        isLabelHidden
        startIcon={<Icon name="search" />}
        placeholder={
          g.live
            ? `Search ${g.l.toLowerCase()} in ${APPSERVICE.search}`
            : `Search ${fmt(g.list?.length ?? 0)} ${g.l.toLowerCase()}`
        }
        value={T.q}
        autoComplete="off"
        data-s-ta=""
        onFocus={() => {
          if (T.open) return;
          T.open = true;
          K.redraw();
        }}
        onChange={v => {
          Object.assign(T, { q: v, i: 0, grp: null, open: true });
          K.redraw();
        }}
        onKeyDown={e => {
          if (e.metaKey || e.ctrlKey || !listKey(K, e.key, e.shiftKey)) return;
          e.preventDefault();
          e.stopPropagation();
        }}
      />
      {T.open ? (
        <div className="sch-list" data-s-tal="">
          {T.grp && !q ? (
            <Button
              size="sm"
              variant="ghost"
              label={`All groups · ${T.grp}`}
              icon={<Icon name="arrow-left" />}
              data-s-tab=""
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                Object.assign(T, { grp: null, i: 0 });
                K.redraw();
              }}
            />
          ) : null}
          {none ? (
            <small data-s-none="">
              No value of {APPSERVICE.search}'s list holds “{q}”
            </small>
          ) : null}
          {parts.map(p => (
            <section key={p.head ?? ""}>
              {p.head ? (
                <small>
                  {p.head} <span className="num">{p.n}</span>
                </small>
              ) : null}
              <ul>{p.lines.map(row)}</ul>
            </section>
          ))}
          <footer>
            {foot ? <small>{foot}</small> : null}
            {g.id === "loc" ? <small data-tip={g.gap}>Cities: live in {APPSERVICE.search}</small> : null}
            <small className="ms-end">
              <Kbd keys="up" /> <Kbd keys="down" /> <Kbd keys="enter" /> add · <Kbd keys="shift+enter" /> leave out
            </small>
          </footer>
        </div>
      ) : null}
      <Source g={g} n={g.list?.length} />
    </div>
  );
}

function Values({ K, g }: Of) {
  const { real } = data(K);
  const typed = (v: string) =>
    g.list?.length && !g.list.some(x => x.v === v) ? `Typed value, not in ${APPSERVICE.search}'s list` : undefined;
  return (
    <>
      {g.list ? <Finder K={K} g={g} /> : null}
      <section>
        <Title said={g.inc.length || ""}>Can have</Title>
        <Toks>
          {g.inc.map(v => (
            <span key={v} data-s-val="inc" data-tip={typed(v)}>
              <Token
                label={v}
                onRemove={() => drop(K, v, "inc")}
                endContent={
                  <Press
                    label={`Must have ${v}`}
                    aria-pressed={!!g.pin?.includes(v)}
                    className={g.pin?.includes(v) ? "on" : ""}
                    data-tip="Must have"
                    data-s-pin={v}
                    onClick={() => pin(K, v)}
                  >
                    <Icon name="pin" size={12} />
                  </Press>
                }
              />
            </span>
          ))}
          {g.inc.length ? null : <small>Nothing yet. Pick a suggestion or type one.</small>}
        </Toks>
      </section>
      {g.exc.length ? (
        <section>
          <Title said={g.exc.length}>Doesn't have</Title>
          <Toks>
            {g.exc.map(v => (
              <span key={v} data-s-val="exc" data-tip={typed(v)}>
                <Token color="red" icon={<Icon name="ban" size={12} />} label={v} onRemove={() => drop(K, v, "exc")} />
              </span>
            ))}
          </Toks>
        </section>
      ) : null}
      {g.levels ? <Level K={K} g={g} levels={g.levels} /> : null}
      <section>
        <Title>Close to these</Title>
        <Toks>
          {(g.sug || []).map(v => (
            <Button
              key={v}
              size="sm"
              variant="secondary"
              label={v}
              icon={<Icon name="plus" />}
              /* the demo's figure is invented, and nothing counts it on the agency's own data */
              endContent={real ? undefined : <small className="num">+{40 + (hsh(v) % 380)}</small>}
              data-tip={real ? undefined : "People this adds"}
              data-s-sug={v}
              onClick={() => add(K, v)}
            />
          ))}
          {g.sug?.length ? null : <small>No more suggestion</small>}
        </Toks>
      </section>
      <p className="sch-hint">
        Too few people? Move a narrow search criterion to the assessment criteria. It then ranks people and removes
        nobody. <Button size="sm" variant="ghost" label="Move a criterion" data-go="o01-criteria" />
      </p>
    </>
  );
}
const Level = ({ K, g, levels }: Of & { levels: string[] }) => (
  <section>
    <Title>Proficiency, for every language above</Title>
    <div className="sch-lev" role="radiogroup" aria-label="Proficiency">
      {levels.map((l, i) => (
        <Press
          key={l}
          label={l}
          role="radio"
          aria-checked={i === g.prof}
          data-s-prof={i}
          onClick={() =>
            change(K, () => {
              g.prof = i;
            })
          }
        >
          <i style={{ "--v": (i + 1) / levels.length }} />
          {l}
        </Press>
      ))}
    </div>
    <small>
      At least {levels[g.prof ?? 0].toLowerCase()}. {APPSERVICE.searchCap} applies one level to all the languages
      chosen.
    </small>
  </section>
);

export function FieldOf({ K, g, total }: Of & { total: number }) {
  switch (g.kind) {
    case "range":
      return <Range K={K} g={g} total={total} />;
    case "toggles":
      return <Switches K={K} g={g} total={total} />;
    case "options":
      return <Options K={K} g={g} total={total} />;
    case "bool":
      return <Expression K={K} g={g} />;
  }
  return <Values K={K} g={g} />;
}
