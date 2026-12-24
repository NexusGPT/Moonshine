/* The Clients page: how many, how the work with them stands, and the table of all of them. list.ts holds the lines and the rules. */
import { useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import type { ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Figure, Figures, Head } from "../../_kit/react/page.tsx";
import { Beside } from "../../_kit/react/side.tsx";
import { Importing } from "../client/copy-age.tsx";
import { copy } from "../client/sync.ts";
import { SaidBlock, SaidLine } from "../missing.tsx";
import { many, when } from "../people/said.ts";
import { saveCsv } from "../table/files.ts";
import { BigTable } from "../table/table.tsx";
import { APPBRAND, plural } from "../words.ts";
import { ClientCard, drawClients } from "./cells.tsx";
import { LIST, S, arrive, enter, figures, noneMine, on, reload, said, table } from "./list.ts";
import { ClientPanel } from "./panel.tsx";
import "./clients.css";

/** the clients by how strong the relationship is, on one bar */
function Relationship({ levels }: { levels: ReturnType<typeof figures>["levels"] }) {
  const some = levels.filter(l => l.n && l.id !== "none"),
    none = levels.find(l => l.id === "none")?.n ?? 0;
  return (
    <div className="ms-fig cls-rel">
      <span>Relationship</span>
      <div aria-hidden="true">
        {levels.map(l => (l.n ? <i key={l.id} data-l={l.id} style={{ flex: l.n }} /> : null))}
      </div>
      <p>
        {some.map(l => (
          <small key={l.id}>
            <i data-l={l.id} />
            {l.word} <b className="num">{many(l.n)}</b>
          </small>
        ))}
        <small>
          <i data-l="none" />
          No request in 12 months <b className="num">{many(none)}</b>
        </small>
      </p>
    </div>
  );
}

function Numbers() {
  const f = figures();
  return (
    <div className="cls-figs">
      <Figures>
        <Relationship levels={f.levels} />
        <Figure name="Open needs" value={many(f.open)} quiet={!f.open}>
          <small>
            {f.open
              ? `at ${plural(f.openIn, "client")}${f.only ? `, ${many(f.only)} in the CRM only` : ""}`
              : "None now"}
          </small>
        </Figure>
        <Figure name="Placed now" value={many(f.placed)} quiet={!f.placed}>
          <small>{f.placed ? `at ${plural(f.placedAt, "client")}` : "Nobody now"}</small>
        </Figure>
        <Figure name="Answers due" value={f.due} quiet={!f.due}>
          <small data-tip={`Needs of ${APPBRAND.name} that close in the next 7 days`}>in the next 7 days</small>
        </Figure>
      </Figures>
    </div>
  );
}

/** how the CRM stands, and "Copy now" */
function Copy({ tip }: { tip?: string }) {
  const { words, copy: again } = LIST.head(when);
  return words ? (
    <span className="cl-sync" data-cl-sync="">
      <small data-tip={tip}>{words}</small>
      {again ? (
        <Button
          size="sm"
          variant="secondary"
          isIconOnly
          label="Copy now"
          icon={<Icon name="refresh-cw" />}
          data-tip="Copy now"
          data-cl-syncnow=""
          onClick={again}
        />
      ) : null}
    </span>
  ) : null;
}

/** what stands in place of the whole list: the copy did not answer, or holds no client and why */
function blank() {
  if (S.phase === "off")
    return (
      <EmptyState
        data-cls-off=""
        icon={<Icon name="cloud-off" size={22} />}
        title="The copy of the CRM did not answer"
        description={said()}
        actions={<Button label="Try again" data-cls-retry="" onClick={reload} />}
      />
    );
  if (S.phase !== "empty") return null;
  const why = LIST.body(false);
  return <SaidBlock said={why === "reading" || !why ? { icon: "loader", words: "Reading the CRM" } : why} />;
}
const NoneMine = () => (
  <EmptyState
    data-cls-mine=""
    icon={<Icon name="user-round" size={22} />}
    title="No client is yours yet"
    description="A client shows here when you are its manager in the CRM."
  />
);

const ClientsPage: ScreenView = ({ K, state }) => {
  enter(K, state);
  useState(() => arrive());
  useEffect(() => LIST.follow());
  const T = table(),
    beside = S.open == null ? undefined : S.rows.find(r => r.id === S.open),
    logos = copy.st?.logos,
    reading = S.phase === "reading" || S.phase === "",
    gone = blank();
  return (
    <Beside className="cls" side={beside ? <ClientPanel key={beside.id} K={K} r={beside} /> : null}>
      <Head
        title={
          reading || gone ? (
            "Clients"
          ) : (
            <>
              <span data-cls-total="">{many(S.total)}</span> {S.total === 1 ? "client" : "clients"}
            </>
          )
        }
        said={
          S.phase === "part"
            ? "Reading the other clients"
            : S.short
              ? "Some clients could not be read; reload to try again"
              : null
        }
      >
        <Copy
          tip={
            logos
              ? `Logos from the clients' web addresses: ${many(logos.found)} found, ${many(logos.none)} without one, ${many(logos.unknown)} to read`
              : undefined
          }
        />
      </Head>
      <div className="ms-page">
        {S.rows.length && copy.st?.run ? <Importing on={on} /> : null}
        {S.rows.length && !copy.st?.run ? <SaidLine said={LIST.above()} /> : null}
        {S.rows.length ? <Numbers /> : null}
        {gone ?? (
          <BigTable
            K={K}
            T={T}
            draw={drawClients(K)}
            open={S.open}
            wait={reading}
            bulk={
              <Button
                size="sm"
                variant="secondary"
                label="Export CSV"
                icon={<Icon name="download" />}
                onClick={() => saveCsv(K, T, "ticked")}
              />
            }
            card={r => <ClientCard K={K} r={r} />}
            none={noneMine() ? <NoneMine /> : undefined}
          />
        )}
      </div>
    </Beside>
  );
};

export default ClientsPage;
