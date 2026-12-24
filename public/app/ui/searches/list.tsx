/* The searches of the need: what they found together, then a line for each with its plan and its last run. */
import type { ReactNode } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { List as Lines, ListItem } from "@astryxdesign/core/List";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Figure, Figures, Head, Title, plus } from "../../_kit/react/page.tsx";
import { timeWords } from "../need-dates.ts";
import { Pill } from "../table/cells.tsx";
import { APPSERVICE } from "../words.ts";
import { R, RUNS, data, nameOf, pid } from "./base.ts";
import { model } from "./model.ts";
import { openSchedule, openSearch, pause, restoreAll, runNow } from "./moves.ts";
import { Ring } from "./marks.tsx";
import { type Row, figures, isLatest, lastRuns, looksFor, newPeople, ofOthers, rows, stateOf } from "./overview.ts";
import { DAY, UNIT, nextOf } from "./schedule.ts";

export const State = ({ S, i }: { S: SearchRec; i: number }) => {
  const { label, tone, icon } = stateOf(S, i);
  return (
    <span data-sr-state="">
      <Pill tone={tone} icon={icon} label={label} />
    </span>
  );
};
const Act = (p: { label: string; icon: string; tip?: string; off?: boolean; hook: object; run: () => void }) => (
  <Button
    size="sm"
    variant="ghost"
    isIconOnly
    label={p.label}
    icon={<Icon name={p.icon} />}
    data-tip={p.tip ?? p.label}
    isDisabled={p.off}
    onClick={p.run}
    {...p.hook}
  />
);

/** the days of the week it runs on, as seven letters */
function Days({ f }: Pick<SearchRec, "f">) {
  const on = (i: number) => (f.rep === "week" ? !!f.days?.includes(i) : f.rep === "day" || f.rep === "hour");
  return (
    <span
      className="srs-days"
      data-tip={
        f.rep === "week"
          ? "Days of the week it runs"
          : `It runs ${f.rep === "once" ? "once" : `every ${UNIT[f.rep][0]}`}`
      }
    >
      {DAY.map((d, i) => (
        <i key={d} className={on(i) ? "on" : ""}>
          {d[0]}
        </i>
      ))}
    </span>
  );
}
/** a bar for each run: how many new people it brought */
function Runs({ S }: { S: SearchRec }) {
  const runs = RUNS(S.runs),
    most = Math.max(1, ...runs.map(r => Number(r[1])));
  return runs.length ? (
    <span className="srs-runs">
      {runs.map((r, i) => (
        <i
          // biome-ignore lint/suspicious/noArrayIndexKey: a run is known by its place among the runs
          key={i}
          className={r[1] ? "" : "z"}
          style={{ "--v": Math.max(0.08, Number(r[1]) / most) }}
          data-tip={`${timeWords(String(r[0]))}: ${r[1]} new`}
        />
      ))}
    </span>
  ) : null;
}

function Line({ K, all, S, i }: { K: App; all: Row[] } & Row) {
  const once = S.f.rep === "once",
    name = nameOf(S);
  return (
    <tr
      data-open=""
      data-sr-open={i}
      className={S.paused ? "srs-off" : ""}
      onClick={e => {
        if (e.target instanceof Element && !e.target.closest("button,a")) openSearch(K, i);
      }}
    >
      <td className="srs-n">
        <span className="ms-who">
          <Icon name={S.ic} size={16} />
          <span>
            <span className="srs-name">
              <Press label={name} className="ms-open" data-tip={name} onClick={() => openSearch(K, i)}>
                {name}
              </Press>
              {isLatest(all, S) ? <Badge label="latest" data-sr-latest="" /> : null}
            </span>
            <small title={looksFor(S)}>
              {[S.sentence && !S.named ? "From a sentence" : "", looksFor(S)].filter(Boolean).join(" · ")}
            </small>
          </span>
        </span>
      </td>
      <td className="srs-s">
        <span className="srs-two">
          <span title={S.sched}>{S.sched}</span>
          <Days f={S.f} />
        </span>
      </td>
      <td className="srs-l">
        <span className="srs-two">
          <span>{timeWords(S.last)}</span>
          <small>{S.paused ? "Paused by you" : once ? "No next run" : `Next ${nextOf(S.f, S.created || 0)}`}</small>
        </span>
      </td>
      <td className="srs-p">
        <b className="num" data-sr-found="">
          {S.found}
        </b>
        <small className="srs-phone"> found</small>
        <Runs S={S} />
      </td>
      <td className="srs-w">
        {S.fresh ? <Badge variant="info" label={`${S.fresh} new`} /> : <span className="z">None new</span>}
      </td>
      <td className="srs-t">
        <State S={S} i={i} />
      </td>
      <td className="r srs-a">
        <Act label="Run now" icon="play" off={R.busy.has(i)} hook={{ "data-sr-runnow": i }} run={() => runNow(K, i)} />
        <Act
          label={S.paused ? "Resume" : "Pause"}
          icon={S.paused ? "rotate-cw" : "pause"}
          tip={once ? "A search run once has nothing to pause" : undefined}
          off={once}
          hook={{ "data-sr-pause": i }}
          run={() => pause(K, S)}
        />
        <Act
          label="Edit the schedule"
          icon="calendar-clock"
          hook={{ "data-sr-sched": i }}
          run={() => openSchedule(K, i)}
        />
      </td>
    </tr>
  );
}

