/* The Searches part: a sentence to start one, the ways to start from something else, and the searches of the need. A search that is read
   or open stays in this part: the New search screen and the page of a search draw and mount themselves here (screen-need-search.ts). */
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { List, ListItem } from "@astryxdesign/core/List";
import { Token } from "@astryxdesign/core/Token";
import type { SearchField } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { O01NSX } from "../screen-need-search.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { O01SEARCHFOR } from "../screen.ts";
import { APPSERVICE } from "../words.ts";
import { Pill } from "./cells.tsx";
import { isReal } from "./facts.ts";
import { type PartOf, many } from "./parts.tsx";

const WAYS = [
  { id: "similar", icon: "users", label: "Find similar" },
  { id: "jd", icon: "file-text", label: "Job description" },
  { id: "boolean", icon: "code", label: "Boolean" },
  { id: "manual", icon: "mouse-pointer-click", label: "Select manually" }
];

/** the word before each group of criteria when they read as one sentence, in its order */
const LINKS: { [group: string]: string } = {
  titles: "A",
  loc: "in",
  years: "with",
  lang: "who speaks",
  skills: "who knows",
  comp: "at",
  ind: "who has worked in",
  key: "mentions",
  rules: "rules of contact"
};
const ORDER = Object.keys(LINKS);

function Sentence({ groups }: { groups: SearchField[] }) {
  const place = (g: SearchField) => (ORDER.includes(g.id) ? ORDER.indexOf(g.id) : ORDER.length);
  return (
    <div className="nd-sent" data-s-sxchips="">
      {[...groups]
        .sort((a, b) => place(a) - place(b))
        .map(g => (
          <span key={g.id}>
            {g.inc.length ? <small>{LINKS[g.id] ?? g.l.toLowerCase()}</small> : null}
            {g.inc.map(v => (
              <Token key={v} size="sm" label={v} />
            ))}
            {g.exc.length ? <small>leaving out</small> : null}
            {g.exc.map(v => (
              <Token key={v} size="sm" icon={<Icon name="ban" size={12} />} label={v} />
            ))}
          </span>
        ))}
    </div>
  );
}

function Write({ K, n }: PartOf) {
  const field = useRef<HTMLTextAreaElement>(null),
    marks = useRef<HTMLSpanElement>(null),
    [text, setText] = useState(() => P.draftOf(n)),
    groups = P.criteriaOf(n),
    ready = !!text.trim() || groups.length > 0,
    run = () => (ready ? P.runSearch(n, field.current?.value ?? "") : field.current?.focus());
  useLayoutEffect(() => {
    /* what is typed is marked as it is read, as on the New search screen */
    O01SEARCHFOR.box(K, field.current, marks.current);
  }, [K]);
  return (
    <section data-s-run="">
      <Title said={`${APPSERVICE.searchHead} and CRM`}>Who do you look for</Title>
      {groups.length ? <Sentence groups={groups} /> : null}
      <div className="nd-box o01nt-sxq">
        <span className="o01q o01nt-sxm">
          <span className="o01hl" data-s-sxhl="" aria-hidden="true" ref={marks} />
          <textarea
            ref={field}
            rows={2}
            spellCheck={false}
            autoComplete="off"
            aria-label="Who do you look for"
            placeholder="Write who you look for, in one sentence, or start from one of the four ways."
            defaultValue={text}
            data-s-sq=""
            onChange={e => {
              O01SEARCHFOR.setDraft(P.SKEY(n), e.target.value);
              setText(e.target.value);
            }}
            onKeyDown={e => {
              if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
              e.preventDefault();
              e.stopPropagation();
              run();
            }}
          />
        </span>
        <div className="nd-ways">
          {WAYS.map(w => (
            <Button
              key={w.id}
              size="sm"
              variant="ghost"
              label={w.label}
              icon={<Icon name={w.icon} />}
              data-s-way={w.id}
              data-nsx-way={w.id}
            />
          ))}
          <Button
            className="ms-end"
            size="sm"
            variant="secondary"
            label="Run search"
            icon={<Icon name="search" />}
            aria-disabled={!ready}
            data-tip={ready ? "Run search  ⌘↵" : "Write who you look for first"}
            data-s-runsearch=""
            onClick={run}
          />
        </div>
      </div>
    </section>
  );
}

