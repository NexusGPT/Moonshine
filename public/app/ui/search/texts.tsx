/* The two windows that start from a text: a job description (from the CRM, pasted or uploaded) and a Boolean expression. */
import { useRef } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { List, ListItem } from "@astryxdesign/core/List";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Token } from "@astryxdesign/core/Token";
import type { App } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { SaidLine } from "../missing.tsx";
import { unread } from "../search-asked.ts";
import { AppStore } from "../store.ts";
import { Pill } from "../table/cells.tsx";
import { APPBRAND } from "../words.ts";
import { Finds } from "./box.tsx";
import { balanced, parseB } from "./lists.ts";
import { DET } from "./marks.ts";
import { jdText } from "./run.ts";
import { M, SR, data } from "./state.ts";
import { openJd, pickRequest, readRequests, takeFile, typeJd } from "./visit.ts";

/** the open requests of the CRM; real mode reads them, the sample shows its own */
function Requests({ K }: { K: App }) {
  const X = data(K),
    bo = M.bo;
  if (!X.real)
    return (
      <RadioList
        label="Request"
        isLabelHidden
        value={String(X.crm.findIndex(b => b.on))}
        onChange={v => {
          X.crm.forEach((b, i) => {
            if (i === Number(v)) b.on = true;
            else delete b.on;
          });
          X.save("crm");
          K.redraw();
        }}
      >
        {X.crm.map((b, i) => (
          <RadioListItem
            key={b.t}
            value={String(i)}
            label={b.t}
            description={`${b.c} · ${b.d}`}
            endContent={b.on ? <Badge variant="info" label="This need" /> : null}
            data-s-crm={i}
          />
        ))}
      </RadioList>
    );
  if (bo?.st === "down")
    return (
      <Banner
        status="error"
        title="The CRM did not answer"
        description={bo.reason}
        data-s-bodown=""
        endContent={
          <Button size="sm" variant="secondary" label="Try again" data-s-botry="" onClick={() => readRequests(K)} />
        }
      />
    );
  if (bo?.st !== "ok") return <Skeleton height={160} aria-label="Reading the open requests of the CRM" />;
  if (!bo.rows.length)
    return <EmptyState isCompact icon={<Icon name="database" size={22} />} title="No open request in the CRM" />;
  return (
    <RadioList
      label="Request"
      isLabelHidden
      value={bo.on == null ? "" : String(bo.on)}
      onChange={v => pickRequest(K, Number(v))}
    >
      {bo.rows.map((b, i) => (
        <RadioListItem
          key={b.id ?? i}
          value={String(i)}
          label={b.t || "Not stated"}
          description={[b.c || "Not in the CRM", b.d].filter(Boolean).join(" · ")}
          endContent={
            bo.on === i ? <Badge variant="info" label={bo.text === undefined ? "Reading" : "Chosen"} /> : null
          }
          data-s-boreq={i}
        />
      ))}
    </RadioList>
  );
}

function Paste({ K }: { K: App }) {
  const ai = M.ai;
  return (
    <>
      <TextArea
        label="Text of the job description"
        rows={8}
        value={jdText(K, data(K))}
        hasSpellCheck={false}
        data-s-jdq=""
        onChange={v => {
          typeJd(K, v);
          K.redraw();
        }}
      />
      {ai && !ai.off && !ai.wait && ai.sample ? <Html html={AiSampleLine.html(true)} /> : null}
      <Finds list={DET.map(([label, icon]) => ({ label, icon, found: !!ai?.found.includes(label) }))} />
      {ai?.off ? (
        <div data-s-ainote="">
          <SaidLine said={unread()} />
        </div>
      ) : (
        <small>
          {ai?.wait
            ? `${APPBRAND.name} is reading the text`
            : ai?.local
              ? "Read on this computer. Paste or edit to ask the agent"
              : ai?.sample
                ? "Sample reading"
                : "Read by the agent of this search"}
        </small>
      )}
    </>
  );
}

function Upload({ K }: { K: App }) {
  const X = data(K),
    chosen = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        className="sch-drop"
        variant="secondary"
        label="Choose a PDF, a Word or a text file"
        icon={<Icon name="file-up" size={18} />}
        data-s-drop=""
        onClick={() =>
          X.real
            ? chosen.current?.click()
            : K.toast("A file is not read here yet. Add it with the paperclip of the search box, or paste its text.")
        }
      />
      <input
        ref={chosen}
        type="file"
        hidden
        accept=".pdf,.doc,.docx,.txt,.md,text/plain"
        onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) takeFile(K, f);
        }}
      />
      {X.real ? null : (
        <List>
          <ListItem
            startContent={<Icon name="file-text" size={18} />}
            label="Need from the client.pdf"
            description="2 pages · read in 4 seconds"
            endContent={<Pill tone="good" icon="check" label="Read" />}
          />
        </List>
      )}
    </>
  );
}

export function JobDescription({ K }: { K: App }) {
  const X = data(K),
    { criteria } = K.D;
  return (
    <div className="sch-form">
      <SegmentedControl
        size="sm"
        label="Where the job description comes from"
        value={M.jd}
        onChange={v => {
          M.jd = v;
          openJd(K);
          K.redraw();
        }}
      >
        <SegmentedControlItem value="crm" label="From CRM" icon={<Icon name="database" />} data-s-jd="crm" />
        <SegmentedControlItem value="paste" label="Paste" icon={<Icon name="clipboard" />} data-s-jd="paste" />
        <SegmentedControlItem value="upload" label="Upload" icon={<Icon name="upload" />} data-s-jd="upload" />
      </SegmentedControl>
      {M.jd === "crm" ? <Requests K={K} /> : M.jd === "paste" ? <Paste K={K} /> : <Upload K={K} />}
      {X.real ? null : (
        <section>
          <Title said={plus(criteria.length, "criterion", "criteria")}>{APPBRAND.name} read in it</Title>
          <div className="sch-toks">
            {criteria.map(c => {
              const must = /must/i.test(c.kind);
              return (
                <Pill
                  key={c.short}
                  tone={must ? "ink" : "mute"}
                  icon={must ? "shield-check" : "plus-circle"}
                  label={`${c.short}: ${must ? "must-have" : "nice-to-have"}`}
                />
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/** an expression in words: each part joined by AND, any of its terms, none of what is left out */
export function ReadsAs({ text }: { text: string }) {
  const ok = balanced(text);
  return (
    <section>
      <Title>How {APPBRAND.name} reads it</Title>
      <div className="sch-parse" data-s-boolread="">
        {parseB(text).map((part, i) => (
          <span key={part.terms.join()}>
            {i ? <b>{part.not ? "AND NOT" : "AND"}</b> : null}
            <small>{part.not ? "None of" : part.terms.length > 1 ? "Any of" : "Has"}</small>
            {part.terms.map(t => (
              <Token key={t} size="sm" color={part.not ? "red" : undefined} label={t} />
            ))}
          </span>
        ))}
      </div>
      <small className={ok ? "" : "w"}>
        <Icon name={ok ? "check" : "triangle-alert"} size={12} />{" "}
        {ok ? "Brackets and quotes are balanced" : "A bracket or a quote is not closed"}
      </small>
    </section>
  );
}

export const BooleanText = ({ K }: { K: App }) => (
  <div className="sch-form sch-code">
    <TextArea
      label="Expression"
      rows={5}
      value={M.bool}
      hasSpellCheck={false}
      data-s-bool=""
      onChange={v => {
        M.bool = v;
        SR().bool = v;
        AppStore.save("ui.search");
        K.redraw();
      }}
    />
    <ReadsAs text={M.bool} />
  </div>
);
