/* What stands over a big table: its views and files, then the search, the filters, the sort, the groups and the columns. */
import { useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { CheckboxList, CheckboxListItem } from "@astryxdesign/core/CheckboxList";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { MultiSelector } from "@astryxdesign/core/MultiSelector";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Popover } from "@astryxdesign/core/Popover";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import { Tokenizer } from "@astryxdesign/core/Tokenizer";
import type { ReactNode } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { printPdf, saveCsv } from "./files.ts";
import type { Col, Model } from "./model.ts";
import { OPL, optionsOf, valuesOf, type TFilter } from "./rules.ts";

type Look<R> = ReturnType<Model<R>["look"]>;
type Of<R> = { K: App; T: Model<R>; now: Look<R> };
const fmt = (n: number) => n.toLocaleString("en-GB");
/** how the page draws a value of a column */
type Shown<R> = { value?: (c: Col<R>, v: string) => ReactNode };

/** a menu of the table: the button that opens it and what it holds; the model knows which one is open */
function Menu<R>(props: {
  T: Model<R>;
  id: string;
  label: ReactNode;
  name: string;
  /** an icon before the words; without one, an arrow after them */
  icon?: string;
  width: number;
  children: ReactNode;
}) {
  const { T, id } = props;
  return (
    <Popover
      label={props.name}
      width={props.width}
      alignment="end"
      isOpen={T.state.menu === id}
      onOpenChange={open => (open || T.state.menu === id) && T.menu(open ? id : null)}
      content={<div className="ms-tpop">{props.children}</div>}
    >
      {p => (
        <Button
          {...p}
          size="sm"
          variant="secondary"
          label={props.name}
          icon={props.icon ? <Icon name={props.icon} /> : undefined}
          endContent={props.icon ? undefined : <Icon name="chevron-down" />}
          data-t-menu={id}
        >
          {props.label}
        </Button>
      )}
    </Popover>
  );
}

function Views<R>({ T, now }: Of<R>) {
  const { saved, view } = T.state,
    label = (v: (typeof saved)[number]) => {
      const n = T.countOf(v, now.C, now.all);
      return n === null ? v.name : `${v.name} ${fmt(n)}`;
    };
  if (saved.length > 6 || matchMedia("(max-width:760px)").matches)
    return (
      <Selector
        size="sm"
        variant="secondary"
        label="View"
        isLabelHidden
        value={view}
        options={saved.map(v => ({ value: v.id, label: label(v) }))}
        onChange={T.view}
      />
    );
  return (
    <SegmentedControl size="sm" label="View" value={view} onChange={T.view}>
      {saved.map(v => (
        <SegmentedControlItem key={v.id} value={v.id} label={label(v)} data-t-view={v.id} />
      ))}
    </SegmentedControl>
  );
}

function SaveView<R>({ K, T }: Of<R>) {
  const [name, setName] = useState(""),
    save = () => {
      if (!name.trim()) return K.toast("Give the view a name");
      T.saveView(name.trim());
      setName("");
      K.toast(`View “${name.trim()}” saved for your team`);
    };
  return (
    <Menu T={T} id="save" name="Save view" label="Save view" icon="bookmark-plus" width={280}>
      <TextInput label="Name of the view" value={name} onChange={setName} onEnter={save} data-t-vname="" />
      <small>Saved with its filters, sort, groups and columns. Your team sees it.</small>
      <Button size="sm" variant="primary" label="Save view" onClick={save} data-t-vsave="" />
    </Menu>
  );
}

function Export<R>({ K, T, now }: Of<R>) {
  const n = T.state.tick.size,
    many = (k: number) => `${fmt(k)} ${T.spec.noun[k === 1 ? 0 : 1]}`;
  return (
    <DropdownMenu
      alignment="end"
      isMenuOpen={T.state.menu === "export"}
      onOpenChange={open => (open || T.state.menu === "export") && T.menu(open ? "export" : null)}
      button={{
        size: "sm",
        variant: "secondary",
        label: "Export",
        icon: <Icon name="download" />,
        "data-t-menu": "export"
      }}
      items={[
        {
          label: <span data-t-csv="view">CSV of this view</span>,
          description: `${many(now.found)}, the columns shown`,
          icon: <Icon name="file-spreadsheet" />,
          onClick: () => saveCsv(K, T, "view")
        },
        {
          label: <span data-t-csv="ticked">CSV of the ticked {T.spec.noun[1]}</span>,
          description: n ? many(n) : `Tick ${T.spec.noun[1]} first`,
          icon: <Icon name="list-checks" />,
          isDisabled: !n,
          onClick: () => saveCsv(K, T, "ticked")
        },
        {
          label: <span data-t-pdf="">PDF of this view</span>,
          description: "To send to the client",
          icon: <Icon name="file-text" />,
          onClick: () => printPdf(K, T)
        }
      ]}
    />
  );
}

