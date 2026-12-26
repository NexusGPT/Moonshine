/* A search before its first run: its criteria to check, the ones of the need beside them, and what the run costs beside the button. */
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { SaidLine } from "../missing.tsx";
import { blocked, closed, missing } from "../search-asked.ts";
import { CritRows } from "../search/rows.tsx";
import { R, again, data } from "./base.ts";
import { costOf } from "./cost.ts";
import { Aside, Extra, Unsure, added } from "./criteria.tsx";
import { wordsOf } from "./crm.ts";
import { editCrit } from "./edit.ts";
import { labOf } from "./keywords.ts";
import { put } from "./keep.ts";
import { model } from "./model.ts";
import { confirmRun } from "./moves.ts";
import { notUsed } from "./notes.ts";
import { best } from "./own.ts";
import { backTo } from "./score.tsx";
import { Mode } from "./strip.tsx";
import { Top } from "./top.tsx";

const HOOK = { wait: "data-c-wait", read: "data-c-rn", count: "data-c-found", sample: "data-c-count" };
function Price({ K, S }: { K: App; S: SearchRec }) {
  const c = costOf(K, S);
  if (!c) return null;
  return (
    <p className="srs-price" data-c-count2="" {...{ [HOOK[c.kind]]: "" }}>
      {c.kind === "sample" && S.src !== "Moonshine" && !model(K).real ? <Badge label="Sample" /> : null}
      <span>{c.text}</span>
      {c.note ? <small data-run-place="">{c.note}</small> : null}
    </p>
  );
}

/** a search of the CRM: which people, and the words that are sent */
function Crm({ K, S }: { K: App; S: SearchRec }) {
  return (
    <div className="srs-form" data-c-crm="">
      <Mode K={K} S={S} />
      <SegmentedControl
        size="sm"
        label="Which people of the CRM"
        value={S.bkind || "candidates"}
        onChange={v => {
          S.bkind = v;
          put(K, S, ["bkind", "bq"]);
          again(K);
        }}
      >
        <SegmentedControlItem value="candidates" label="Candidates" data-c-kind="candidates" />
        <SegmentedControlItem value="bench" label="On the bench" data-c-kind="bench" />
      </SegmentedControl>
      {best(K, S) ? null : (
        <TextInput
          label="Words sent to the CRM"
          size="sm"
          startIcon={<Icon name="search" />}
          value={wordsOf(S)}
          onChange={v => {
            S.bq = v.slice(0, 200);
            again(K);
          }}
          data-c-q=""
        />
      )}
    </div>
  );
}

function Assess({ K, S }: { K: App; S: SearchRec }) {
  const X = data(K),
    { model: M } = X,
    ok = X.critOK(),
    go = { "data-go": "o01-criteria", "data-arg": backTo(S, "confirm") };
  return (
    <aside data-c-assess="">
      <Title
        end={
          <Button
            size="sm"
            variant="secondary"
            label="Edit criteria"
            icon={<Icon name="pencil" />}
            data-c-editcrit=""
            {...go}
          />
        }
      >
        Assessment criteria of the need <span className="num">{M.crit.length}</span>
      </Title>
      <ul className="srs-weights">
        {[...M.musts, ...M.scored].map(c => {
          const w = Math.round(M.S.w[c.id] || 0);
          return (
            <li key={c.id}>
              <span>{c.name}</span>
              {c.must ? (
                <Badge className="ms-ink" label="Must-have" />
              ) : (
                <>
                  <ProgressBar label={`Weight of ${c.name}`} isLabelHidden value={w} />
                  <b className="num">{w}%</b>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <small>
        {ok
          ? `Confirmed on ${X.okDate(ok)}`
          : "Not confirmed yet: scores appear when the assessment criteria of this need are confirmed."}
      </small>
    </aside>
  );
}

export function Confirm({ K, S, i, hosted }: { K: App; S: SearchRec; i: number; hosted: boolean }) {
  const X = data(K),
    crm = model(K).real && S.src === "CRM",
    unsaid = S.said
      ? ["titles", "loc", "years", "ind", "lang", "skills", "key"].filter(id => !S.crit.some(c => c.id === id))
      : [],
    run = () => {
      if (crm && !best(K, S)) {
        S.bq = wordsOf(S).replace(/\s+/g, " ").trim();
        put(K, S, ["bq", "bkind"]);
      }
      confirmRun(K, S, i);
    };
  return (
    <>
      <Top K={K} S={S} hosted={hosted} planned={false}>
        <Button
          variant="primary"
          label="Confirm and search"
          icon={<Icon name="play" />}
          isDisabled={R.go != null}
          {...blocked(S)}
          data-c-run=""
          onClick={run}
        />
        {closed(S) ? <SaidLine said={missing(S.src)} /> : <Price K={K} S={S} />}
      </Top>
      <div className="ms-page srs-confirm">
        <div className="srs-ask-first">
          {crm ? <Crm K={K} S={S} /> : null}
          <section data-c-crit="">
            <Title
              end={
                <Button
                  size="sm"
                  variant="ghost"
                  label="Change all fields"
                  data-go="o01-search"
                  data-arg="state=manual"
                />
              }
            >
              Search criteria <span className="num">{S.crit.length}</span>
            </Title>
            <CritRows
              X={X}
              of={S}
              edit={e => editCrit(K, X, S, e)}
              tag={(id, v) => added(S, id, v)}
              extra={id => <Extra K={K} S={S} field={id} />}
            >
              <Unsure K={K} S={S} />
              {unsaid.map(id => {
                const [icon, name] = labOf(X, id);
                return (
                  <div key={id} data-notsaid={id}>
                    <dt>
                      <Icon name={icon} />
                      {name}
                    </dt>
                    <dd className="z">not said</dd>
                  </div>
                );
              })}
            </CritRows>
          </section>
          <div className="srs-says">
            {crm || S.src === "Moonshine"
              ? null
              : notUsed(S).map(x => (
                  <small key={x.k} {...{ [x.k === "not" ? "data-not-searched" : "data-asked-loosely"]: "" }}>
                    {x.text}
                  </small>
                ))}
            <Aside S={S} state="confirm" />
          </div>
        </div>
        <Assess K={K} S={S} />
      </div>
    </>
  );
}
