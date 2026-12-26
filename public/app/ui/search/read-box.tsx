/* A sentence as it was read: its criteria, how many people match and what the run costs, then "Run the search". Nothing is spent before that
   click. The New search page and the Searches tab of a need draw the same box. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import type { App } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { SaidLine } from "../missing.tsx";
import { missing, unread } from "../search-asked.ts";
import { upTo } from "../searches/cost.ts";
import { PSV } from "../searches/why.ts";
import { O01RUNMAX, critOf, critSet, editRead } from "../screen-search-read.ts";
import { APPSERVICE } from "../words.ts";
import { O01WW } from "../writer-wait.ts";
import { CritRows } from "./rows.tsx";
import { askCount, go, outLine } from "./run.ts";
import { M, asked, data, fmt, sources } from "./state.ts";
import type { MState } from "./types.ts";
import "./search.css";

type Read = NonNullable<MState["read"]>;
/** a longer text is folded to four lines */
const LONG = 280;

/** the AI is reading: up to 40 seconds */
export const Reading = () => (
  <div className="sch-wait" data-s-wait="">
    <Html html={O01WW.line("box")} />
  </div>
);

function Sentence({ text, change }: { text: string; change: () => void }) {
  const [open, setOpen] = useState(false),
    long = text.trim().length > LONG;
  return (
    <div className="sch-sent">
      <p data-s-sent="" tabIndex={-1} className={long ? (open ? "long" : "long fold") : ""}>
        {text}
      </p>
      {long ? (
        <Button
          size="sm"
          variant="ghost"
          label={open ? "Show less" : "Show all"}
          aria-expanded={open}
          data-lt-more=""
          onClick={() => setOpen(!open)}
        />
      ) : null}
      <Button
        size="sm"
        variant="ghost"
        label="Change"
        icon={<Icon name="pencil" />}
        data-tip="Change the sentence"
        data-s-edit=""
        onClick={change}
      />
    </div>
  );
}

/** how many people match and the credits of the run, in the words of what is known */
function Cost({ R, max }: { R: Read; max: number }) {
  const c = R.count,
    calls = Math.ceil(max / 50); /* a call of up to 50 people costs one credit */
  if (c?.rn)
    return (
      <p data-count-state="rn" data-s-rn="">
        Read up to <b className="num">{fmt(max)}</b> people (about {fmt(calls)} {calls === 1 ? "credit" : "credits"} for
        the search and {fmt(max)} for their full records)
      </p>
    );
  if (PSV.fail)
    return (
      <p data-count-state="unknown">
        {R.unreach ? (
          <b data-s-unreach="" role="status">
            The people search could not be reached
          </b>
        ) : null}
        <small data-s-costwait="">The cost shows when the people search answers</small>
      </p>
    );
  if (c && !c.wait && c.total != null)
    return (
      <p data-count-state="fresh">
        <b className="num" data-s-count3="">
          {c.total ? `${fmt(c.total)} ${c.total === 1 ? "person matches" : "people match"}.` : "Nobody matches."}
        </b>
        <small data-s-take="">
          {!c.total
            ? "Change a criterion, then run"
            : c.total > max
              ? `This run takes the first ${fmt(max)}: ${fmt(max)} credits.`
              : `A run takes all of them: ${fmt(c.total)} credits.`}
        </small>
        {c.line ? <small data-run-place="">{c.line}</small> : null}
      </p>
    );
  if (c?.credits)
    return (
      <p data-count-state="upto">
        <b data-s-upto="">{upTo(max)}</b>
        {c.line ? <small data-run-place="">{c.line}</small> : null}
      </p>
    );
  return (
    <p data-count-state={c?.wait ? "stale" : "none"}>
      <b>{c?.wait ? "Counting the people" : "Ready to run"}</b>
      <small>{c?.wait ? "The people search answers in a moment" : "The people are counted when the search runs"}</small>
    </p>
  );
}

