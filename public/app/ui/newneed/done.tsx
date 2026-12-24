/* The last step of a new need: it is made and its first search runs (run.ts), with the first people it found and what was set. */
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import type { App, Needs, Person } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { SaidLine } from "../missing.tsx";
import { many } from "../need/parts.tsx";
import { O01NEEDPPL } from "../screen-need.ts";
import { O01SRGO } from "../screen-searches.ts";
import { shared } from "../shared.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { SAMPLE, N, noSource } from "./counts.ts";
import type { StepOf } from "./newneed.tsx";
import { Line } from "./parts.tsx";
import { made, ranOn } from "./run.ts";
import { scheduleSaid } from "./schedule.ts";
import { valuesSaid } from "./search.ts";
import { S, clearDraft, request, restart } from "./state.ts";
import { wordsIn } from "./text.ts";
import { source } from "./weights.ts";

/** the first five of the need, in the order of its page */
function first(K: App, X: Needs): Person[] {
  const n = X.open;
  if (!n) return [];
  if (X.real) return O01NEEDPPL.of(n).people.slice(0, 5);
  return K.P.filter(p => n.people?.includes(K.idx(p)))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 5);
}
function runNow(K: App, X: Needs) {
  const s = made(X),
    at = S.madeAt;
  if (!s || at == null) return K.toast("The first search was not found");
  if (!X.searchOK(s)) X.confirmSearch(s, X.needs[s.need ?? -1]);
  O01SRGO(at);
  K.go("o01-searches", `s=${at}`);
  K.setState("one");
}

function Found({ K, X, people }: StepOf & { people: Person[] }) {
  if (!people.length) return null;
  return (
    <>
      <small>Found so far, best score first</small>
      <SaidLine said={X.scoreLine(people)} />
      <List>
        {people.map(p => (
          <ListItem
            key={String(p.id)}
            data-s-top={K.idx(p)}
            startContent={<Html html={K.av(p, 32)} />}
            label={<span data-s-name="">{p.short || p.name}</span>}
            description={p.current || p.headline || ""}
            endContent={<Html html={X.real ? X.ringOf(p, 30, X.open) : K.ring(p, 30)} />}
          />
        ))}
      </List>
    </>
  );
}
/** SAMPLE: how far an invented run got */
const Progress = ({ found }: { found: number }) => (
  <>
    {S.src.has("LinkedIn") ? (
      <ProgressBar
        label={`${APPSERVICE.searchHead}: 312 of ${many(SAMPLE.people)} profiles read, ${found - 1} found`}
        value={312}
        max={SAMPLE.people}
      />
    ) : null}
    {S.src.has("CRM") ? (
      <ProgressBar label={`CRM: ${many(SAMPLE.crm)} of ${many(SAMPLE.crm)} read, 1 found`} value={1} max={1} />
    ) : null}
  </>
);

function FirstSearch({ K, X, people }: StepOf & { people: Person[] }) {
  const { frun: run } = S,
    failed = !!run && !run.busy && !!run.err && !run.source,
    running = run ? !failed : people.length > 0,
    sources = [...S.src].map(s => (s === "CRM" ? "the CRM" : APPSERVICE.search)).join(" and "),
    waits = !run && !people.length,
    none = noSource();
  return (
    <section {...(run ? { "data-s-frun": "" } : {})}>
      <Title
        said={
          running ? (
            <Badge variant="success" label={run?.busy ? "Starting" : "Running"} data-s-fsrun="" />
          ) : failed ? (
            <Badge label="Not run" icon={<Icon name="cloud-off" size={12} />} />
          ) : (
            <Badge label="Not run yet" icon={<Icon name="clock" size={12} />} data-s-notrun="" />
          )
        }
        end={
          (waits || failed) && !none && S.first === "now" && S.madeAt != null ? (
            <Button
              size="sm"
              variant="secondary"
              label="Run the search now"
              icon={<Icon name="play" />}
              data-s-runnow=""
              onClick={() => runNow(K, X)}
            />
          ) : null
        }
      >
        First search
      </Title>
      {run ? (
        <Line icon={run.busy ? "loader" : failed ? "cloud-off" : "search"}>
          {run.busy ? (
            `The first search starts on ${ranOn("")}.`
          ) : failed ? (
            `${run.err}. Open the search and run it again: nothing was lost.`
          ) : (
            <>
              The first search runs on {ranOn(run.source)}: <b className="num">{run.found}</b> found so far. They show
              under People on the need.
            </>
          )}
        </Line>
      ) : waits ? (
        <Line icon="search">
          The search has not run on this need yet. Its people show here, and under People on the need, once it runs
          {S.first === "now" || none ? "" : " tomorrow at 07:00"}.{none ? "" : ` It looks in ${sources}.`}
        </Line>
      ) : null}
      {waits ? <SaidLine said={none} /> : null}
      {run && S.src.has("CRM") ? (
        <Line icon="database">
          The CRM is read from its copy in {APPBRAND.name}:{" "}
          {N.crm == null ? "it gave no count for this search." : `${many(N.crm)} found in the CRM.`}
        </Line>
      ) : null}
      {!X.real && people.length ? <Progress found={people.length} /> : null}
      <Found K={K} X={X} people={people} />
    </section>
  );
}

