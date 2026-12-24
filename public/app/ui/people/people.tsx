/* The People page: everyone the CRM and the searches hold, in one table. The painting says how many and how fresh the copy of the CRM is; under
   it, how far the people in needs are, then the table. state.ts and the files beside it hold the state and the rules; this page draws them. */
import { useEffect, useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head, Title } from "../../_kit/react/page.tsx";
import { Beside } from "../../_kit/react/side.tsx";
import { O01PCOPY } from "../screen-person.ts";
import { saveCsv } from "../table/files.ts";
import { BigTable } from "../table/table.tsx";
import { APPBRAND, plural } from "../words.ts";
import { addToCrm, addToSequence, askRemove, openAdd, openNew, ticked } from "./actions.ts";
import { Average, PersonCard, drawPeople } from "./cells.tsx";
import { CP, all, failed, inNeed, only, paused, stopImport, sync } from "./copy.ts";
import { doublesSaid, pairCount } from "./doubles.ts";
import { Q, furthest, here, mode, ms, openNeeds, sourceOf, sources, steps, table } from "./members.ts";
import { PersonPanel, openRow } from "./panel.tsx";
import { ago, dayOf, many, when } from "./said.ts";
import { arrive, enter, openSheet, width } from "./state.ts";
import type { CopyRun } from "./types.ts";
import { Windows } from "./windows.tsx";
import "./people.css";

/** where the people come from, the empty sources left out */
function Sources({ K }: { K: App }) {
  const own = mode.copy ? only(K) : here(K),
    { candidate = 0, resource = 0 } = CP.st?.counts ?? {},
    of = (s: "search" | "CRM" | "cv") =>
      (mode.copy && s === "CRM" ? candidate + resource : 0) + own.filter(p => sourceOf(K, p) === s).length,
    said = (["CRM", "search", "cv"] as const).filter(of).map(s => `${sources()[s].label} ${many(of(s))}`);
  return <span data-pp-sources="">{said.length ? `Sources: ${said.join(" · ")}` : "No source yet"}</span>;
}

/** how old the copy of the CRM is, and "Sync now" */
function Copy() {
  const { st, sync: now } = CP;
  if (!mode.copy || st?.run || paused(st)) return null;
  const said = !st
    ? "Reading the CRM"
    : now === "busy"
      ? "Checking the CRM"
      : now === "done"
        ? "CRM up to date"
        : st.syncedAt
          ? `CRM copied ${when(st.syncedAt)}`
          : "No CRM import yet";
  return (
    <span className="pp-copy" data-pp-copy="">
      <small
        data-tip={
          st?.syncedAt ? `Copy made ${dayOf(st.syncedAt)} ${when(st.syncedAt)}, ${ago(st.syncedAt)}` : "No copy yet"
        }
      >
        {said}
      </small>
      <Button
        size="sm"
        variant="secondary"
        isIconOnly
        label="Sync now"
        icon={<Icon name="refresh-cw" />}
        isLoading={now === "busy"}
        data-tip="Sync now"
        data-pp-sync=""
        onClick={sync}
      />
    </span>
  );
}

const sum = (r: CopyRun | null | undefined, get: "read" | "total" | "written") => {
  const o = r?.progress?.objects;
  return (o?.candidate?.[get] ?? 0) + (o?.resource?.[get] ?? 0);
};
/** an import that runs, waits or failed */
function Notice() {
  const { st } = CP;
  if (!mode.copy || !st) return null;
  if (st.run) {
    const end = Date.parse(st.run.progress?.speed?.projectedEnd ?? ""),
      left = Number.isNaN(end) ? 0 : Math.max(1, Math.round((end - Date.now()) / 60_000)),
      total = sum(st.run, "total");
    return (
      <Banner
        status="info"
        title="Importing from the CRM"
        data-pp-banner=""
        description={
          <ProgressBar
            label={`${many(sum(st.run, "read"))} of ${many(total)} people read, ${many(sum(st.run, "written"))} full records${left ? `, about ${left} min left` : ""}`}
            value={sum(st.run, "read")}
            max={total || 1}
          />
        }
        endContent={<Button size="sm" variant="secondary" label="Stop" data-pp-stop="" onClick={stopImport} />}
      />
    );
  }
  if (paused(st)) {
    const { candidate = 0, resource = 0, fullPeople } = st.counts ?? {},
      total = sum(st.staleRun, "total") || candidate + resource,
      full = sum(st.staleRun, "total") ? sum(st.staleRun, "written") : fullPeople;
    return (
      <Banner
        status="warning"
        title="The import from the CRM is paused"
        data-pp-paused=""
        description={
          full != null && total ? (
            <span data-pp-fulln="">
              {many(Math.min(full, total))} of {many(total)} people have their full record here
            </span>
          ) : undefined
        }
        endContent={<Button size="sm" variant="secondary" label="Resume import" data-pp-resume="" onClick={sync} />}
      />
    );
  }
  if (!failed(st)) return null;
  return (
    <Banner
      status="warning"
      title={`The CRM did not answer at ${when(st.lastFailed?.endedAt)}`}
      data-pp-banner=""
      description={`You see the copy of ${st.syncedAt ? when(st.syncedAt) : "the last import"}. ${APPBRAND.name} tries again every hour.`}
      endContent={<Button size="sm" variant="secondary" label="Retry now" data-pp-retry="" onClick={sync} />}
    />
  );
}

