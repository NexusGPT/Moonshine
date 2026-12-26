/* The search of a new need: written from the job description or a sentence, then changed by hand, in words, or as a Boolean. */
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import type { Needs } from "../../../../src/screen-types.ts";
import type { NewNeedSearch, NewNeedValue } from "../../../../src/screen-types-answers.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { valuesSaid } from "../criteria/values.ts";
import { SaidLine } from "../missing.tsx";
import { many } from "../need/parts.tsx";
import { nothingConnected, notReady } from "../not-connected.ts";
import { O01PK } from "../place-pick.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { O01WW } from "../writer-wait.ts";
import { crmClients } from "./copy.ts";
import { N, noSource, recount } from "./counts.ts";
import { Keywords } from "./keywords.tsx";
import { BriefFile, Line, Quotes } from "./parts.tsx";
import { applyTweak, dropBoolean, edit, handEdited, read, tweak, waitHeight, write } from "./read.ts";
import { leftOut } from "./rules.ts";
import {
  LANGUAGE,
  MORE,
  MOST_YEARS,
  PLACE,
  booleanOf,
  readSearchForm,
  same,
  yearsSaid,
  type ListKey
} from "./search.ts";
import { S, request, set } from "./state.ts";
import { AskAgain, Ways } from "./windows.tsx";

/* ---- one filter ---- */

function Add({ id, label }: { id: ListKey; label: string }) {
  const [text, setText] = useState(""),
    place = id === "location";
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears the field inside it
    <span
      className="nn-new"
      onKeyDown={e => {
        const field = e.target;
        if (e.key !== "Enter" || !(field instanceof HTMLInputElement)) return;
        e.preventDefault();
        /* a place picked from the list under the field is one value, comma and all */
        const values = (place ? O01PK.valuesOf(field) : [field.value]).map(v => v.trim()).filter(Boolean);
        setText("");
        if (!values.length) return;
        edit(s => {
          const into: NewNeedValue[] = s[id];
          for (const value of values)
            if (!into.some(x => same(x.value, value)))
              into.push({ value, from: "", ...(id === "languages" ? { level: null } : {}) });
        });
      }}
    >
      <TextInput
        size="sm"
        label={label}
        isLabelHidden
        placeholder={label}
        value={text}
        onChange={setText}
        data-s-xadd={id}
        {...(place ? { "data-o01pk": "", autoComplete: "off" } : {})}
      />
    </span>
  );
}
const Filter = ({ s, of: f }: { s: NewNeedSearch; of: typeof PLACE }) => (
  <Row icon={f.icon} label={f.label} id={f.id}>
    {s[f.id].length || notReady("ai-steps") ? null : <span className="z">Not in the job description</span>}
    {s[f.id].map((x, i) => (
      <Token
        key={x.value}
        size="sm"
        label={x.value}
        endContent={"level" in x && typeof x.level === "string" ? <small data-s-lv="">{x.level}</small> : undefined}
        data-s-value=""
        onRemove={() => edit(now => now[f.id].splice(i, 1))}
      />
    ))}
    <Add id={f.id} label={f.add} />
    <Quotes of={s[f.id].map(x => x.from)} />
  </Row>
);
const Row = (props: { icon: string; label: string; id: string; children: ReactNode }) => (
  <div data-s-row={props.id}>
    <dt>
      <Icon name={props.icon} />
      {props.label}
    </dt>
    <dd>{props.children}</dd>
  </div>
);