function Lines({ K, n }: PartOf) {
  const X = P.data(K),
    list = P.searchesOf(n);
  if (!list.length)
    return (
      <EmptyState
        isCompact
        headingLevel={2}
        icon={<Icon name="search" size={22} />}
        title="No search yet"
        description="Write who you look for above, or start from one of the four ways."
      />
    );
  return (
    <section>
      <Title said={plus(list.length, "search", "searches")}>Searches of this need</Title>
      <List hasDividers data-s-slist="">
        {list.map((s, j) => {
          const { mine, fresh, found, st } = P.searchLine(s);
          return (
            <ListItem
              key={X.searches.indexOf(s)}
              data-s-sline={j}
              startContent={<Icon name={s.ic || "search"} size={16} />}
              label={P.nameOf(s)}
              description={s.sched}
              onClick={() => O01NSX.open(X.searches.indexOf(s))}
              endContent={
                <span className="nd-line">
                  <small className="num" data-s-sfound="">
                    {st.none
                      ? ""
                      : found == null
                        ? plus(mine, "person", "people")
                        : `${many(found)} found · ${many(mine)} in the need`}
                    {st.prog ? ` · ${st.prog}` : ""}
                  </small>
                  {fresh ? <Badge variant="info" label={`${fresh} new`} /> : null}
                  <span data-tip={st.tip} data-s-sstate="">
                    <Pill tone={st.tone} icon={st.ic} label={st.t} />
                  </span>
                  {isReal() && st.none && /running/i.test(s.state || "") ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      label="Run now"
                      icon={<Icon name="play" />}
                      data-s-runnow={j}
                      onClick={e => {
                        e.stopPropagation();
                        P.runNow(n, s);
                      }}
                    />
                  ) : null}
                </span>
              }
            />
          );
        })}
      </List>
    </section>
  );
}

const headOf = (end: string) =>
  `<div class="o01nt-sxh"><span class="o01nt-lab">Who do you look for</span><span class="sp"></span><small>${APPSERVICE.searchHead} and CRM</small>${end}</div>`;

export function Searches(part: PartOf) {
  const { K, n, bump } = part,
    X = P.data(K),
    key = P.SKEY(n),
    list = P.searchesOf(n),
    box = useRef<HTMLDivElement>(null),
    hosted = useRef<HTMLDivElement>(null),
    windows = useRef<HTMLDivElement>(null),
    open = O01NSX.openOf(X, list),
    reading = !open && O01NSX.s1On(key);
  /* the hosted screens are HTML with their own code: drawn and mounted again at each drawing of this part, as those screens expect */
  useLayoutEffect(() => {
    O01NSX.keepTop();
    if (hosted.current)
      hosted.current.innerHTML = open ? O01NSX.openHTML(K, open, list.length) : reading ? O01NSX.s1HTML(K, headOf) : "";
    if (windows.current) windows.current.innerHTML = open ? "" : O01NSX.wayHTML(K);
    K.icons();
    O01NSX.mount({
      K,
      X,
      n,
      key,
      list: () => P.searchesOf(n),
      panel: () => box.current,
      /* its moves press a button of the new drawing at once */
      repaint: () => flushSync(bump),
      fold: () => flushSync(bump)
    });
    O01NSX.putTop();
  });
  return (
    <div className="nd-stack" ref={box}>
      <div ref={hosted} />
      {open ? null : (
        <>
          {reading ? null : <Write {...part} />}
          <Lines {...part} />
        </>
      )}
      <div ref={windows} />
    </div>
  );
}