function Table({ K }: { K: App }) {
  const all = rows(K);
  return (
    <table className="ms-table srs-list">
      <thead>
        <tr>
          <th>Search</th>
          <th>Schedule</th>
          <th>Last run</th>
          <th>People</th>
          <th>New</th>
          <th>State</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {all.map(r => (
          <Line key={r.i} K={K} all={all} {...r} />
        ))}
      </tbody>
    </table>
  );
}

/** the sample shows what its searches did lately */
function Lately({ K }: { K: App }) {
  const fresh = newPeople(K);
  return (
    <div className="srs-pair">
      <section>
        <Title>Last runs</Title>
        <Lines hasDividers density="compact">
          {lastRuns(K).map(r => (
            <ListItem
              key={r.when}
              startContent={<Icon name={r.n ? "circle-check" : "circle-minus"} size={16} />}
              label={timeWords(r.when)}
              description={nameOf(r.S)}
              endContent={<b className={`num ${r.n ? "" : "z"}`}>{r.n ? `+${r.n}` : 0}</b>}
              onClick={() => openSearch(K, r.i)}
            />
          ))}
        </Lines>
      </section>
      <section>
        <Title
          end={
            <Button
              size="sm"
              variant="ghost"
              label="Open the search"
              data-sr-open="0"
              onClick={() => openSearch(K, 0)}
            />
          }
        >
          New today
        </Title>
        <Html html={data(K).critLine()} />
        <Lines hasDividers density="compact">
          {fresh.map(p => (
            <ListItem
              key={p.id}
              data-sr-pick={pid(K, p)}
              startContent={<Html html={K.av(p, 30)} />}
              label={p.short}
              description={`${p.current} · ${K.city(p)}`}
              endContent={<Ring K={K} p={p} size={30} />}
              onClick={() => openSearch(K, 0, pid(K, p))}
            />
          ))}
        </Lines>
      </section>
    </div>
  );
}

export function SearchList({ K }: { K: App }) {
  const X = data(K),
    M = model(K),
    n = rows(K).length,
    f = figures(K),
    others = ofOthers(K),
    gone = M.L.filter(S => S.archived).length;
  let note: ReactNode = null;
  if (others)
    note = `${others} ${others === 1 ? "search belongs" : "searches belong"} to other needs: each is named in this list.`;
  else if (n) note = "A search with a schedule runs by itself and marks the new people.";
  return (
    <>
      <Head
        title={<span data-sr-lsttitle="">{others ? "Searches of every need" : "Searches of this need"}</span>}
        said={X.open ? [X.open.need, X.open.client].filter(Boolean).join(", ") : null}
      />
      <div className="ms-page" data-real={M.real ? "" : undefined}>
        {n ? (
          <>
            <Figures>
              <Figure name="People found" value={f.people} quiet={!f.people}>
                <small>{f.crm} also in the CRM</small>
              </Figure>
              <Figure name="New today" value={f.fresh} quiet={!f.fresh}>
                <small>Marked with a blue dot</small>
              </Figure>
              <Figure name="Put in the need" value={f.put} quiet={!f.put} />
              <Figure name="Next run" value={f.next} quiet={f.next === "None"}>
                <small className="srs-cut" title={f.of}>
                  {f.of}
                </small>
              </Figure>
            </Figures>
            <section>
              <Title
                said={<span data-sr-others={others ? "" : undefined}>{note}</span>}
                end={
                  gone ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      label={`Restore ${gone} archived`}
                      icon={<Icon name="archive-restore" />}
                      data-sr-unarch=""
                      onClick={() => restoreAll(K)}
                    />
                  ) : null
                }
              >
                {plus(n, "search", "searches")}
              </Title>
              <Table K={K} />
            </section>
            {M.real ? null : <Lately K={K} />}
          </>
        ) : (
          <EmptyState
            data-empty=""
            headingLevel={2}
            icon={<Icon name="search" size={22} />}
            title={X.open ? "No search yet." : "No need yet."}
            description={
              X.open
                ? `Start one from New search: a sentence, a job description, Boolean, the ${APPSERVICE.searchName} fields or the CRM.`
                : "Create a need from a CRM request, then start a search."
            }
            actions={
              <>
                {X.open ? null : <Button label="New need" icon={<Icon name="plus" />} data-go="o01-newneed" />}
                {gone ? (
                  <Button
                    label={`Restore ${gone} archived`}
                    icon={<Icon name="archive-restore" />}
                    data-sr-unarch=""
                    onClick={() => restoreAll(K)}
                  />
                ) : null}
              </>
            }
          />
        )}
      </div>
    </>
  );
}
