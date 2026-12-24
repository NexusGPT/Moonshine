/* Step 3 of a new need: what matters for the hire, the search that brings people back, and the criteria they are scored on. */
import { useEffect } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Slider } from "@astryxdesign/core/Slider";
import type { NewNeedCriterion } from "../../../../src/screen-types-answers.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { CriterionWindow } from "../criteria/window.tsx";
import { notReady } from "../not-connected.ts";
import { APPBRAND } from "../words.ts";
import { Matters } from "./clarify.tsx";
import { add, adding, change, flip, remove, setWeight, undo } from "./list.ts";
import type { StepOf } from "./newneed.tsx";
import { Line } from "./parts.tsx";
import { changed, read, readAlone } from "./read.ts";
import { SearchCard } from "./search-card.tsx";
import { S, again } from "./state.ts";
import { source, takeOver, total, weightsSaid } from "./weights.ts";

function Criterion({ c }: { c: NewNeedCriterion }) {
  return (
    <tr data-s-line={c.id}>
      <td>
        <Press
          label={c.name}
          className="ms-open"
          data-s-cname={c.id}
          data-tip="Change its words, its kind or its weight"
          onClick={() => change(c)}
        />
        <p>{c.what || c.def}</p>
        {c.drafted ? (
          <small data-o01cc-src="">
            {c.origin === "assumed"
              ? `Suggested by ${APPBRAND.name}, not in the text`
              : c.quote
                ? `From the job text: “${c.quote}”`
                : "From the job text"}
          </small>
        ) : null}
      </td>
      <td className="nn-w">
        {c.must ? null : (
          <Slider
            label={`Weight of ${c.name}`}
            isLabelHidden
            min={0}
            max={100}
            valueDisplay="text"
            formatValue={(v: number) => `${v}%`}
            value={S.w[c.id] || 0}
            onChange={(v: number) => setWeight(c, v)}
            data-s-w={c.id}
          />
        )}
      </td>
      <td className="nn-acts">
        <Button
          size="sm"
          variant="ghost"
          label={c.must ? "Make it scored" : "Make it a must-have"}
          data-s-ctype={c.id}
          onClick={() => flip(c)}
        />
        <Button
          size="sm"
          variant="ghost"
          label={`Remove ${c.name}`}
          icon={<Icon name="x" />}
          isIconOnly
          data-s-crm={c.id}
          onClick={() => remove(c)}
        />
      </td>
    </tr>
  );
}
const Lines = ({ of }: { of: NewNeedCriterion[] }) =>
  of.length ? (
    <table className="ms-table">
      <tbody>
        {of.map(c => (
          <Criterion key={c.id} c={c} />
        ))}
      </tbody>
    </table>
  ) : (
    <p className="z">None</p>
  );

function Assessment() {
  const src = source(),
    sum = total(),
    musts = S.ac.filter(c => c.must),
    scored = S.ac.filter(c => !c.must),
    stale = changed() && !notReady("ai-steps"),
    noAi = notReady("ai-steps"),
    draft = !noAi && S.jd.trim() && !S.drafted && !stale;
  return (
    <section data-s-assess="">
      <Title
        said={
          noAi ? null : "The AI reads each person against these words and quotes the line of the profile it rests on."
        }
        end={
          <>
            {draft ? (
              <Button
                size="sm"
                variant="secondary"
                label="Draft from the job text"
                icon={<Icon name="sparkles" />}
                isLoading={S.reading}
                data-s-redraft=""
                onClick={() => read()}
              />
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              label="Add criteria"
              icon={<Icon name="plus" />}
              data-s-addwin=""
              data-tip="Add criteria  N"
              onClick={add}
            />
          </>
        }
      >
        Assessment criteria
      </Title>
      {S.ai === "ok" && S.aiSample ? <Html html={AiSampleLine.html(true)} className="nn-sample" /> : null}
      {stale ? (
        <Line
          icon="file-clock"
          act={
            <Button
              size="sm"
              variant="secondary"
              label="Draft again from the text"
              isLoading={S.reading}
              data-s-redraft=""
              onClick={() => read()}
            />
          }
          data-s-txchg=""
        >
          The job text changed since {APPBRAND.name} drafted these criteria. Those you added stay.
        </Line>
      ) : null}
      {S.wline ? (
        <Line icon="info" data-s-wline="">
          {S.wline}
        </Line>
      ) : null}
      {S.undo ? (
        <Line
          icon="undo-2"
          act={<Button size="sm" variant="ghost" label="Undo" data-s-undo="" data-tip="Undo  Z" onClick={undo} />}
          data-s-undoline=""
        >
          “{S.undo.c.name}” removed.
        </Line>
      ) : null}
      {S.ac.length ? (
        <>
          <div className="nn-band">
            <b>Must-have, yes or no</b>
            <small>A person who fails one is ranked below everyone who passes.</small>
          </div>
          <Lines of={musts} />
          <div className="nn-band">
            <b>Scored, with a weight</b>
            <small data-s-wsrc="">
              {src.title}. {src.said}.{src.list ? ` ${weightsSaid(src.list)}` : ""}
            </small>
            {src.from === "hand" ? (
              <Button
                size="sm"
                variant="ghost"
                label="Back to the weights of the client"
                data-s-wreset=""
                onClick={() => {
                  takeOver();
                  again();
                }}
              />
            ) : null}
            {scored.length ? (
              <small className={`ms-end ${sum === 100 ? "" : "w"}`} data-s-wsum="">
                Total {sum}%
              </small>
            ) : null}
          </div>
          <Lines of={scored} />
        </>
      ) : (
        <p data-s-nocrit="">
          No criterion yet. {noAi ? "" : `${APPBRAND.name} scores every person on these. `}A must-have is a yes or a no,
          a scored one counts with its weight.
        </p>
      )}
    </section>
  );
}

export function Criteria({ X }: StepOf) {
  /* a text that was not read yet, or changed since, is read by itself; each drawing may bring one */
  useEffect(() => {
    const t = setTimeout(readAlone);
    return () => clearTimeout(t);
  });
  return (
    <>
      <Matters />
      <SearchCard X={X} />
      <Assessment />
      {adding() ? <CriterionWindow /> : null}
    </>
  );
}
