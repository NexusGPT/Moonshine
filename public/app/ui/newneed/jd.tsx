/* Step 2 of a new need: the job description, from the CRM, pasted, from a file or ready-made. What this computer finds in it is marked as it
   is typed. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { FileInput } from "@astryxdesign/core/FileInput";
import { List, ListItem } from "@astryxdesign/core/List";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { Needs } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { SaidLine } from "../missing.tsx";
import { nothingConnected } from "../not-connected.ts";
import { APPBRAND } from "../words.ts";
import { READY, noCrm, pickReady, reading, swapSpare, takeFile, type } from "./copy.ts";
import type { StepOf } from "./newneed.tsx";
import { Clients } from "./start.tsx";
import { FindRequest, Line, RequestText, Requests } from "./parts.tsx";
import { clearText, read } from "./read.ts";
import { S, again, set, stepOf } from "./state.ts";
import { found, marks, wordsIn } from "./text.ts";

const SOURCES = [
  { id: "crm", label: "From the CRM" },
  { id: "paste", label: "Paste" },
  { id: "upload", label: "Upload" },
  { id: "ready", label: "Examples" }
];
const AREA = "#view [data-s-jd]";
const paste = () => {
  set({ tab: "paste" });
  document.querySelector<HTMLElement>(AREA)?.focus();
};

function Upload({ X }: { X: Needs }) {
  if (!S.file)
    return (
      <FileInput
        label="A job description"
        isLabelHidden
        mode="dropzone"
        placeholder="Drop a text file here or choose one (.txt or .md)"
        accept=".txt,.md,.text"
        value={null}
        onChange={f => {
          if (f instanceof File) takeFile(X, f);
        }}
        data-s-upload=""
      />
    );
  return (
    <Line
      icon="file-text"
      act={
        <Button
          size="sm"
          variant="ghost"
          label="Remove"
          data-s-nofile=""
          onClick={() => {
            S.file = false;
            again();
          }}
        />
      }
    >
      <b>{S.file.name}</b>.{" "}
      {S.file.text
        ? "Its text was read on this computer."
        : "It was not read: only text files are read today. Paste its text below."}
    </Line>
  );
}

const Ready = ({ X }: { X: Needs }) => (
  <div className="nn-picks">
    <RadioList
      label="Example job descriptions, invented"
      isLabelHidden
      size="sm"
      value={S.tpl ?? ""}
      onChange={id => pickReady(X, id)}
    >
      {READY.map(r => (
        <RadioListItem key={r.id} value={r.id} label={r.title} data-s-tpl={r.id} />
      ))}
    </RadioList>
  </div>
);

/** the CRM has the request but no text of it: how the person goes on */
const NoText = () => (
  <div className="nn-note" data-s-notext="" role="status">
    <b>The CRM holds no job description for this request.</b>
    <p>
      Paste it or upload the file. You can also go on: {APPBRAND.name} then starts the search from the request's title.
    </p>
    <span className="nn-row">
      <Button
        size="sm"
        variant="secondary"
        label="Paste the text"
        icon={<Icon name="clipboard" />}
        data-s-ntpaste=""
        onClick={paste}
      />
      <Button
        size="sm"
        variant="secondary"
        label="Upload a file"
        icon={<Icon name="upload" />}
        onClick={() => set({ tab: "upload" })}
      />
    </span>
  </div>
);

function Source({ K, X }: StepOf) {
  if (S.tab === "crm")
    return (
      <>
        {X.real && S.reqObj && S.reqNoText && !reading.busy && !reading.err && !S.jd.trim() ? <NoText /> : null}
        {X.real && !noCrm() ? <FindRequest /> : null}
        <Requests K={K} X={X} />
        <RequestText X={X} />
      </>
    );
  if (S.tab === "upload") return <Upload X={X} />;
  if (S.tab === "ready") return <Ready X={X} />;
  return <small>Paste the text the client sent. Long texts are read the same way.</small>;
}

/** the text over its marks, both in one cell, so the box grows with it */
function Words({ X, lit }: { X: Needs; lit: string }) {
  const text = S.jd,
    parts = [];
  let at = 0;
  for (const m of marks(X, text)) {
    parts.push(
      text.slice(at, m.from),
      <mark key={m.from} data-f={m.field} data-lit={m.field === lit || undefined}>
        {text.slice(m.from, m.to)}
      </mark>
    );
    at = m.to;
  }
  return (
    <div className="nn-text">
      <div data-s-hl="" aria-hidden="true">
        {parts}
        {text.slice(at)}
        {/* a last empty line has a height of its own */}
        {"\u200b"}
      </div>
      <textarea
        aria-label="Job description"
        spellCheck={false}
        placeholder="Paste the job description here"
        value={text}
        onChange={e => type(X, e.target.value)}
        data-s-jd=""
      />
    </div>
  );
}

