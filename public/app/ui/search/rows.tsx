/* The criteria of a search, a line for each field: a value can go or be added, the keywords stand in groups (a person holds at least one word
   of each group). The read sentence of a new search and the page of a search draw the same lines. */
import { type ReactNode, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Token } from "@astryxdesign/core/Token";
import type { Needs, SearchLike } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { O01PK } from "../place-pick.ts";
import { O01SRC } from "../screen-searches-cols.ts";
import { O01SRL } from "../screen-searches-crit.ts";

export type Edit = {
  del?: [field: string, value: string];
  add?: [field: string, values: string[]];
  kwdel?: [group: number, word: string];
  kwadd?: [group: number, words: string[]];
  offer?: number;
  gdel?: number;
};
type Extras = {
  /** a mark beside one value */
  tag?: (id: string, v: string) => ReactNode;
  /** what else stands on the line of a field: a choice, its share of the people */
  extra?: (id: string) => ReactNode;
};
/** how many words of a group and how many offered groups show before "+n" */
const WORDS = 9,
  OFFERS = 6;
/** the fields that always have a line, in their order */
const FIRST = ["loc", "lang", "key", "years"];

/** one value of a criterion; a left-out one says so with its sign */
const Value = (props: { v: string; out?: boolean; tag?: ReactNode; hook: object; onRemove: () => void }) => (
  <Token
    size="sm"
    color={props.out ? "red" : undefined}
    icon={props.out ? <Icon name="ban" size={12} /> : undefined}
    label={props.v}
    endContent={props.tag}
    onRemove={props.onRemove}
    {...props.hook}
  />
);
const Quiet = ({ children }: { children: ReactNode }) => <small>{children}</small>;