function Years({ s }: { s: NewNeedSearch }) {
  const y = s.years,
    /* one end that passes the other takes it along; a number typed with no range starts one */
    put = (end: "min" | "max", v: number | null) => {
      if (v == null || v === y?.[end]) return;
      edit(now => {
        const was = now.years ?? { min: end === "min" ? v : Math.min(5, v), max: end === "max" ? v : Math.max(15, v) };
        now.years = {
          min: end === "min" ? v : Math.min(was.min, v),
          max: end === "max" ? v : Math.max(was.max, v),
          from: y?.from ?? ""
        };
      });
    };
  return (
    <Row icon="clock" label="Years of experience" id="years">
      {(["min", "max"] as const).map(end => (
        <NumberInput
          key={end}
          size="sm"
          width={92}
          label={end === "min" ? "Years of experience, at least" : "Years of experience, at most"}
          isLabelHidden
          placeholder={end === "min" ? "from" : "to"}
          min={0}
          max={MOST_YEARS}
          isIntegerOnly
          value={y ? y[end] : null}
          onChange={v => put(end, v)}
          {...{ [`data-s-y${end}`]: "" }}
        />
      ))}
      <span>{y ? `${yearsSaid(y)} years` : <span className="z">Any number of years</span>}</span>
      {y ? (
        <Button
          size="sm"
          variant="ghost"
          label="Clear"
          data-s-yclr=""
          data-tip="Back to any number of years"
          onClick={() =>
            edit(now => {
              now.years = null;
            })
          }
        />
      ) : (
        <Button
          size="sm"
          variant="ghost"
          label="5 to 15"
          icon={<Icon name="plus" />}
          data-s-yset=""
          onClick={() =>
            edit(now => {
              now.years = { min: 5, max: 15, from: "" };
            })
          }
        />
      )}
      <Quotes of={[y?.from ?? ""]} />
    </Row>
  );
}

/* ---- the parts under the filters ---- */