/** the views, how many lines are shown, and the files; `children` is what the page adds after the count */
export function Top<R>({ children, ...of }: Of<R> & { children?: ReactNode }) {
  const { K, T, now } = of,
    mine = T.state.saved.find(v => v.id === T.state.view)?.mine;
  return (
    <div className="ms-tbar">
      <Views {...of} />
      {mine ? (
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          label="Delete this view"
          icon={<Icon name="trash-2" />}
          onClick={() => {
            T.deleteView(T.state.view);
            K.toast("View deleted");
          }}
        />
      ) : null}
      <small aria-live="polite">
        {now.wait ? null : (
          <>
            <b data-t-count="">{fmt(now.found)}</b>
            {now.found < now.total ? ` of ${fmt(now.total)}` : ` ${T.spec.noun[now.found === 1 ? 0 : 1]}`}
          </>
        )}
      </small>
      {children}
      <span className="ms-end">
        {now.changed ? <SaveView {...of} /> : null}
        <Export {...of} />
      </span>
    </div>
  );
}

/** the search: it narrows the table as the person types, and offers what the words could mean as a filter */
function Search<R>({ T, now }: Of<R>) {
  const [open, setOpen] = useState(false),
    { q } = T.state,
    found = open && q ? T.suggest(now.C, now.all) : [];
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears the search field inside it
    <div
      className="ms-tfind"
      onBlur={() => setOpen(false)}
      onKeyDown={e => {
        if (e.key !== "Escape" || !q) return;
        /* the first Escape empties the search, the next one is the page's */
        e.stopPropagation();
        T.find("");
      }}
    >
      <TextInput
        size="sm"
        label={`Search the ${T.spec.noun[1]}`}
        isLabelHidden
        placeholder={T.spec.findIn ?? "Search, or type a value to filter"}
        startIcon={<Icon name="search" />}
        hasClear
        value={q}
        onChange={v => {
          setOpen(true);
          T.find(v.trimStart());
        }}
        onEnter={() => setOpen(false)}
        data-t-q=""
      />
      {open && q && !T.spec.remote ? (
        /* a press here must not take the focus out of the search before the click arrives */
        // biome-ignore lint/a11y/noStaticElementInteractions: only keeps the focus, the buttons inside do the work
        <div className="ms-tsug" onMouseDown={e => e.preventDefault()}>
          <Press label={`Find ${q} in every column`} data-t-sugq="" onClick={() => setOpen(false)}>
            <Icon name="search" />
            <span>
              Find <b>{q}</b> in every column
            </span>
            <small>{now.rows.length}</small>
          </Press>
          {found.map(s => (
            <Press label={`${s.l} ${OPL[s.op]} ${s.v}`} key={s.c + s.v} data-t-sug={s.c} onClick={() => T.take(s)}>
              <Icon name="list-filter" />
              <span>
                <b>{s.l}</b> {OPL[s.op]} {s.v}
              </span>
              <small>{s.n}</small>
            </Press>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Quick<R>({ T, now, c, value }: Of<R> & Shown<R> & { c: Col<R> }) {
  const on = [T.quick(c.id)?.v ?? []].flat();
  return (
    <MultiSelector
      size="sm"
      variant="secondary"
      label={c.l}
      isLabelHidden
      placeholder={c.l}
      triggerDisplay="count"
      formatValue={items => `${c.l} ${items.length}`}
      hasClear
      value={on}
      options={optionsOf(c, now.all).map(o => ({ value: o, label: o }))}
      renderOption={o => (
        <span className="ms-topt" data-t-qv={c.id} data-v={o.value}>
          {value?.(c, o.value) ?? o.label}
          <small>{now.all.filter(r => valuesOf(c, r).includes(o.value)).length}</small>
        </span>
      )}
      onChange={vs => T.pick(c.id, vs)}
      data-t-menu={`qf:${c.id}`}
    />
  );
}

/** a quick filter of a remote table: its values come from the server, with a search for the long lists */
function RemoteQuick<R>({ T, now, c }: Of<R> & Shown<R> & { c: Col<R> }) {
  const on = [T.quick(c.id)?.v ?? []].flat(),
    id = `qf:${c.id}`,
    open = T.state.menu === id,
    [word, setWord] = useState(""),
    [found, setFound] = useState<{ v: string; n: number }[] | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked when the menu opens, for each word, and when the lines change
  useEffect(() => {
    if (!open) return setWord("");
    let live = true;
    T.values(c, word).then(vs => live && vs && setFound(vs));
    return () => {
      live = false;
    };
  }, [open, word, now.found]);
  /* what is picked stays in the list, also when the word leaves it out */
  const list = [...on.filter(v => !found?.some(x => x.v === v)).map(v => ({ v, n: null })), ...(found ?? [])];
  return (
    <Menu T={T} id={id} name={c.l} label={on.length ? `${c.l} ${on.length}` : c.l} width={260}>
      <TextInput
        size="sm"
        label={`Find in ${c.l}`}
        isLabelHidden
        placeholder="Find"
        startIcon={<Icon name="search" />}
        hasClear
        value={word}
        onChange={setWord}
        data-t-qfind={c.id}
      />
      {found && !list.length ? <small>Nothing to pick</small> : null}
      <div className="ms-tpick">
        <CheckboxList label={c.l} isLabelHidden density="compact" value={on} onChange={vs => T.pick(c.id, vs)}>
          {list.map(o => (
            <CheckboxListItem
              key={o.v}
              value={o.v}
              label={o.v}
              endContent={o.n == null ? null : <small className="num">{fmt(o.n)}</small>}
              data-t-qv={c.id}
              data-v={o.v}
            />
          ))}
        </CheckboxList>
      </div>
      {on.length ? <Button size="sm" variant="ghost" label="Clear" onClick={() => T.pick(c.id, [])} /> : null}
    </Menu>
  );
}

function FilterLine<R>({ T, now, f, i }: Of<R> & { f: TFilter; i: number }) {
  const can = [...(T.spec.remote ? [] : [{ id: "name", l: T.spec.name.l, t: "text" }]), ...T.filterable(now.C)],
    c = now.C.find(x => x.id === f.c),
    t = c?.t ?? "text",
    v = [f.v].flat();
  return (
    <div className="ms-tline">
      <Selector
        size="sm"
        label="Column"
        isLabelHidden
        value={f.c}
        hasSearch={can.length > 10}
        options={can.map(x => ({ value: x.id, label: x.l }))}
        onChange={id => T.setFilter(i, { c: id })}
        data-t-fc={String(i)}
      />
      <Selector
        size="sm"
        label="Rule"
        isLabelHidden
        value={f.op}
        options={T.opsOf(t).map(([op, l]) => ({ value: op, label: l }))}
        onChange={op => T.setFilter(i, { op })}
        data-t-fo={String(i)}
      />
      {f.op === "empty" || f.op === "full" ? (
        <span />
      ) : c && T.spec.remote && t !== "num" ? (
        <Tokenizer
          size="sm"
          label="Value"
          isLabelHidden
          hasEntriesOnFocus
          value={v.filter(Boolean).map(x => ({ id: x, label: x }))}
          searchSource={{
            search: async word => ((await T.values(c, word)) ?? []).map(o => ({ id: o.v, label: o.v })),
            bootstrap: async () => ((await T.values(c)) ?? []).map(o => ({ id: o.v, label: o.v }))
          }}
          onChange={xs => T.setFilter(i, { v: xs.map(x => x.id) })}
          data-t-fv={String(i)}
        />
      ) : c && t === "enum" ? (
        <MultiSelector
          size="sm"
          label="Value"
          isLabelHidden
          value={v}
          triggerDisplay="labels"
          options={optionsOf(c, now.all).map(o => ({ value: o, label: o }))}
          onChange={vs => T.setFilter(i, { v: vs })}
          data-t-fv={String(i)}
        />
      ) : t === "num" ? (
        <NumberInput
          size="sm"
          label="Value"
          isLabelHidden
          units={c?.u}
          value={v[0] === "" ? null : Number(v[0])}
          onChange={n => T.setFilter(i, { v: n == null ? "" : String(n) })}
          data-t-fv={String(i)}
        />
      ) : (
        <TextInput
          size="sm"
          label="Value"
          isLabelHidden
          value={v[0] ?? ""}
          onChange={x => T.setFilter(i, { v: x })}
          data-t-fv={String(i)}
        />
      )}
      <Button
        size="sm"
        variant="ghost"
        isIconOnly
        label="Remove this filter"
        icon={<Icon name="x" />}
        onClick={() => T.dropFilter(i)}
      />
    </div>
  );
}

function Filters<R>(of: Of<R>) {
  const { T } = of,
    { f } = T.state;
  return (
    <Menu
      T={T}
      id="filter"
      name="Filter"
      label={f.length ? `Filter ${f.length}` : "Filter"}
      icon="list-filter"
      width={520}
    >
      {f.length ? null : <small>Any column can filter the table.</small>}
      {f.map((x, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a filter has no name of its own, its place is what it is
        <FilterLine key={i} {...of} f={x} i={i} />
      ))}
      <div className="ms-tend">
        <Button
          size="sm"
          variant="secondary"
          label="Add a filter"
          icon={<Icon name="plus" />}
          onClick={() => T.addFilter()}
          data-t-fadd=""
        />
        {f.length ? <Button size="sm" variant="ghost" label="Clear all" onClick={T.clear} /> : null}
      </div>
    </Menu>
  );
}

function Sorts<R>({ T, now }: Of<R>) {
  const { sort } = T.state,
    can = [{ id: "name", l: T.spec.name.l, t: "text", dir: undefined }, ...T.sortable(now.C)],
    first = (id: string) => (can.find(c => c.id === id)?.t === "num" ? -1 : 1),
    set = (i: number, s: { k: string; d: number }) => T.sort(sort.map((x, j) => (j === i ? s : x))),
    free =
      can.find(c => c.t === "num" && !sort.some(s => s.k === c.id)) ?? can.find(c => !sort.some(s => s.k === c.id));
  return (
    <Menu
      T={T}
      id="sort"
      name="Sort"
      label={sort.length > 1 ? `Sort ${sort.length}` : "Sort"}
      icon="arrow-up-down"
      width={420}
    >
      {sort.map((s, i) => {
        const c = can.find(x => x.id === s.k),
          [high, low] = c?.dir ?? (c?.t === "num" ? ["Highest first", "Lowest first"] : ["Z to A", "A to Z"]);
        return (
          <div key={s.k} className="ms-tline two">
            <Selector
              size="sm"
              label={i ? "Then by" : "Sort by"}
              isLabelHidden
              value={s.k}
              hasSearch={can.length > 10}
              options={can
                .filter(x => x.id === s.k || !sort.some(y => y.k === x.id))
                .map(x => ({ value: x.id, label: x.l }))}
              onChange={k => set(i, { k, d: first(k) })}
            />
            <Selector
              size="sm"
              label="Order"
              isLabelHidden
              value={String(s.d)}
              options={[
                { value: "-1", label: high },
                { value: "1", label: low }
              ]}
              onChange={d => set(i, { k: s.k, d: +d })}
            />
            <Button
              size="sm"
              variant="ghost"
              isIconOnly
              label="Remove this level"
              icon={<Icon name="x" />}
              onClick={() => T.sort(sort.filter(x => x !== s))}
            />
          </div>
        );
      })}
      {free && sort.length < T.most ? (
        <div className="ms-tend">
          <Button
            size="sm"
            variant="secondary"
            label={sort.length ? "Add a level" : "Add a sort"}
            icon={<Icon name="plus" />}
            onClick={() => T.sort([...sort, { k: free.id, d: first(free.id) }])}
          />
        </div>
      ) : null}
    </Menu>
  );
}

function Groups<R>({ T, now }: Of<R>) {
  const can = now.C.filter(c => c.group),
    { group, coll } = T.state,
    all = now.groups.size > 0 && coll.size >= now.groups.size;
  if (!can.length) return null;
  return (
    <>
      <Selector
        size="sm"
        variant="secondary"
        label="Group by"
        isLabelHidden
        startIcon={<Icon name="rows-3" />}
        value={group ?? "none"}
        options={[{ value: "none", label: "No groups" }, ...can.map(c => ({ value: c.id, label: c.l }))]}
        renderValue={o => (o.value === "none" ? "Group" : `By ${String(o.label).toLowerCase()}`)}
        renderOption={o => <span data-t-grp={o.value === "none" ? "" : o.value}>{o.label}</span>}
        onChange={id => T.group(id === "none" ? null : id)}
        data-t-menu="group"
      />
      {group ? (
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          label={all ? "Open every group" : "Fold every group"}
          icon={<Icon name={all ? "chevrons-up-down" : "chevrons-down-up"} />}
          onClick={() => T.foldAll(!all)}
        />
      ) : null}
    </>
  );
}

/** one column in the menu of columns: shown or not, and moved with the mouse or the arrow keys on its grip */
function ColumnLine<R>({ T, c, all, bare }: { T: Model<R>; c: Col<R>; all: Col<R>[]; bare: boolean }) {
  const step = (d: number) => {
      const to = all[all.indexOf(c) + d];
      if (to) T.move(c.id, to.id);
    },
    under = (e: { clientX: number; clientY: number }) => {
      const at = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-t-ci]");
      return at instanceof HTMLElement ? (at.dataset.tCi ?? "") : "";
    };
  return (
    <div className="ms-tcol" data-t-ci={c.id}>
      <CheckboxInput
        size="sm"
        label={bare ? `${c.l}, nothing yet` : c.l}
        value={!T.state.hide.has(c.id)}
        onChange={on => T.show(c.id, on)}
        data-t-col={c.id}
      />
      <Press
        label={`Move ${c.l}: drag it, or press the arrow keys`}
        data-t-grip={c.id}
        onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerUp={e => T.move(c.id, under(e))}
        onKeyDown={e => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          e.stopPropagation();
          step(e.key === "ArrowUp" ? -1 : 1);
        }}
      >
        <Icon name="grip-vertical" />
      </Press>
    </div>
  );
}

function Columns<R>({ T, now }: Of<R>) {
  const { hide, wd, order } = T.state,
    n = now.C.length;
  return (
    <Menu
      T={T}
      id="cols"
      name="Columns"
      label={
        <span>
          Columns <span data-t-ncols="">{`${now.vis.length} of ${n}`}</span>
        </span>
      }
      icon="columns-3"
      width={640}
    >
      <div className="ms-tcols">
        <fieldset data-t-cg="Person">
          <legend>Person</legend>
          <div className="ms-tcol">
            <CheckboxInput size="sm" label={`${T.spec.name.l}, always shown`} value isDisabled onChange={() => {}} />
          </div>
        </fieldset>
        {[...new Set(now.C.map(c => c.g))].map(g => {
          const all = now.C.filter(c => c.g === g);
          return (
            <fieldset key={g} data-t-cg={g}>
              <legend>{g}</legend>
              {all.map(c => (
                <ColumnLine key={c.id} T={T} c={c} all={all} bare={now.bare.has(c.id)} />
              ))}
            </fieldset>
          );
        })}
      </div>
      <div className="ms-tend">
        <Button
          size="sm"
          variant="secondary"
          label="Show all"
          isDisabled={!hide.size}
          onClick={T.showAll}
          data-t-colall=""
        />
        <Button
          size="sm"
          variant="ghost"
          label="Reset the order and widths"
          isDisabled={!order.length && !Object.keys(wd).length}
          onClick={T.resetColumns}
        />
      </div>
    </Menu>
  );
}

const said = <R,>(now: Look<R>, name: string, f: TFilter) => {
  const c = now.C.find(x => x.id === f.c),
    v = [f.v].flat(),
    words =
      f.op === "empty" || f.op === "full"
        ? ""
        : v.length > 2
          ? `${v.slice(0, 2).join(" or ")} or ${v.length - 2} more`
          : v.join(" or ");
  return [f.c === "name" ? name : c?.l, OPL[f.op], words, words && c?.u].filter(Boolean).join(" ");
};

/** the search, the quick filters, and the menus that change what the table shows */
export function Tools<R>({ value, ...of }: Of<R> & Shown<R>) {
  const { T, now } = of,
    { f } = T.state;
  return (
    <>
      <div className="ms-tbar">
        <Search {...of} />
        {/* every line is here: a column with nothing in it has nothing to pick; a remote table may hold more than was read */}
        {now.C.filter(c => c.quick && (T.spec.remote || !now.bare.has(c.id))).map(c => {
          const Pick = T.spec.remote ? RemoteQuick : Quick;
          return <Pick key={c.id} {...of} c={c} value={value} />;
        })}
        <span className="ms-end">
          <Filters {...of} />
          <Sorts {...of} />
          <Groups {...of} />
          <Columns {...of} />
        </span>
      </div>
      {f.length ? (
        <div className="ms-tbar" data-t-chips="">
          {f.map((x, i) => (
            <Token
              // biome-ignore lint/suspicious/noArrayIndexKey: a filter has no name of its own, its place is what it is
              key={i}
              size="sm"
              label={said(now, T.spec.name.l, x)}
              onRemove={() => T.dropFilter(i)}
              data-t-fx={String(i)}
            />
          ))}
          <Button size="sm" variant="ghost" label="Clear all filters" onClick={T.clear} data-t-fclr="" />
        </div>
      ) : null}
    </>
  );
}
