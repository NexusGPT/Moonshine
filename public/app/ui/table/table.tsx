/* The big table of the app: Astryx's Table with what model.ts holds. A page gives its columns and its own parts (the bar of the
   ticked lines, the line over a group, the card of a line on a phone); find, filter, sort, group, columns and files are here. */
import { useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import {
  Table,
  pixel,
  useTableColumnResize,
  useTableGroupedRows,
  useTableSelection,
  useTableSortable,
  useTableStickyColumns,
  type TableColumn,
  type TablePlugin
} from "@astryxdesign/core/Table";
import type { App } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { Tools, Top } from "./bar.tsx";
import type { Col, Id, Model } from "./model.ts";
import "./table.css";

type Line<R> = { id: Id; r: R };
/** how the page draws what the model holds */
export type Draw<R> = {
  name: (r: R, rank: number) => ReactNode;
  cell: (c: Col<R>, r: R) => ReactNode;
  /** a header that says more than the name of its column */
  head?: (c: Col<R>) => ReactNode;
  /** a value in a menu and over a group */
  value?: (c: Col<R>, v: string) => ReactNode;
};
type Props<R> = {
  K: App;
  T: Model<R>;
  draw: Draw<R>;
  /** the line that is open beside the table */
  open?: Id | null;
  /** what the page adds after the count */
  top?: ReactNode;
  /** what can be done to the ticked lines; it takes the place of the tools while something is ticked */
  bulk: ReactNode;
  /** what a group says after its name and its count */
  roll?: (rows: R[]) => ReactNode;
  /** a line on a phone */
  card: (r: R, rank: number) => ReactNode;
  lineClass?: (r: R) => string;
  /** what stands in place of the lines when there are none, for a reason of the page's own */
  none?: ReactNode;
  /** the page still reads the lines */
  wait?: boolean;
};

const SMALL = matchMedia("(max-width:760px)");
export const usePhone = () =>
  useSyncExternalStore(
    f => {
      SMALL.addEventListener("change", f);
      return () => SMALL.removeEventListener("change", f);
    },
    () => SMALL.matches
  );

/** more lines come before the person reaches the last one drawn */
const nearEnd = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight < 600;

export function BigTable<R>(p: Props<R>) {
  const { K, T } = p,
    now = T.look(),
    phone = usePhone(),
    box = useRef<HTMLElement>(null),
    { foc, tick } = T.state;
  useEffect(() => {
    if (foc != null)
      box.current?.querySelector(`[data-t-row="${CSS.escape(String(foc))}"]`)?.scrollIntoView({ block: "nearest" });
  }, [foc]);
  return (
    <section ref={box} className="ms-tbox" aria-label={T.spec.title}>
      <Top K={K} T={T} now={now}>
        {p.top}
      </Top>
      {tick.size ? (
        <div className="ms-bulk" role="toolbar" aria-label={`Ticked ${T.spec.noun[1]}`} data-t-bulk="">
          <b data-t-nticked={tick.size}>{tick.size} ticked</b>
          {p.bulk}
          <span />
          {tick.size < now.rows.length ? (
            <Button size="sm" variant="secondary" label={`Tick all ${now.rows.length}`} onClick={T.tickShown} />
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            isIconOnly
            label="Clear the ticks"
            icon={<Icon name="x" />}
            data-tip="Clear the ticks"
            onClick={T.untick}
            data-t-untick=""
          />
        </div>
      ) : (
        <Tools K={K} T={T} now={now} value={p.draw.value} />
      )}
      {now.wait || p.wait ? (
        <Waiting />
      ) : !now.rows.length ? (
        (p.none ?? (
          <EmptyState
            data-t-none=""
            icon={<Icon name="search-x" size={22} />}
            title={T.spec.noun[0] === "person" ? "No one matches" : `No ${T.spec.noun[0]} matches`}
            description={`${T.state.q ? `Nothing for “${T.state.q}”` : "The filters leave nothing"} in the ${now.total} ${T.spec.noun[1]} of this list.`}
            actions={<Button label="Clear the search and filters" onClick={T.clear} data-t-reset="" />}
          />
        ))
      ) : phone ? (
        <Cards {...p} now={now} />
      ) : (
        <Lines {...p} now={now} />
      )}
    </section>
  );
}

/** the shape of the lines while the first ones are read */
const Waiting = () => (
  <div className="ms-twait" role="status" aria-label="Reading the list">
    {Array.from({ length: 8 }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: grey lines, all the same
      <Skeleton key={i} index={i} height={20} />
    ))}
  </div>
);

function Lines<R>({ T, now, draw, open, roll, lineClass }: Props<R> & { now: ReturnType<Model<R>["look"]> }) {
  const S = T.state,
    /* the drawing reads the newest of these; the plugin itself stays the same object, as the table asks */
    live = useRef({ open, lineClass }),
    can = new Set(T.sortable(now.C).map(c => c.id));
  live.current = { open, lineClass };
  const columns: TableColumn<Line<R>>[] = [
    {
      key: "name",
      header: T.spec.name.l,
      width: pixel(S.wd.name ?? T.spec.name.w),
      sortable: { sortKey: "name", buttonDataAttributes: { "data-t-sort": "name" } },
      renderCell: l => draw.name(l.r, now.rank.get(l.id) ?? 0)
    },
    ...now.vis.map(c => ({
      key: c.id,
      header: draw.head?.(c) ?? c.l,
      width: pixel(S.wd[c.id] ?? c.w),
      sortable: can.has(c.id) ? { sortKey: c.id, buttonDataAttributes: { "data-t-sort": c.id } } : undefined,
      renderCell: (l: Line<R>) => draw.cell(c, l.r)
    }))
  ];

  const sort = S.sort.map(s => ({
      sortKey: s.k,
      direction: s.d < 0 ? ("descending" as const) : ("ascending" as const)
    })),
    sortable = useTableSortable<Line<R>>({
      sort,
      isMultiSortEnabled: T.most > 1,
      /* the header says which column was pressed; which way it sorts first is the model's to say */
      onSortChange: next => {
        const turned = next.find(a => !sort.some(b => b.sortKey === a.sortKey && b.direction === a.direction)),
          /* the third press of a header would clear its sort: here it turns the order round again */
          cleared = sort.find(a => !next.some(b => b.sortKey === a.sortKey));
        if (turned) T.sortBy(turned.sortKey, next.length > 1);
        else if (cleared) T.sortBy(cleared.sortKey, next.length > 0);
      }
    }),
    selection = useTableSelection<Line<R>>({
      getIsItemSelected: l => S.tick.has(l.id),
      onSelectItem: e => T.tick([e.item.id], e.isSelected),
      onSelectAll: e => (e.isAllSelected ? T.tickShown() : T.untick()),
      getIsAllSelected: () => now.rows.length > 0 && now.rows.every(r => S.tick.has(T.spec.key(r))),
      getIsIndeterminate: () => S.tick.size > 0,
      getRowLabel: l => T.spec.name.v(l.r)
    }),
    sticky = useTableStickyColumns<Line<R>>({ startKeys: ["name"] }),
    resize = useTableColumnResize<Line<R>>({
      columnWidths: S.wd,
      minWidth: 64,
      maxWidth: 480,
      onColumnResizeEnd: T.resize
    }),
    page = useMemo<TablePlugin<Line<R>>>(
      () => ({
        rowModel: "flat",
        transformBodyRow: (props, l) => ({
          ...props,
          htmlProps: {
            ...props.htmlProps,
            className: [
              props.htmlProps.className,
              live.current.open === l.id ? "on" : "",
              T.state.foc === l.id ? "fc" : "",
              live.current.lineClass?.(l.r)
            ]
              .filter(Boolean)
              .join(" "),
            ...{ "data-t-row": String(l.id) },
            /* the whole line opens its person; a control in it does its own work */
            onClick: e => {
              if (e.target instanceof Element && e.target.closest("button,a,input,label,[role=listbox]")) return;
              T.state.foc = l.id;
              T.spec.open(l.id);
            }
          }
        }),
        transformScrollWrapper: props => ({
          ...props,
          htmlProps: {
            ...props.htmlProps,
            className: `${props.htmlProps.className ?? ""} ms-tscroll`,
            ...{ "data-t-scroll": "" },
            onScroll: e => nearEnd(e.currentTarget) && T.more()
          }
        })
      }),
      [T]
    );

  const line = (r: R): Line<R> => ({ id: T.spec.key(r), r }),
    /* a folded group sends one line, which its header stands for */
    data = (now.groupCol ? [...now.groups].flatMap(([k, rs]) => (S.coll.has(k) ? rs.slice(0, 1) : rs)) : now.rows)
      .slice(0, S.limit)
      .map(line),
    group = now.groupCol,
    grouped = useTableGroupedRows<Line<R>>({
      data,
      groupBy: l => (group ? String(group.v(l.r)) : ""),
      collapsedGroups: S.coll,
      onToggleGroup: T.fold,
      getRowKey: l => String(l.id),
      groupOrder: [...now.groups.keys()],
      renderGroupHeader: k => {
        const rs = now.groups.get(k) ?? [];
        return (
          <span className="ms-tgroup" data-t-gh={k}>
            {(group && draw.value?.(group, k)) ?? <b>{k}</b>}
            <small>{T.many(now.sizeOf(k))}</small>
            {rs.length ? roll?.(rs) : null}
          </span>
        );
      }
    });
  return (
    <Table<Line<R>>
      className="ms-tgrid"
      density="compact"
      hasHover
      textOverflow="truncate"
      columns={columns}
      data={group ? grouped.data : data}
      idKey={group ? grouped.idKey : l => l.id}
      plugins={{ selection, sortable, sticky, resize, page, ...(group ? { grouped: grouped.plugin } : {}) }}
    />
  );
}

/** the same lines on a phone: one card each, in the same order and groups */
function Cards<R>({ T, now, draw, card, roll, lineClass }: Props<R> & { now: ReturnType<Model<R>["look"]> }) {
  const S = T.state,
    end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const seen = new IntersectionObserver(es => es.some(e => e.isIntersecting) && T.more(), { rootMargin: "600px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, [T]);
  const one = (r: R) => {
    const id = T.spec.key(r);
    return (
      // biome-ignore lint/a11y/useKeyWithClickEvents: the name in the card is a button and takes the keyboard
      <li
        key={id}
        className={`${S.tick.has(id) ? "on" : ""} ${lineClass?.(r) ?? ""}`}
        data-t-row={String(id)}
        onClick={e => {
          if (e.target instanceof Element && !e.target.closest("button,a,input,label")) T.spec.open(id);
        }}
      >
        <CheckboxInput
          size="sm"
          isLabelHidden
          label={`Select ${T.spec.name.v(r)}`}
          value={S.tick.has(id)}
          onChange={on => T.tick([id], on)}
        />
        {card(r, now.rank.get(id) ?? 0)}
      </li>
    );
  };
  return (
    <>
      {now.groupCol ? (
        [...now.groups].map(([k, rs]) => (
          <div key={k}>
            <Press
              label={k}
              className="ms-tgroup"
              aria-expanded={!S.coll.has(k)}
              onClick={() => T.fold(k)}
              data-t-gh={k}
            >
              <Icon name={S.coll.has(k) ? "chevron-right" : "chevron-down"} />
              {(now.groupCol && draw.value?.(now.groupCol, k)) ?? <b>{k}</b>}
              <small>{T.many(now.sizeOf(k))}</small>
              {roll?.(rs)}
            </Press>
            {S.coll.has(k) ? null : <ul className="ms-tcards">{rs.slice(0, S.limit).map(one)}</ul>}
          </div>
        ))
      ) : (
        <ul className="ms-tcards">{now.rows.slice(0, S.limit).map(one)}</ul>
      )}
      <div ref={end} />
    </>
  );
}