/** the most people the run takes: a whole number, kept as it was when what is typed is none */
export function AtMost(props: { value: number; hook: object; label: string; tip?: string; take: (n: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null),
    end = () => {
      const n = Number((typed ?? "").replace(/[\s,\u00a0\u202f]/g, ""));
      if (typed != null && Number.isInteger(n) && n >= 1) props.take(n);
      setTyped(null);
    };
  return (
    <input
      className="sch-in num"
      inputMode="numeric"
      autoComplete="off"
      maxLength={7}
      aria-label={props.label}
      data-tip={props.tip}
      value={typed ?? fmt(props.value)}
      onChange={e => setTyped(e.target.value)}
      onBlur={end}
      onKeyDown={e => {
        if (e.key !== "Enter" || e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        e.stopPropagation();
        end();
      }}
      {...props.hook}
    />
  );
}

export function ReadBox({ K, R, change }: { K: App; R: Read; change: () => void }) {
  const X = data(K),
    max = R.max || 100,
    to = asked(),
    calls = Math.ceil(max / 50),
    unknown = !R.count?.rn && !!PSV.fail,
    take = R.count?.total != null ? Math.min(R.count.total, max) : max,
    long = R.aiRead?.ok === false ? R.aiRead.tooLong : undefined,
    out = to === "people" ? outLine(critOf(X, R.fields)) : "";
  return (
    <div className="sch-read" data-s-read="">
      {R.sample ? <Html html={AiSampleLine.html(true)} /> : null}
      <Sentence text={R.text || R.label || ""} change={change} />
      <CritRows
        X={X}
        of={critSet(X, R)}
        edit={e => {
          editRead(X, R, e);
          askCount(K);
          K.redraw();
        }}
      />
      {long ? (
        <p className="w" data-s-readvia="long" role="status">
          This text is too long: {fmt(long.n)} characters, at most {fmt(long.max)}. Shorten it or start a need from the
          job description.
        </p>
      ) : R.aiRead?.ok === false ? (
        <div data-s-readvia="box">
          <SaidLine said={unread()} />
        </div>
      ) : null}
      <div className="sch-run">
        <span className="sch-toks">
          {[...M.src].map(s => (
            <Badge
              key={s}
              label={s === "LinkedIn" ? APPSERVICE.searchHead : s}
              icon={<Icon name={s === "LinkedIn" ? "linkedin" : "database"} size={12} />}
            />
          ))}
        </span>
        {to === "people" ? (
          <>
            <Cost R={R} max={max} />
            {/* biome-ignore lint/a11y/noLabelWithoutControl: the number is the field of these words */}
            <label>
              Take at most
              <AtMost
                value={max}
                label="The most people this run takes"
                tip={
                  R.count?.rn
                    ? "The most people this run reads: one credit a call of up to 50 people"
                    : "The most people this run takes: each costs one credit"
                }
                hook={{ "data-s-max": "" }}
                take={n => {
                  R.maxOver = n > O01RUNMAX;
                  R.max = Math.min(O01RUNMAX, n);
                  R.ask = false;
                  K.redraw();
                }}
              />
              people
            </label>
          </>
        ) : to ? (
          <p data-count-state="none">
            <b>Ready to run</b>
          </p>
        ) : (
          <SaidLine said={missing(sources())} />
        )}
        {!to ? null : R.ask ? (
          <span className="sch-ask" data-s-ask="" role="alertdialog" aria-label="Confirm the run">
            <span>
              {unknown
                ? `Run the search for up to ${fmt(max)} people? The cost shows when the people search answers.`
                : R.count?.rn
                  ? `Read up to ${fmt(max)} people for about ${fmt(calls + max)} credits (${fmt(calls)} for the search and ${fmt(max)} for their full records)?`
                  : `Take ${R.count?.credits ? "up to " : ""}${fmt(take)} people for ${fmt(take)} credits${R.count?.credits ? " at most" : ""}?`}
            </span>
            <Button
              size="sm"
              variant="secondary"
              label="Cancel"
              data-s-cancel=""
              onClick={() => {
                R.ask = false;
                K.redraw();
              }}
            />
            <Button
              ref={b => b?.focus()}
              size="sm"
              variant="primary"
              label="Run"
              icon={<Icon name="play" />}
              data-s-gook=""
              onClick={() => go(K, true)}
            />
          </span>
        ) : (
          <Button
            variant="primary"
            label="Run the search"
            icon={<Icon name="play" />}
            data-s-go=""
            onClick={() => go(K)}
          />
        )}
      </div>
      {out ? (
        <small className="w" data-not-searched="" role="status">
          {out}
        </small>
      ) : null}
      {R.maxOver ? (
        <small className="w" data-s-maxover="" role="status">
          A run takes at most {fmt(O01RUNMAX)} people.
        </small>
      ) : null}
    </div>
  );
}