const Said = () => {
  if (S.ai === "fail")
    return (
      <span className="w" data-s-said="">
        AI unavailable. Review the text in Criteria.
      </span>
    );
  if (S.ai !== "ok") return null;
  return <span data-s-said="">{S.aiSample ? "Review the text in Criteria" : "Job description read"}</span>;
};
function Found({ X, light }: { X: Needs; light: (field: string) => void }) {
  const text = S.jd.trim(),
    noAi = X.real ? nothingConnected("ai-steps") : null;
  /* found or not, never a value: a reading by the AI decides the fields it covers */
  const all = found(X, S.jd).map(f => ({ ...f, has: S.fpres?.[f.id] ?? f.values.length > 0 })),
    missing = all.filter(f => !f.has && f.add);
  return (
    <section data-s-found="">
      <Title said={text ? <span data-s-fcount="">{`${all.filter(f => f.has).length} of ${all.length}`}</span> : null}>
        Found in the text
      </Title>
      {text ? (
        <p data-tip="A small decision model on this computer finds the fields at each key press. No language model is called.">
          Read on this computer as you type.
        </p>
      ) : (
        <p data-s-fempty="">
          Nothing to read yet. Paste or upload the job description: {APPBRAND.name} marks here what it finds in it.
        </p>
      )}
      <SaidLine said={noAi} />
      <div className="nn-row">
        {noAi ? null : (
          <Button
            size="sm"
            variant="secondary"
            label={S.reading ? "Reading the text" : "Read the text"}
            icon={<Icon name="sparkles" />}
            isLoading={S.reading}
            isDisabled={!text}
            data-s-read=""
            onClick={() => read()}
          />
        )}
        <Said />
      </div>
      {S.ai === "ok" && S.aiSample ? <Html html={AiSampleLine.html(true)} className="nn-sample" /> : null}
      {text || !X.real ? (
        <List className="nn-found">
          {[...all.filter(f => f.has), ...(X.real ? [] : missing)].map(f => (
            <ListItem
              key={f.id}
              data-hf={f.id}
              onMouseEnter={() => light(f.has ? f.id : "")}
              onMouseLeave={() => light("")}
              startContent={<Icon name={f.has ? "check" : f.icon} className={f.has ? "" : "z"} />}
              label={f.label}
              description={f.has ? f.to : "Not found"}
              endContent={
                f.has
                  ? null
                  : f.add?.map(v => (
                      <Button
                        key={v}
                        size="sm"
                        variant="ghost"
                        label={v}
                        icon={<Icon name="plus" />}
                        data-s-fadd={`${f.id}|${v}`}
                        onClick={() => type(X, `${S.jd.trimEnd()}${text ? " " : ""}${f.label}: ${v}.`)}
                      />
                    ))
              }
            />
          ))}
        </List>
      ) : null}
      {text ? (
        <small>
          {missing.length
            ? `${X.real ? `Not found: ${missing.map(f => f.label.toLowerCase()).join(", ")}. ` : ""}${plus(missing.length, "field")} to add, or leave for the criteria.`
            : "Enough for a first draft of the criteria."}
        </small>
      ) : null}
    </section>
  );
}

export function Text({ K, X }: StepOf) {
  const [lit, light] = useState(""),
    /* opened by "From a job description": the client is picked here */
    [noClient] = useState(!S.client && !S.pool);
  return (
    <div className="nn-two">
      <div className="nn-col">
        {noClient ? <Clients K={K} X={X} own /> : null}
        <section>
          <Title
            end={
              <SegmentedControl
                size="sm"
                label="Where the job description comes from"
                value={S.tab}
                onChange={tab => set({ tab })}
              >
                {SOURCES.map(s => (
                  <SegmentedControlItem key={s.id} value={s.id} label={s.label} data-s-tab={s.id} />
                ))}
              </SegmentedControl>
            }
          >
            Where it comes from
          </Title>
          <Source K={K} X={X} />
        </section>
        <TextInput
          label="Name of the need"
          placeholder="The job you are looking for"
          value={S.title}
          onChange={title => set({ title, titled: !!title.trim() })}
          data-s-title=""
        />
        <section>
          <Title
            said={<span data-s-words="">{plus(wordsIn(S.jd), "word")}</span>}
            end={
              <>
                <small className="nn-key" aria-hidden="true">
                  <mark>Search field</mark>
                  <mark data-f="deg">Must-have</mark>
                  <mark data-f="client">Client in the CRM</mark>
                </small>
                {S.jd ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    label="Clear the text"
                    data-s-clear=""
                    onClick={() => {
                      clearText(stepOf("jd"));
                      document.querySelector<HTMLElement>(AREA)?.focus();
                    }}
                  />
                ) : null}
              </>
            }
          >
            Job description
          </Title>
          {S.spare ? (
            <Line
              icon="history"
              act={
                <Button
                  size="sm"
                  variant="secondary"
                  label={S.spare.crm ? "Use the CRM's text" : "Put it back"}
                  data-s-spare=""
                  onClick={swapSpare}
                />
              }
            >
              {S.spare.crm
                ? "The CRM has a text of this request. Yours was kept."
                : "The text you typed before is kept."}
            </Line>
          ) : null}
          <Words X={X} lit={lit} />
        </section>
      </div>
      <aside className="nn-col">
        <Found X={X} light={light} />
      </aside>
    </div>
  );
}