/** the field that opens in the place of "Add": Enter adds what is typed and stays open, Escape or an empty Enter closes it */
function Adder(props: { hook: object; place?: boolean; hint: string; add: (vs: string[]) => void; shut: () => void }) {
  return (
    <input
      className="sch-in"
      // biome-ignore lint/a11y/noAutofocus: it opens because the person asked to type here
      autoFocus
      autoComplete="off"
      aria-label={props.place ? "Add a place" : "Add a value"}
      placeholder={props.hint}
      {...(props.place ? { "data-o01pk": "" } : {})}
      {...props.hook}
      onKeyDown={e => {
        if (e.key !== "Enter" && e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        const vs = e.key === "Enter" ? O01PK.valuesOf(e.currentTarget) : [];
        if (!vs.length) return props.shut();
        e.currentTarget.value = "";
        props.add(vs);
      }}
    />
  );
}

export function CritRows(props: { X: Needs; of: SearchLike; edit: (e: Edit) => void; children?: ReactNode } & Extras) {
  const { X, of: S, edit, tag, extra } = props,
    [adding, setAdding] = useState<string | number | null>(null),
    [whole, setWhole] = useState<number[]>([]),
    [allOffers, setAllOffers] = useState(false),
    crit = O01SRL.order(S),
    groups = O01SRC.groups(S),
    offers = S.kgo || [],
    shut = () => setAdding(null);
  const adder = (id: string, label = "Add") =>
    adding === id ? (
      <Adder
        hook={{ "data-cl-in": id }}
        place={id === "loc"}
        hint={id === "loc" ? "Type a place, then Enter" : "Type, then Enter"}
        add={vs => edit({ add: [id, vs] })}
        shut={shut}
      />
    ) : (
      <Button
        size="sm"
        variant="ghost"
        label={label}
        icon={<Icon name="plus" />}
        data-cl-add={id}
        onClick={() => setAdding(id)}
      />
    );
  const line = (id: string, body: ReactNode) => {
    const [icon, label] = O01SRL.labOf(
      X,
      id,
      crit.find(c => c.id === id)
    );
    return (
      <div key={id} data-cl-row={id}>
        <dt>
          <Icon name={icon} />
          {label}
        </dt>
        <dd>{body}</dd>
      </div>
    );
  };
  const values = (id: string, none?: string) => {
    const c = crit.find(x => x.id === id);
    if (!c) return none ? <Quiet>{none}</Quiet> : null;
    return (
      <>
        {[...c.inc.map(v => ({ v, out: false })), ...c.exc.map(v => ({ v, out: true }))].map(({ v, out }) => (
          <Value
            key={`${out}${v}`}
            v={v}
            out={out}
            tag={tag?.(id, v)}
            hook={{ "data-cl-v": v }}
            onRemove={() => edit({ del: [id, v] })}
          />
        ))}
      </>
    );
  };
  const shown = groups.length ? (adding === groups.length ? [...groups, []] : groups) : [[]];
  const keywords = (
    <>
      {shown.map((words, i) => {
        const seen = whole.includes(i) ? words : words.slice(0, WORDS);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a group of words is known by its place alone
          <span className="sch-kg" data-kg={i} key={i}>
            <Quiet>{i ? "and any of" : "any of"}</Quiet>
            {seen.map(v => (
              <Value
                key={v}
                v={v}
                tag={tag?.("key", v)}
                hook={{ "data-kw-v": v }}
                onRemove={() => edit({ kwdel: [i, v] })}
              />
            ))}
            {seen.length < words.length ? (
              <Button
                size="sm"
                variant="ghost"
                label={`+${words.length - seen.length}`}
                data-kw-more={i}
                onClick={() => setWhole([...whole, i])}
              />
            ) : null}
            {words.length >= O01SRL.KW_MAX ? (
              <Quiet>{O01SRL.KW_MAX} words at most</Quiet>
            ) : adding === i ? (
              <Adder
                hook={{ "data-kw-in": i }}
                hint="A word, then Enter"
                add={vs => edit({ kwadd: [i, vs] })}
                shut={shut}
              />
            ) : (
              <Button
                size="sm"
                variant="ghost"
                label="Add"
                icon={<Icon name="plus" />}
                data-kw-add={i}
                onClick={() => setAdding(i)}
              />
            )}
            {words.length && (shown.length > 1 || S.kgf?.[i]) ? (
              <Button
                size="sm"
                variant="ghost"
                isIconOnly
                label="Remove this group"
                data-tip="Remove this group"
                icon={<Icon name="x" />}
                data-kw-gdel={i}
                onClick={() => edit({ gdel: i })}
              />
            ) : null}
          </span>
        );
      })}
      {shown.length < O01SRL.KG_MAX && shown[shown.length - 1].length ? (
        <Button
          size="sm"
          variant="ghost"
          label="New group"
          icon={<Icon name="plus" />}
          data-kw-newg=""
          onClick={() => setAdding(groups.length)}
        />
      ) : null}
      {offers.length ? (
        <span className="sch-kg" data-kw-narrow="">
          <Quiet>Narrow with</Quiet>
          {(allOffers ? offers : offers.slice(0, OFFERS)).map((o, j) => (
            <Button
              key={o.label}
              size="sm"
              variant="secondary"
              label={`${o.label} · ${o.words.length}`}
              icon={<Icon name="plus" />}
              data-tip={o.words.join(", ")}
              data-kw-offer={j}
              onClick={() => edit({ offer: j })}
            />
          ))}
          {offers.length > OFFERS && !allOffers ? (
            <Button
              size="sm"
              variant="ghost"
              label={`+${offers.length - OFFERS}`}
              data-kw-offall=""
              onClick={() => setAllOffers(true)}
            />
          ) : null}
        </span>
      ) : null}
    </>
  );
  return (
    <dl className="sch-rows" data-crit-rows="">
      {line(
        "loc",
        <>
          {values("loc")}
          {adder("loc")}
        </>
      )}
      {line(
        "lang",
        <>
          {values("lang", "Any language")}
          {adder("lang")}
        </>
      )}
      {line("key", keywords)}
      {line(
        "years",
        <>
          {values("years", "Any")}
          {extra?.("years")}
        </>
      )}
      {crit
        .filter(c => !FIRST.includes(c.id))
        .map(c =>
          line(
            c.id,
            <>
              {values(c.id)}
              {adder(c.id)}
              {extra?.(c.id)}
            </>
          )
        )}
      {crit.some(c => c.id === "titles")
        ? null
        : line(
            "titles",
            <>
              <Quiet>Not used as a filter: the role is searched as keywords, which is wider</Quiet>
              {adder("titles", "Add an exact title")}
            </>
          )}
      {props.children}
    </dl>
  );
}
