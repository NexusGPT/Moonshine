/* The People part of a need: what its searches and its scores go by, then the table of its people. */
import { useState } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { List, ListItem } from "@astryxdesign/core/List";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import type { App, Need, Person } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { SaidLine } from "../missing.tsx";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { needNext } from "../searches/schedule.ts";
import { cwConfirm, cwPropose } from "../search/crit.ts";
import { saveCsv } from "../table/files.ts";
import { BigTable } from "../table/table.tsx";
import { PersonCard, StatusMenu, drawPeople } from "./cells.tsx";
import { isReal } from "./facts.ts";
import type { PartOf } from "./parts.tsx";

const Go = ({ label, to, arg }: { label: string; to: string; arg?: string }) => (
  <Button size="sm" variant="ghost" label={label} data-go={to} data-arg={arg} />
);

/** the criteria of the searches, those of the score, and when the searches run; one line until it is opened */
function Setup({ K, n }: { K: App; n: Need }) {
  const X = P.data(K),
    { Q } = P,
    searches = P.searchesOf(n),
    groups = isReal() && !searches.length ? [] : P.criteriaOf(n),
    crit = P.critOwn(n) ? X.model.crit : [],
    { w, neutral } = X.model.S,
    next = searches.length ? needNext(X, n) : "None";
  return (
    <section className="nd-setup">
      <Press
        label="Criteria and schedule"
        className="nd-open"
        aria-expanded={Q.open}
        data-s-open=""
        onClick={() => {
          Q.open = !Q.open;
          P.again(K);
        }}
      >
        <Icon name={Q.open ? "chevron-down" : "chevron-right"} />
        <b>Criteria and schedule</b>
        <small>
          {[
            plus(groups.length, "search criterion", "search criteria"),
            P.critOk(n) ? plus(crit.length, "assessment criterion", "assessment criteria") : "no assessment criteria",
            plus(searches.length, "search", "searches"),
            next === "None" ? "" : `next run ${next}`
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </Press>
      {Q.open ? (
        <div className="nd-three">
          <div>
            <Title
              said="They decide who comes back"
              end={<Go label="Edit" to="o01-search" arg="state=manual&from=need" />}
            >
              Search criteria
            </Title>
            <dl className="nd-facts">
              {groups.map(g => (
                <div key={g.id}>
                  <dt>{g.l}</dt>
                  <dd>
                    {g.inc.map(v => (
                      <Token key={v} size="sm" label={v} />
                    ))}
                    {g.exc.map(v => (
                      <Token key={v} size="sm" icon={<Icon name="ban" size={12} />} label={`not ${v}`} />
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            {groups.length ? null : <p className="z">None yet</p>}
          </div>
          <div>
            <Title said="They rank and explain" end={<Go label="Calibrate" to="o01-criteria" />}>
              Assessment criteria
            </Title>
            <ul className="nd-crit">
              {crit.map(c => (
                <li key={c.id}>
                  <span title={c.def}>{c.name}</span>
                  {c.must ? (
                    <Badge className="ms-ink" label="Must-have" />
                  ) : (
                    <>
                      <i style={{ "--v": w[c.id] / 100 }} />
                      <b className="num">{w[c.id]}%</b>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {crit.length ? null : <p className="z">None yet</p>}
            <div className="nd-unsure">
              <span>An unsure answer counts as</span>
              <SegmentedControl
                size="sm"
                label="An unsure answer counts as"
                value={String(neutral)}
                onChange={v => P.setNeutral(+v)}
              >
                <SegmentedControlItem value="0" label="Strict 0" data-s-neu="0" />
                <SegmentedControlItem value="3" label="Cautious 3" data-s-neu="3" />
                <SegmentedControlItem value="5" label="Middle 5" data-s-neu="5" />
              </SegmentedControl>
            </div>
          </div>
          <div>
            <Title end={<Go label="New search" to="o01-search" />}>Schedule and runs</Title>
            <List density="compact">
              {searches.map(s => {
                const { mine, fresh, st } = P.searchLine(s);
                return (
                  <ListItem
                    key={X.searches.indexOf(s)}
                    startContent={<Icon name={s.ic || "search"} />}
                    label={P.nameOf(s)}
                    description={[s.sched, plus(mine, "person", "people")].filter(Boolean).join(" · ")}
                    endContent={fresh ? <Badge variant="info" label={`${fresh} new`} /> : <Badge label={st.t} />}
                  />
                );
              })}
            </List>
            {searches.length ? null : <p className="z">No search yet</p>}
            {P.runs().length ? (
              <dl className="nd-runs">
                {P.runs().map(r => (
                  <div key={r.day}>
                    <dt>{r.day}</dt>
                    <dd className={`num ${r.n ? "" : "z"}`}>{r.n ? `+${r.n}` : 0}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** nobody is scored before a criterion is confirmed: it can be written here, in one sentence */
function FirstCriterion({ K, bump }: PartOf) {
  const S = P.writer(),
    X = P.data(K),
    share = Math.round(100 / (X.model.scored.length + 1)),
    propose = () => cwPropose("need", S.text, bump);
  return (
    <section className="nd-first" data-s-nocrit="">
      <TextInput
        label="No assessment criteria: people are listed, not scored"
        placeholder="Describe who fits this need, in one sentence"
        value={S.text}
        onChange={v => {
          S.text = v;
          bump();
        }}
        onEnter={propose}
        data-s-ncq=""
      />
      <Button variant="secondary" label="Add as a criterion" onClick={propose} data-s-ncgo="" />
      {S.st === "proposed" ? (
        <div className="nd-prop" data-s-ncpop="">
          <ul>
            {S.props.map(p => (
              <li key={p.name} title={p.source}>
                {p.name} <b className="num">{share}%</b>
              </li>
            ))}
          </ul>
          <Go label="Edit on the Criteria screen" to="o01-criteria" />
          <Button
            size="sm"
            variant="ghost"
            label="Discard"
            data-s-cwx="need"
            onClick={() => {
              Object.assign(S, { st: "edit", props: [] });
              bump();
            }}
          />
          <Button
            size="sm"
            variant="primary"
            label="Confirm the criterion"
            icon={<Icon name="check" />}
            data-s-cwok="need"
            onClick={() => {
              const k = cwConfirm(X, "need");
              if (k)
                K.toast(
                  `${k} assessment ${k === 1 ? "criterion is" : "criteria are"} confirmed. The AI now reads the people of this need.`
                );
              P.again(K);
            }}
          />
        </div>
      ) : null}
    </section>
  );
}

/** what can be done to the ticked people */
function Bulk({ K }: { K: App }) {
  const { T } = P,
    [ask, setAsk] = useState(false),
    n = T.state.tick.size,
    select = async () => {
      const said = await T.edit(P.tickedIds(), P.STEPS[1], true, true);
      if (said) K.toast(said);
    };
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        label="Mark as selected"
        icon={<Icon name="bookmark" />}
        onClick={select}
        data-t-bedit="status"
        data-v={P.STEPS[1]}
        data-s-keep=""
      />
      <Button
        size="sm"
        variant="secondary"
        label="Skip"
        icon={<Icon name="minus" />}
        onClick={P.skipTicked}
        data-s-bskip=""
      />
      <Button
        size="sm"
        variant="secondary"
        label="Add to a sequence"
        icon={<Icon name="workflow" />}
        onClick={() => P.addToSequence(P.tickedIds())}
        data-s-bseq=""
      />
      <Button
        size="sm"
        variant="secondary"
        label="Add to the CRM"
        icon={<Icon name="database" />}
        isDisabled={isReal()}
        data-tip={isReal() ? P.NOWRITE : undefined}
        onClick={() => P.addToCrm(P.tickedIds())}
        data-s-bbd=""
      />
      <StatusMenu K={K} ids={P.tickedIds} menu="edit" bulk label="Set status" />
      <Button
        size="sm"
        variant="secondary"
        label="Export CSV"
        icon={<Icon name="download" />}
        onClick={() => saveCsv(K, T, "ticked")}
      />
      <Button
        size="sm"
        variant="secondary"
        label="Remove"
        icon={<Icon name="trash-2" />}
        onClick={() => setAsk(true)}
        data-t-menu="remove"
      />
      <AlertDialog
        isOpen={ask}
        onOpenChange={setAsk}
        title={`Remove ${plus(n, "person", "people")} from this need?`}
        description="They stay in your people, with their messages. A search of this need does not bring them back."
        actionLabel="Remove"
        actionVariant="destructive"
        onAction={() => {
          setAsk(false);
          K.toast(`${plus(T.remove(), "person", "people")} removed from this need`);
        }}
      />
    </>
  );
}

/** what the table says after its count: how many are skipped, and the step that is picked */
function Aside({ K }: { K: App }) {
  const { Q } = P,
    skipped = P.skippedCount();
  return (
    <>
      {skipped && Q.step == null ? (
        <span className="nd-skh" data-s-skh="">
          <small>{skipped} skipped</small>
          <Button
            size="sm"
            variant="ghost"
            label={Q.hideSkipped ? "Show the skipped" : "Hide the skipped"}
            aria-pressed={Q.hideSkipped}
            data-s-hideskip=""
            onClick={() => {
              Q.hideSkipped = !Q.hideSkipped;
              P.again(K);
            }}
          >
            {Q.hideSkipped ? "Show them" : "Hide them"}
          </Button>
        </span>
      ) : null}
      {Q.step == null ? null : (
        <Token
          size="sm"
          icon={<Icon name={P.SIC[Q.step]} size={12} />}
          label={`${P.STEPS[Q.step]}${Q.step < P.STEPS.length - 1 ? " or further" : ""}`}
          onRemove={() => P.pickStep(null)}
          data-s-stepoff=""
        />
      )}
    </>
  );
}

/** the average of the people who have a score; nothing when none has */
function average(K: App, ps: Person[]) {
  const scores = ps.map(p => P.data(K).scoreOf(p)).filter(s => s != null);
  return scores.length ? Math.round(scores.reduce((a, s) => a + s, 0) / scores.length) : null;
}

export function People(part: PartOf) {
  const { K, n } = part,
    { saved, c, found, by, newest } = P.figures(n),
    anyone = P.ranked().length + P.skippedCount() > 0,
    searches = P.searchesOf(n).length,
    toSearches = (label: string) => (
      <Button label={label} icon={<Icon name="search" />} onClick={() => P.pickTab("searches")} />
    ),
    icon = <Icon name="users" size={22} />;
  return (
    <>
      <Setup K={K} n={n} />
      {P.critOk(n) || saved ? null : <FirstCriterion {...part} />}
      {saved ? (
        <EmptyState
          data-s-nopeople=""
          headingLevel={2}
          icon={icon}
          title={`${plus(c[0], "person", "people")} sourced for this need`}
          description="Their profiles are not part of the sample data."
          actions={<Button label="Run a search" icon={<Icon name="search" />} data-go="o01-search" />}
        />
      ) : !anyone && found && newest ? (
        <EmptyState
          data-s-foundline=""
          headingLevel={2}
          icon={icon}
          title={`${plus(found, "person", "people")} found by ${plus(by, "search", "searches")}`}
          description="Open a search to review them."
          actions={
            <Button
              label={`Open ${P.nameOf(newest)}`}
              icon={<Icon name="search" />}
              data-s-opensrch={P.data(K).searches.indexOf(newest)}
              onClick={() => K.go("o01-searches", `state=one&s=${P.data(K).searches.indexOf(newest)}`)}
            />
          }
        />
      ) : !anyone ? (
        <EmptyState
          headingLevel={2}
          icon={icon}
          title="No one yet"
          description={
            searches
              ? "People appear here when a search of this need finds them."
              : "People appear here after the first search of this need."
          }
          actions={toSearches(searches ? "See the searches" : "Set up a search")}
        />
      ) : (
        <>
          <SaidLine said={P.data(K).scoreLine(P.ranked())} />
          <BigTable
            K={K}
            T={P.T}
            draw={drawPeople(K)}
            open={P.Q.person}
            top={<Aside K={K} />}
            bulk={<Bulk K={K} />}
            roll={ps => {
              const score = average(K, ps);
              return score == null ? null : (
                <small>
                  average score <b className="num">{score}</b>
                </small>
              );
            }}
            card={(p, rank) => <PersonCard K={K} p={p} rank={rank} />}
            lineClass={p => (P.skipped(p) || P.failsGate(p) ? "nd-out" : "")}
          />
        </>
      )}
    </>
  );
}