const NEXT = ["Years in the current company", "Seniority", "Industries", "Degrees"];
function More({ X, s }: { X: Needs; s: NewNeedSearch }) {
  const filled = [
    ...MORE.filter(f => s[f.id].length).map(f => `${f.label.toLowerCase()} ${s[f.id].length}`),
    ...(s.years ? [`years of experience ${yearsSaid(s.years)}`] : [])
  ];
  return (
    <div className="nn-row">
      <Button
        size="sm"
        variant="ghost"
        label={S.smore ? "Fewer filters" : "More filters"}
        icon={<Icon name={S.smore ? "chevron-up" : "chevron-down"} />}
        aria-expanded={S.smore}
        data-s-smore=""
        onClick={() => set({ smore: !S.smore })}
      />
      <small>
        {S.smore
          ? `On the Searches screen, once the need exists: ${NEXT.join(", ")} and ${Math.max(0, X.groups.length - 9)} more.`
          : filled.length
            ? `Also filled: ${filled.join(", ")}.`
            : "No other filter is filled."}
      </small>
    </div>
  );
}
function Tweak() {
  const { tw } = S;
  return (
    <>
      {tw?.diff ? (
        <div className="nn-note" data-s-twd="">
          <b>{APPBRAND.name} would change</b>
          {tw.diff.length ? (
            <ul>
              {tw.diff.map(([mark, field, value]) => (
                <li key={mark + field + value}>
                  <b>{mark}</b> {field}: {value}
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing would change.</p>
          )}
          <p data-s-twn="" data-tip={tw.why || undefined}>
            {tw.n == null ? "No new count" : `${many(tw.n)} people in ${APPSERVICE.search} after the change`}
          </p>
          {S.boolTxt == null ? null : <p data-s-twbool="">Apply replaces the Boolean you wrote.</p>}
          <span className="nn-row">
            <Button
              size="sm"
              variant="secondary"
              label="Apply"
              icon={<Icon name="check" />}
              isDisabled={!tw.diff.length}
              data-s-twok=""
              onClick={applyTweak}
            />
            <Button size="sm" variant="ghost" label="Cancel" data-s-twno="" onClick={() => set({ tw: null })} />
          </span>
        </div>
      ) : null}
      <TextInput
        label="Change this search in your words"
        isLabelHidden
        placeholder="Change this search in your words: “also Luxembourg”, “no freelancers”"
        startIcon={<Icon name="sparkles" />}
        isLoading={tw?.busy}
        value={S.twq}
        onChange={twq => set({ twq })}
        onEnter={tweak}
        data-s-twq=""
      />
      {tw?.err ? (
        <Line icon="info" data-s-twe="">
          {tw.err}
        </Line>
      ) : null}
    </>
  );
}
/* ---- the card ---- */

export const Counts = () => {
  recount();
  const said = (n: number | null) => (n == null ? (N.busy ? "…" : "–") : many(n)),
    where = APPSERVICE.search,
    crmOnly = notReady("people-search");
  return (
    <span
      data-s-counts=""
      aria-busy={N.busy}
      data-tip={
        crmOnly
          ? "People who match in the CRM. A count spends nothing."
          : N.why || `People who match in ${where}, then in the CRM. A count spends nothing.`
      }
    >
      {crmOnly ? null : (
        <>
          <b className="num" data-s-count-ps="">
            {said(N.people)}
          </b>{" "}
          in {where},{" "}
        </>
      )}
      <b className="num" data-s-count-crm="">
        {said(N.crm)}
      </b>{" "}
      in the CRM
    </span>
  );
};
/** what the people search will not be asked for, said before the search runs; read after Counts, which counts it */
const NotAsked = () =>
  N.out.length && !notReady("people-search") ? (
    <Line icon="info" data-not-searched="">
      Not a place or language of {APPSERVICE.search}, so not searched: {N.out.join(", ")}.
    </Line>
  ) : null;
const byHand = () => {
  S.srch ??= readSearchForm();
  set({ snull: false, smore: true });
};

/** no job description and no search: the ways to start one */
function Empty({ X }: { X: Needs }) {
  const r = X.real && S.reqNoText ? S.reqObj : null,
    noAi = nothingConnected("ai-steps");
  /* a request with no text starts from what the CRM holds of it, once, all selected so that typing replaces it */
  useEffect(() => {
    if (!r || S.sqFor === r.id || S.sq) return;
    const sector = crmClients.list.find(c => c.name === (r.c || S.client))?.sector;
    set({ sqFor: r.id, sq: [r.t || S.title.trim(), S.place || r.place, sector].filter(Boolean).join(", ") });
    document.querySelector<HTMLTextAreaElement>("#view [data-s-sq]")?.select();
  }, [r]);
  return (
    <>
      <p>
        {r
          ? `The CRM holds no job description for this request. ${noAi ? "Start it one of these ways." : "Start the search from its title, or describe the person."}`
          : "A need with no job description has no search yet. Start it one of these ways."}
      </p>
      {noAi ? (
        <SaidLine said={noAi} />
      ) : (
        <>
          <TextArea
            label="Who you are looking for"
            isLabelHidden
            rows={2}
            placeholder="Describe who you are looking for: a place, languages, keywords…"
            value={S.sq}
            onChange={sq => set({ sq })}
            data-s-sq=""
          />
          <div className="nn-row">
            <Button
              size="sm"
              variant="secondary"
              label="Write the search"
              icon={<Icon name="sparkles" />}
              data-s-sgo=""
              onClick={write}
            />
            <BriefFile of={S.sbrief} keep={sbrief => set({ sbrief })} hook="data-s-sbrief" />
            <small>
              {APPBRAND.name} writes the search from your words{S.sbrief?.text ? " and the brief" : ""}.
            </small>
          </div>
        </>
      )}
      <Ways said="Or start from" list={["similar", "boolean"]}>
        <Button
          size="sm"
          variant="secondary"
          label="Filters by hand"
          icon={<Icon name="sliders-horizontal" />}
          data-s-hand=""
          data-tip={`Every ${APPSERVICE.searchName} filter, one by one`}
          onClick={byHand}
        />
      </Ways>
    </>
  );
}

function Manual({ X, s }: { X: Needs; s: NewNeedSearch }) {
  return (
    <>
      <dl className="nn-filters">
        <Filter s={s} of={PLACE} />
        <Filter s={s} of={LANGUAGE} />
        <Row icon="key-round" label="Keywords" id="keywords">
          {S.boolTxt == null ? null : (
            <small data-s-boolsaid="">
              The search runs on the Boolean you wrote, not on these keywords.{" "}
              <Button
                size="sm"
                variant="ghost"
                label="Search these keywords instead"
                data-s-booldrop=""
                onClick={dropBoolean}
              />
            </small>
          )}
          <Keywords s={s} />
        </Row>
        {S.smore ? (
          <>
            {MORE.map(f => (
              <Filter key={f.id} s={s} of={f} />
            ))}
            <Years s={s} />
          </>
        ) : null}
      </dl>
      {s.notes.length ? <small data-s-notes="">{s.notes.join(" ")}</small> : null}
      <More X={X} s={s} />
    </>
  );
}
const AsBoolean = ({ s }: { s: NewNeedSearch }) => (
  <>
    <TextArea
      label="The search as a Boolean"
      isLabelHidden
      rows={3}
      value={S.boolTxt ?? booleanOf(s)}
      onChange={boolTxt => set({ boolTxt, tw: null })}
      data-s-bool2=""
    />
    <small>
      Kept beside it:{" "}
      {[...s.location, ...s.languages, ...MORE.flatMap(f => s[f.id])].map(x => x.value).join(", ") || "no filter"}
      {s.years ? `, ${yearsSaid(s.years)} years` : ""}.
    </small>
  </>
);

export function SearchCard({ X }: { X: Needs }) {
  const [asking, ask] = useState(false),
    wait = S.reading || S.writing,
    text = !!S.jd.trim(),
    s = S.srch ?? (text ? readSearchForm() : null),
    view = S.sv === "bool" ? "bool" : "manual",
    unread = !S.srch || S.snull,
    noAi = nothingConnected("ai-steps"),
    noWhere = noSource();
  return (
    <section
      className="nn-search"
      data-s-scard={s ? view : "empty"}
      aria-busy={wait}
      inert={wait}
      style={wait ? { minHeight: waitHeight() } : undefined}
    >
      <Title
        said={noWhere ? null : <Counts />}
        end={
          s ? (
            <SegmentedControl size="sm" label="How the search is shown" value={view} onChange={sv => set({ sv })}>
              <SegmentedControlItem value="manual" label="Manual" data-s-sv="manual" />
              <SegmentedControlItem value="bool" label="Boolean" data-s-sv="bool" />
            </SegmentedControl>
          ) : null
        }
      >
        Search criteria
      </Title>
      <SaidLine said={noWhere} />
      {noWhere ? null : <NotAsked />}
      {wait ? (
        <Html html={O01WW.card("nn")} className="nn-scene" />
      ) : s ? (
        <>
          {noAi && text ? (
            <SaidLine said={noAi} />
          ) : text && unread ? (
            <Line
              icon="info"
              act={
                <Button
                  size="sm"
                  variant="secondary"
                  label={S.snull ? "Read again" : "Read the text"}
                  icon={<Icon name="rotate-ccw" />}
                  data-s-reread=""
                  onClick={() => (handEdited() ? ask(true) : read())}
                />
              }
              data-s-gline=""
            >
              {S.snull
                ? `${APPBRAND.name} could not write the search from this text. Add filters by hand, or read the text again.`
                : `${APPBRAND.name} has not read this job description yet. Add filters by hand, or read the text.`}
            </Line>
          ) : (
            <small>
              {text
                ? `Written by ${APPBRAND.name} from the job description${request(X) ? ", which comes from the CRM" : ""}. It has no weight: it decides who comes back.`
                : "It has no weight: it decides who comes back."}
            </small>
          )}
          {S.sSample && S.srch ? <Html html={AiSampleLine.html(true)} className="nn-sample" /> : null}
          {view === "bool" ? <AsBoolean s={s} /> : <Manual X={X} s={s} />}
          <div className="nn-row" data-s-rules="">
            <small>Always left out:</small>
            {valuesSaid(leftOut(X))}
          </div>
          {noAi ? null : <Tweak />}
          <Ways said="Or start over from" list={noAi ? ["similar", "boolean"] : ["jd", "similar", "boolean"]} />
        </>
      ) : (
        <Empty X={X} />
      )}
      {asking ? (
        <AskAgain
          onKeep={() => ask(false)}
          onReplace={() => {
            ask(false);
            read(true);
          }}
        />
      ) : null}
    </section>
  );
}
