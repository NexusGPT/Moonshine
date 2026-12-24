/* The Searches part: a sentence to start one, the ways to start from something else, and the searches of the need. A sentence that is read
   and a search that is open stay in this part, drawn by the parts of their own pages (screen-need-search.ts holds the moves). */
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { List, ListItem } from "@astryxdesign/core/List";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Token } from "@astryxdesign/core/Token";
import type { SearchField } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { O01NSX } from "../screen-need-search.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { Marked } from "../search/marked.tsx";
import { piecesOf } from "../search/marks.ts";
import { ReadBox, Reading } from "../search/read-box.tsx";
import { run as runWay } from "../search/run.ts";
import { readText } from "../search/service.ts";
import { M, setDraft } from "../search/state.ts";
import { WayWindow } from "../search/ways.tsx";
import { APPSERVICE } from "../words.ts";
import { Pill } from "../table/cells.tsx";
import { isReal } from "./facts.ts";
import { type PartOf, many } from "./parts.tsx";

const OpenSearch = lazy(() => import("../searches/searches.tsx").then(m => ({ default: m.SearchPage })));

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

type Read = Awaited<ReturnType<typeof readText>>;

function Write({ n }: PartOf) {
  const field = useRef<HTMLTextAreaElement>(null),
    [text, setText] = useState(() => P.draftOf(n)),
    [read, setRead] = useState<Read>(null),
    groups = P.criteriaOf(n),
    ready = !!text.trim() || groups.length > 0,
    run = () => (ready ? P.runSearch(n, text) : field.current?.focus());
  useEffect(() => {
    /* what is typed is marked as it is read, as on the New search page; an answer for an older text is dropped */
    if (!text.trim()) return;
    const stop = new AbortController(),
      wait = setTimeout(async () => {
        const fields = await readText(text, stop.signal);
        if (!stop.signal.aborted) setRead(fields);
      }, 150);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [text]);
  return (
    <section data-s-run="">
      <Title said={`${APPSERVICE.searchHead} and CRM`}>Who do you look for</Title>
      {groups.length ? <Sentence groups={groups} /> : null}
      <div className="nd-box">
        <Marked
          field={field}
          value={text}
          pieces={piecesOf(text, read)}
          label="Who do you look for"
          hint="Write who you look for, in one sentence, or start from one of the four ways."
          hook={{ "data-s-sq": "" }}
          onChange={v => {
            setDraft(P.SKEY(n), v);
            setText(v);
          }}
          onKeyDown={e => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
            e.preventDefault();
            e.stopPropagation();
            run();
          }}
        />
        <div className="nd-ways">
          {WAYS.map(w => (
            <Button
              key={w.id}
              size="sm"
              variant="ghost"
              label={w.label}
              icon={<Icon name={w.icon} />}
              data-s-way={w.id}
              onClick={() => O01NSX.openWay(w.id)}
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

/** goes to the same thing on its own page, with a way back */
const FullScreen = ({ says }: { says: string }) => (
  <Button
    size="sm"
    variant="ghost"
    label="Full screen"
    icon={<Icon name="maximize-2" />}
    data-tip={says}
    data-nsx-full=""
    onClick={O01NSX.full}
  />
);

export function Searches(part: PartOf) {
  const { K, n, bump } = part,
    X = P.data(K),
    key = P.SKEY(n),
    list = P.searchesOf(n),
    open = O01NSX.openOf(X, list),
    reads = !open && O01NSX.readsFor(key),
    own = O01NSX.startKit(K),
    way = open ? null : O01NSX.way();
  useLayoutEffect(() => {
    /* its moves press a button of the new drawing at once */
    O01NSX.drawn({ K, X, n, key, list: () => P.searchesOf(n), repaint: () => flushSync(bump) });
  });
  if (open)
    return (
      <div className="nd-stack" data-nsx-open="">
        <div className="nd-back">
          <Button
            size="sm"
            variant="ghost"
            label="All searches of this need"
            icon={<Icon name="chevron-left" />}
            endContent={<small className="num">{list.length}</small>}
            data-nsx-list=""
            onClick={O01NSX.close}
          />
          <FullScreen says="Open this search on its own page" />
        </div>
        <Suspense fallback={<Skeleton height={320} />}>
          <OpenSearch key={open.at} K={O01NSX.pageKit(K)} state="one" hosted />
        </Suspense>
      </div>
    );
  return (
    <div className="nd-stack">
      {reads ? (
        <section data-nsx-s1="">
          <Title
            said={`${APPSERVICE.searchHead} and CRM`}
            end={<FullScreen says="Open this reading on the New search page" />}
          >
            Who do you look for
          </Title>
          {M.reading || !M.read ? <Reading /> : <ReadBox K={own} R={M.read} change={O01NSX.change} />}
        </section>
      ) : (
        <Write {...part} />
      )}
      <Lines {...part} />
      {way ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: one key for the whole window
        <div
          onKeyDown={e => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
            e.preventDefault();
            e.stopPropagation();
            runWay(own);
          }}
        >
          <WayWindow K={own} state={way} />
        </div>
      ) : null}
    </div>
  );
}
