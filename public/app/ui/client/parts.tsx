/* What the list of clients and the tabs of one client draw: how strong the relationship is, a line of time, a contact, the state of a need,
   the choice of a list and bars. */
import { useState, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { List, ListItem } from "@astryxdesign/core/List";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import type { App } from "../../../../src/screen-types.ts";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { Logo, NeedState } from "../need-parts.tsx";
import { Pill } from "../table/cells.tsx";
import { usePhone } from "../table/table.tsx";
import type { Tally } from "./answers.ts";
import { LEVELS } from "./levels.ts";
import type { NeedLine } from "./needs.ts";
import { nameOf, teamSaid } from "./record.ts";
import { whenOf, type Line } from "./timeline.ts";
import type { Contact, Relationship } from "./types.ts";
import "./parts.css";

/** four bars and the word: how well the client is placed among the others over 12 months */
export function Level({ of: r }: { of: Relationship | null | undefined }) {
  const level = r && LEVELS[r.level];
  if (!level) return <span className="z">Not known yet</span>;
  const tip =
    r.level === "none"
      ? "No request in the last 12 months"
      : `${r.requests12} ${r.requests12 === 1 ? "request" : "requests"} in 12 months, ${r.filled12} filled. Place ${r.place} of ${r.of} active clients.`;
  return (
    <span className="cl-level" data-tip={tip}>
      <span aria-hidden="true">
        {[0, 1, 2, 3].map(i => (
          <i key={i} className={i < level.bars ? "on" : ""} />
        ))}
      </span>
      <span className={level.bars ? "" : "z"}>{level.word}</span>
    </span>
  );
}

/** the logo of a client: the kept picture, else its letter */
export const Mark = ({
  K,
  name,
  id,
  domain,
  size
}: {
  K: App;
  name: string;
  id: string;
  domain?: string | null;
  size: string;
}) => <Logo K={K} n={{ client: name, clientId: id, domain: domain ?? "", tone: "ink" }} size={size} />;

export const Decides = () => <Token size="sm" label="Decides" color="blue" />;

/** one line of the time of a client */
export const LineItem = ({ l, onClick }: { l: Line; onClick?: () => void }) => (
  <ListItem
    data-cl-line={l.kind}
    startContent={
      <span className={`cl-ico ${l.tone}`}>
        <Icon name={l.icon} />
      </span>
    }
    label={l.title}
    description={l.people ? l.people.join(", ") : l.text}
    endContent={<small className={l.soon ? "w" : ""}>{whenOf(l)}</small>}
    onClick={onClick}
  />
);

export const ContactFace = ({ of: c }: { of: Pick<Contact, "name"> }) => (
  <Face who={{ n: nameOf(c), i: "" }} size={28} />
);
export const roleOf = (c: Pick<Contact, "role" | "department">) =>
  [c.role, teamSaid(c.department)].filter(Boolean).join(" · ");

/** the state of a need: the app's own when a need is made of it, else the CRM's */
export function LineState({ l }: { l: NeedLine }) {
  const lead = l.request?.state?.label === "Lead";
  if (l.request && !l.request.open)
    return l.won ? <Pill tone="good" icon="check" label="Won" /> : <Pill tone="mute" icon="x" label="Lost" />;
  if (l.need) return <NeedState n={l.need} />;
  return <Pill tone="info" icon="circle-dot" label={lead ? "Lead" : "Open"} />;
}

type Choice = { id: string; label: string; n: number };
/** which lines of a list: those that hold some, with how many; one menu on a phone */
export function Which(props: { label: string; list: Choice[]; value: string; onChange: (id: string) => void }) {
  const phone = usePhone(),
    list = props.list.filter((c, i) => !i || c.n > 0 || c.id === props.value),
    said = (c: Choice) => `${c.label} ${c.n.toLocaleString("en-GB")}`;
  if (list.length < 2) return null;
  if (phone)
    return (
      <Selector
        size="sm"
        variant="secondary"
        label={props.label}
        isLabelHidden
        value={props.value}
        options={list.map(c => ({ value: c.id, label: said(c) }))}
        onChange={props.onChange}
      />
    );
  return (
    <SegmentedControl size="sm" label={props.label} value={props.value} onChange={props.onChange}>
      {list.map(c => (
        <SegmentedControlItem key={c.id} value={c.id} label={said(c)} data-cl-which={c.id} />
      ))}
    </SegmentedControl>
  );
}
export const Find = (props: { label: string; value: string; onChange: (word: string) => void }) => (
  // biome-ignore lint/a11y/noStaticElementInteractions: it only hears the search field inside it
  <div
    className="cl-find"
    onKeyDown={e => {
      if (e.key !== "Escape" || !props.value) return;
      /* the first Escape empties the search, the next one is the page's */
      e.stopPropagation();
      props.onChange("");
    }}
  >
    <TextInput
      size="sm"
      label={props.label}
      isLabelHidden
      placeholder={props.label}
      startIcon={<Icon name="search" />}
      hasClear
      value={props.value}
      onChange={props.onChange}
      data-cl-find=""
    />
  </div>
);

/** the first lines of a list, the others at a click */
export function Folded(props: { children: ReactNode[]; first: number; said?: string; whole?: boolean }) {
  const [open, setOpen] = useState(false),
    rest = props.children.length - props.first;
  return (
    <>
      <List className={props.whole ? "cl-whole" : ""}>
        {open ? props.children : props.children.slice(0, props.first)}
      </List>
      {rest > 0 ? (
        <Button
          className="cl-fold"
          size="sm"
          variant="ghost"
          label={open ? "Show less" : (props.said ?? (rest === 1 ? "See the 1 other" : `See the ${rest} others`))}
          aria-expanded={open}
          data-cl2-fold=""
          onClick={() => setOpen(!open)}
        />
      ) : null}
    </>
  );
}

/** words with how often each was said; `unit` stands after the figure */
export const Bars = ({ rows, unit = "" }: { rows: Tally; unit?: string }) => {
  const most = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <ul className="cl-bars">
      {rows.map(([word, n]) => (
        <li key={word} data-cl-bar={n}>
          <span>{word}</span>
          <b className="num">
            {n}
            {unit}
          </b>
          <i style={{ "--v": n / most }} />
        </li>
      ))}
    </ul>
  );
};
