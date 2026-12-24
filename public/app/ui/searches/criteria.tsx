/* The criteria of the open search: one line of what it asks for, or the lines that change it, with what the AI reading left to say. */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Token } from "@astryxdesign/core/Token";
import type { App, SearchCrit, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { CritRows } from "../search/rows.tsx";
import { APPBRAND } from "../words.ts";
import { R, again, data, str } from "./base.ts";
import { WHEN, dfltPlace, whenOf } from "./body.ts";
import { answerUnsure, anyPlace, dropEmployer, editCrit, setWhen } from "./edit.ts";
import { groups } from "./facts.ts";
import { labOf, order } from "./keywords.ts";
import { openFields } from "./moves.ts";
import { cutWords, share } from "./notes.ts";
import { critOf } from "./rows.ts";

const unsureOf = (S: SearchRec) => S.aiRead?.unsure ?? [];
export const added = (S: SearchRec, id: string, v: string) =>
  S.aiRead?.added?.[id]?.includes(v) ? (
    <small data-ai-added="" data-tip="Added by the AI reading: a close term, searched too">
      added
    </small>
  ) : null;

function When({ K, S, field }: { K: App; S: SearchRec; field: string }) {
  const now = WHEN.find(([id]) => id === whenOf(S, field)) ?? WHEN[0];
  return (
    <DropdownMenu
      button={{
        size: "sm",
        variant: "ghost",
        label: now[1],
        endContent: <Icon name="chevron-down" />,
        "data-sr-when": field,
        "data-tip": `Search the ${field === "titles" ? "job title" : "company"} as current, past, or current or past`
      }}
      items={WHEN.map(([id, l]) => ({
        label: <span data-sr-whenv={id}>{l}</span>,
        endContent: id === now[0] ? <Icon name="check" /> : undefined,
        onClick: () => setWhen(K, S, field, id)
      }))}
    />
  );
}

/** what else stands on the line of a field */
export function Extra({ K, S, field }: { K: App; S: SearchRec; field: string }) {
  const boss = field === "titles" ? S.employer?.titles : null,
    says = share(S, field);
  return (
    <>
      {field === "titles" || field === "comp" ? <When K={K} S={S} field={field} /> : null}
      {boss ? (
        <Token
          size="sm"
          label={boss.label}
          data-ai-employer=""
          data-tip={boss.why || boss.label}
          endContent={<small>added</small>}
          onRemove={() => dropEmployer(K, S)}
        />
      ) : null}
      {field === "titles" ? <Research S={S} /> : null}
      {says ? <small data-ai-share={field}>{says}</small> : null}
    </>
  );
}
/** terms the reading would look up; they are not searched */
const Research = ({ S }: { S: SearchRec }) => (
  <>
    {(S.aiRead?.research ?? [])
      .filter(r => r.term)
      .map(r => (
        <Token
          key={r.term}
          size="sm"
          className="srs-maybe"
          label={r.term}
          data-ai-research=""
          data-tip={r.question || `${APPBRAND.name} would look this term up`}
        />
      ))}
  </>
);

/** values the AI reading was not sure of: not searched until one is kept */
export function Unsure({ K, S }: { K: App; S: SearchRec }) {
  const X = data(K),
    list = unsureOf(S);
  if (!list.length) return null;
  return (
    <div data-cl-row="sug">
      <dt>
        <Icon name="users" />
        Suggested
      </dt>
      <dd>
        {list.map((u, i) => {
          const name = X.groups.find(g => g.id === u.field)?.l ?? u.field;
          return (
            <span key={`${u.field}${u.value}`} className="srs-sug" data-ai-sug={i}>
              <Button
                size="sm"
                variant="secondary"
                className="srs-maybe"
                label={`${name}: ${u.side === "exc" ? "not " : ""}${u.value}`}
                icon={<Icon name="plus" />}
                data-tip="Keep it: searched from the next run"
                data-ai-keep={i}
                onClick={() => answerUnsure(K, X, S, i, true)}
              />
              <Button
                size="sm"
                variant="ghost"
                isIconOnly
                label="Not this"
                icon={<Icon name="x" />}
                data-tip="Not this"
                data-ai-not={i}
                onClick={() => answerUnsure(K, X, S, i, false)}
              />
            </span>
          );
        })}
        {[...new Set(list.map(u => u.field))].map(id => (
          <small key={id}>{share(S, id)}</small>
        ))}
        <small>Not searched until you keep one</small>
      </dd>
    </div>
  );
}

/** what of the sentence the search does not ask for, and why it reads as it does */
export function Aside({ S, state }: { S: SearchRec; state: "one" | "confirm" }) {
  const a = S.aiRead;
  if (!a) return null;
  if (a.ok === false)
    return <small data-ai-line="fallback">The AI reading was not available; the marks of the box were used.</small>;
  const aside = a.aside ?? [],
    judge =
      S.at == null
        ? []
        : aside.filter(x => (x.kind === "no_field" || x.kind === "soft_trait") && str(x.label || x.words)),
    never = [...new Set(aside.filter(x => x.kind === "protected_trait").map(x => str(x.label || x.words)))].filter(
      Boolean
    ),
    reasons = (a.reasons ?? []).filter(r => r.why && r.why !== S.empGone),
    n = unsureOf(S).length;
  return (
    <>
      {judge.length ? (
        <div
          className="srs-judge"
          data-ai-eval=""
          data-tip={`Not in the search. ${APPBRAND.name} reads them on each profile once they are criteria of the need`}
        >
          <span>To evaluate, not searched</span>
          {judge.map(x => {
            const words = str(x.words || x.label);
            return (
              <span key={words} className="srs-sug" title={words}>
                {str(x.label || x.words)}
                <Button
                  size="sm"
                  variant="ghost"
                  label="Add as criterion"
                  icon={<Icon name="plus" />}
                  data-ai-addcrit=""
                  data-go="o01-criteria"
                  data-arg={`cwq=${encodeURIComponent(words)}&back=${encodeURIComponent(`state=${state}&s=${S.at}`)}`}
                />
              </span>
            );
          })}
        </div>
      ) : null}
      {reasons.map(r => (
        <small key={r.why} data-ai-reasons="">
          {r.why}
        </small>
      ))}
      {n || never.length ? (
        <small data-ai-line="aside">
          {[
            n ? `${n} suggested ${n === 1 ? "value" : "values"}, not searched yet` : "",
            never.length ? `Never used: ${never.join(", ")}` : ""
          ]
            .filter(Boolean)
            .join(". ")}
        </small>
      ) : null}
    </>
  );
}

/** the first value of a field, how many more it has, and what it leaves out */
const Short = ({ c }: { c: Pick<SearchCrit, "inc" | "exc"> }) => (
  <>
    {c.inc[0]}
    {c.inc.length > 1 ? <small className="num"> +{c.inc.length - 1}</small> : null}
    {c.exc.length ? (
      <span className="srs-not">
        {" "}
        not {c.exc[0]}
        {c.exc.length > 1 ? ` +${c.exc.length - 1}` : ""}
      </span>
    ) : null}
  </>
);
type Bit = { id: string; icon: string; name: string; whole: string; body: ReactNode; end?: ReactNode };
function bits(K: App, S: SearchRec): Bit[] {
  const X = data(K),
    crit = order(S),
    kg = groups(S),
    cut = cutWords(S),
    out: Bit[] = crit.map(c => {
      const [icon, name] = labOf(X, c.id, c),
        words = c.id === "key" && kg.length > 0;
      return {
        id: c.id,
        icon,
        name,
        whole: words
          ? kg.map((w, i) => `${i ? "and any of" : "any of"} ${w.join(", ")}`).join("; ")
          : [...c.inc, ...c.exc.map(v => `not ${v}`)].join(", "),
        body: words ? (
          kg.map((w, i) => (
            <span key={w.join()}>
              {i ? " · " : ""}
              <Short c={{ inc: w, exc: [] }} />
            </span>
          ))
        ) : (
          <Short c={c} />
        ),
        end:
          c.id === "key" && cut ? (
            <small
              className="w"
              data-kwn=""
              data-tip={`${cut} ${cut === 1 ? "word is" : "words are"} not searched: the people search takes at most 8 groups, 40 words a group and 60 characters a word, and a run at most 12 queries. Details: the run's counters`}
            >
              {cut} not searched
            </small>
          ) : null
      };
    }),
    has = (id: string) => crit.some(c => c.id === id),
    [icon, name] = labOf(X, "lang"),
    any: Bit = { id: "lang", icon, name, whole: "Any", body: <span className="z">Any</span> },
    where = dfltPlace(S);
  if (!has("lang")) {
    const i = out.findIndex(b => b.id === "loc");
    out.splice(i + 1, 0, any);
  }
  if (where?.place) {
    const [icon, name] = labOf(X, "loc");
    out.unshift({
      id: "loc",
      icon,
      name,
      whole: `${where.place}, by default: ${where.why}, as the search names no place`,
      body: where.place,
      end: (
        <>
          <small>default</small>
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            label="Search everywhere"
            icon={<Icon name="x" size={12} />}
            data-tip="Remove: search everywhere"
            data-noplace=""
            onClick={() => anyPlace(K, S)}
          />
        </>
      )
    });
  }
  return out;
}

export function Criteria({ K, S }: { K: App; S: SearchRec }) {
  const X = data(K),
    box = useRef<HTMLElement>(null),
    crit = critOf(S),
    shown = crit === S.crit ? S : { ...S, crit },
    all = order(shown),
    list = bits(K, shown),
    sug = unsureOf(S).length,
    narrow = S.kgo?.length ?? 0,
    toggle = (row?: string) => {
      R.clOpen = !R.clOpen;
      again(K);
      if (row) box.current?.querySelector(`[data-cl-row="${row}"]`)?.scrollIntoView({ block: "nearest" });
    };
  /* the line at rest holds whole values only: those with no room are counted on Edit */
  const line = useRef<HTMLSpanElement>(null),
    more = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = line.current;
    if (!el) return;
    const fit = () => {
      const kids = [...el.children].filter(k => k instanceof HTMLElement);
      for (const k of kids) k.hidden = false;
      const end = el.getBoundingClientRect().right + 0.5,
        over = kids.filter(k => k.getBoundingClientRect().right > end);
      for (const k of over) k.hidden = true;
      if (more.current) more.current.textContent = over.length ? `, ${over.length} more` : "";
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    return () => seen.disconnect();
  });
  if (R.clOpen)
    return (
      <section ref={box} className="srs-crit" data-crit-line="" data-crit-open="">
        <Title
          said="A person matches when the profile holds at least one word of each keyword group."
          end={
            <>
              <Button
                size="sm"
                variant="ghost"
                label="All fields"
                data-tip="Every field of this search"
                data-sr-fields=""
                onClick={() => openFields(K, S)}
              />
              <Button
                size="sm"
                variant="secondary"
                label="Done"
                aria-expanded
                data-cl-tog=""
                onClick={() => toggle()}
              />
            </>
          }
        >
          Criteria <span className="num">{all.length}</span>
        </Title>
        <CritRows
          X={X}
          of={shown}
          edit={e => editCrit(K, X, S, e)}
          tag={(id, v) => added(S, id, v)}
          extra={id => <Extra K={K} S={S} field={id} />}
        >
          <Unsure K={K} S={S} />
        </CritRows>
        <div className="srs-says">
          <Aside S={S} state="one" />
        </div>
      </section>
    );
  return (
    <section ref={box} className="srs-line" data-crit-line="">
      <Button
        size="sm"
        variant="ghost"
        label={`Criteria ${all.length}`}
        icon={<Icon name="chevron-down" />}
        aria-expanded={false}
        data-cl-tog=""
        onClick={() => toggle()}
      />
      <span ref={line} className="srs-bits">
        {all.length ? null : <span className="z">No search criterion yet</span>}
        {list.map(b => (
          <span key={b.id} data-cl={b.id} data-tip={`${b.name}: ${b.whole || "Any"}`}>
            <Icon name={b.icon} size={12} />
            <small>{b.name}</small>
            {b.body}
            {b.end}
          </span>
        ))}
        {sug ? (
          <Button
            size="sm"
            variant="ghost"
            className="srs-maybe"
            label={`${sug} ${sug === 1 ? "suggestion" : "suggestions"}`}
            data-tip="Suggested by the AI reading, not searched yet: open the criteria to keep one"
            data-cl-sug=""
            onClick={() => toggle("sug")}
          />
        ) : null}
      </span>
      {narrow ? (
        <Button
          size="sm"
          variant="ghost"
          label={`${narrow} to narrow`}
          icon={<Icon name="tag" />}
          data-tip="Keyword groups offered to narrow the search: open the criteria to add one"
          data-cl-key=""
          onClick={() => toggle("key")}
        />
      ) : null}
      <Button size="sm" variant="secondary" label="Edit the criteria" data-cl-edit="" onClick={() => toggle()}>
        <span>
          Edit
          <span ref={more} />
        </span>
      </Button>
    </section>
  );
}
