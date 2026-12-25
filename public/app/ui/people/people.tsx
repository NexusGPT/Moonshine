/* The People page: everyone the CRM and the searches hold, in one table. The painting says how many and how fresh the copy of the CRM is; under
   it, how far the people in needs are, then the table. state.ts and the files beside it hold the state and the rules; this page draws them. */
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head, Title } from "../../_kit/react/page.tsx";
import { Beside } from "../../_kit/react/side.tsx";
import { CopyAge, CopyNotice } from "../copying.tsx";
import { saveCsv } from "../table/files.ts";
import { LastImportLine } from "../import/last.tsx";
import { BigTable } from "../table/table.tsx";
import { SaidBlock } from "../missing.tsx";
import { plural } from "../words.ts";
import { addToCrm, addToSequence, askRemove, openAdd, ticked } from "./actions.ts";
import { Average, PersonCard, drawPeople } from "./cells.tsx";
import { CP, LIST, all, inNeed, only } from "./copy.ts";
import { doublesSaid, pairCount } from "./doubles.ts";
import { type Source, Q, furthest, here, mode, ms, openNeeds, sourceOf, sources, steps, table } from "./members.ts";
import { PersonPanel, openRow } from "./panel.tsx";
import { many } from "./said.ts";
import { arrive, enter, openSheet, width } from "./state.ts";
import { Windows } from "./windows.tsx";
import "./people.css";

/** where the people come from, the empty sources left out */
function Sources({ K }: { K: App }) {
  const own = mode.copy ? only(K) : here(K),
    { candidate = 0, resource = 0, file = 0 } = CP.st?.counts ?? {},
    copied: { [source in Source]?: number } = mode.copy ? { CRM: candidate + resource - file, file } : {},
    of = (s: Source) => (copied[s] ?? 0) + own.filter(p => sourceOf(K, p) === s).length,
    said = (["CRM", "file", "search", "cv"] as const).filter(of).map(s => `${sources()[s].label} ${many(of(s))}`);
  return <span data-pp-sources="">{said.length ? `Sources: ${said.join(" · ")}` : "No source yet"}</span>;
}

/** the copy of the CRM has not said yet what it holds: there is no figure to show, not even 0 */
const unread = () => mode.copy && !CP.st;

/** the head of the page: how many people, then where they come from */
export function Totals({ K, children }: { K: App; children?: ReactNode }) {
  if (unread()) return <Head title="People">{children}</Head>;
  const total = mode.copy ? all(K) : here(K).length;
  return (
    <Head
      title={
        <>
          <span data-pp-total="">{many(total)}</span> {total === 1 ? "person" : "people"}
        </>
      }
      said={<Sources K={K} />}
    >
      {children}
    </Head>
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
  const said = LIST.body(false);
  return <SaidBlock said={said === "reading" || !said ? { icon: "loader", words: "Reading the CRM" } : said} />;
}

const PeoplePage: ScreenView = ({ K, state }) => {
  enter(K, state);
  useState(() => arrive(K));
  useEffect(() => LIST.follow());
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
      <div>
        <Totals K={K}>
          <CopyAge list={LIST} rows={total} />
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
              label={gone ? `${many(gone)} removed` : unread() ? "Removed" : "Removed: none yet"}
              icon={<Icon name="trash-2" />}
              data-pp-open="removed"
              onClick={() => openSheet("removed")}
            />
          </span>
        </Totals>
        <div className="ms-page">
          {total && (LIST.running() || LIST.above()) ? <CopyNotice list={LIST} /> : <LastImportLine />}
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