/** how many people of the open needs came to each step or further */
function Steps({ K }: { K: App }) {
  const people = mode.copy ? inNeed(K) : here(K).filter(p => ms(K, p).length),
    needs = openNeeds(K).filter(n => people.some(p => ms(K, p).some(m => m.n === n.i))).length;
  if (!people.length) return null;
  return (
    <section>
      <Title said={`${plural(people.length, "person", "people")} in ${plural(needs, "open need")}`}>
        Furthest step
      </Title>
      <ol className="pp-steps">
        {steps().map((name, i) => {
          const n = people.filter(p => furthest(K, p) >= i).length;
          return (
            <li key={name} data-tip={`${name} or further: ${n}`} style={{ "--v": n / people.length }}>
              <span>{name}</span>
              <b className={`num ${n ? "" : "z"}`}>{n}</b>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Bulk({ K }: { K: App }) {
  const does: [id: string, label: string, icon: string, on: () => void][] = [
    ["need", "Add to a need", "briefcase", () => openAdd(K, ticked(K))],
    ["seq", "Add to a sequence", "workflow", () => addToSequence(K, ticked(K))],
    ["crm", "Add to the CRM", "database", () => addToCrm(K, ticked(K))],
    ["csv", "Export CSV", "download", () => saveCsv(K, table(), "ticked")],
    ["rm", "Remove", "trash-2", () => askRemove(K, ticked(K))]
  ];
  return does.map(([id, label, icon, on]) => (
    <Button
      key={id}
      size="sm"
      variant="secondary"
      label={label}
      icon={<Icon name={icon} />}
      data-pp-bulk={id}
      onClick={on}
    />
  ));
}

/** nobody to list for a reason that is no filter: the copy does not answer, or nobody is here yet */
function noneFor(K: App) {
  if (mode.copy && CP.fail)
    return (
      <EmptyState
        data-pp-noanswer=""
        icon={<Icon name="cloud-off" size={22} />}
        title="The copy of the CRM did not answer"
        description="Try again, or open the view In a need: those people are kept here."
        actions={<Button label="Try again" onClick={() => table().ask(true)} />}
      />
    );
  if (mode.copy ? all(K) : here(K).length) return undefined;
  return (
    <EmptyState
      data-pp-nobody=""
      icon={<Icon name="users" size={22} />}
      title="No one here yet"
      description="People come from the CRM, from a search, or by hand."
      actions={
        <>
          <Button variant="secondary" label="Add a person" onClick={() => openNew("hand")} />
          <Button variant="secondary" label="New search" data-go="o01-search" />
        </>
      }
    />
  );
}

const PeoplePage: ScreenView = ({ K, state }) => {
  const page = useRef<HTMLDivElement>(null);
  enter(K, state);
  useState(() => arrive(K));
  /* a photo is asked once its line is in view */
  useEffect(() => O01PCOPY.photo?.scan(page.current));
  const beside = openRow(K),
    { removedPeople = 0 } = CP.st?.counts ?? {},
    gone = Q.removed.size + (mode.copy ? removedPeople : 0),
    total = mode.copy ? all(K) : here(K).length,
    doubles = pairCount(K);
  return (
    <Beside
      className="pp"
      width={width()}
      side={beside ? <PersonPanel key={String(beside.id)} K={K} r={beside} /> : null}
    >
      <div ref={page}>
        <Head
          title={
            <>
              <span data-pp-total="">{many(total)}</span> {total === 1 ? "person" : "people"}
            </>
          }
          said={<Sources K={K} />}
        >
          <Copy />
          <span className="ms-end pp-two">
            <Button
              size="sm"
              variant="secondary"
              label={doublesSaid(K)}
              icon={<Icon name="copy" />}
              className={doubles ? "w" : ""}
              data-pp-open="dup"
              onClick={() => openSheet("dup")}
            />
            <Button
              size="sm"
              variant="secondary"
              label={gone ? `${many(gone)} removed` : "Removed: none yet"}
              icon={<Icon name="trash-2" />}
              data-pp-open="removed"
              onClick={() => openSheet("removed")}
            />
          </span>
        </Head>
        <div className="ms-page">
          <Notice />
          <Steps K={K} />
          <BigTable
            K={K}
            T={table()}
            draw={drawPeople(K)}
            open={Q.open}
            bulk={<Bulk K={K} />}
            roll={rows => <Average K={K} rows={rows} />}
            card={r => <PersonCard K={K} r={r} />}
            none={noneFor(K)}
          />
        </div>
      </div>
      <Windows K={K} />
    </Beside>
  );
};

export default PeoplePage;