function WhatYouSet({ X }: { X: Needs }) {
  const scored = S.ac.filter(c => !c.must),
    musts = S.ac.length - scored.length,
    values = S.srch ? valuesSaid(S.srch) : [],
    text = wordsIn(S.jd),
    facts = [
      ["Client", S.pool ? "No client, for the pool" : [S.client, S.team].filter(Boolean).join(" · ")],
      [
        "Job description",
        text ? `${request(X) && S.tab === "crm" ? "From the CRM, " : ""}${plus(text, "word")}` : "None"
      ],
      ["Search", values.join(", ") || "No search value"],
      ["Must-haves", musts || "None"],
      ["Scored", scored.map(c => `${c.name} ${S.w[c.id] || 0}%`).join(", ") || "None"],
      ["Weights", source().title],
      ["Schedule", scheduleSaid()]
    ];
  return (
    <section>
      <Title>What you set</Title>
      <MetadataList columns="single" label={{ position: "start", width: 104 }}>
        {facts.map(([label, value]) => (
          <MetadataListItem key={label} label={String(label)}>
            {value}
          </MetadataListItem>
        ))}
      </MetadataList>
    </section>
  );
}

export function Done({ K, X }: StepOf) {
  const people = first(K, X),
    asks = S.cal === "now" && S.ac.some(c => !c.must);
  return (
    <>
      <section className="nn-made">
        <Icon name={S.saving ? "loader" : "circle-check"} size={22} />
        <div role="status">
          <h2>{S.saving ? "Saving the need" : "The need is created"}</h2>
          <small>{S.saving ? `Being saved in ${APPBRAND.name}` : `Saved in ${APPBRAND.name}`}</small>
        </div>
        <span className="ms-end">
          <Button
            variant="secondary"
            label="Another need"
            icon={<Icon name="plus" />}
            data-s-again=""
            onClick={() => {
              restart();
              clearDraft();
              K.setState("start");
            }}
          />
          <Button
            variant="primary"
            label="Open the need"
            endContent={<Icon name="arrow-right" />}
            isDisabled={S.saving}
            data-s-open=""
            onClick={() => K.go("o01-need")}
          />
        </span>
      </section>
      <div className="nn-two">
        <div className="nn-col">
          <FirstSearch K={K} X={X} people={people} />
        </div>
        <aside className="nn-col">
          {asks ? (
            <section>
              <Title
                end={
                  <Button
                    size="sm"
                    variant="secondary"
                    label="Review people"
                    icon={<Icon name="scale" />}
                    isDisabled={!people.length}
                    data-s-calgo=""
                    onClick={() => {
                      /* the Criteria page opens on the first person */
                      shared.O01CRGO = Date.now();
                      K.go("o01-criteria");
                    }}
                  />
                }
              >
                Next: calibrate the weights
              </Title>
              <small>
                {people.length
                  ? "Review people from the first search one at a time"
                  : "Calibration opens when the first search has found people"}
              </small>
            </section>
          ) : null}
          <WhatYouSet X={X} />
        </aside>
      </div>
    </>
  );
}
