/* One sequence on the whole page: its name and state on the painting, the guide of a new one, and its steps, people or results. */
import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { Switch } from "@astryxdesign/core/Switch";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App } from "../../../../src/screen-types.ts";
import { Face, Faces, Icon } from "../../_kit/react/kit.tsx";
import { Head, Title } from "../../_kit/react/page.tsx";
import { Beside } from "../../_kit/react/side.tsx";
import { SaidLine } from "../missing.tsx";
import { held, nothingConnected } from "../not-connected.ts";
import { SEQ } from "../screen-sequences.ts";
import type { Seq } from "./types.ts";
import { APPSENDING } from "../words.ts";
import { Editor } from "./editor.tsx";
import { Channel, Closed, forWhom, Mark, Rich, State } from "./parts.tsx";
import { People, PersonPanel, Results } from "./people.tsx";

type Of = { K: App; s: Seq };

/** the name, which a click turns into a field: each letter is saved, an empty name is not */
function Name({ K, s }: Of) {
  const [typed, setTyped] = useState<string | null>(null);
  if (typed == null)
    return (
      <Button
        variant="ghost"
        className="ms-open o01sq-name"
        label={`Rename ${s.name}`}
        endContent={<Icon name="pencil" />}
        data-sq-name=""
        onClick={() => setTyped(s.name)}
      >
        {s.name}
      </Button>
    );
  return (
    <TextInput
      label="Name of the sequence"
      isLabelHidden
      hasAutoFocus
      value={typed}
      onChange={v => {
        setTyped(v);
        SEQ.rename(v);
      }}
      onEnter={() => K.redraw()}
      onKeyDown={e => {
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
      onBlur={() => {
        setTyped(null);
        K.redraw();
      }}
    />
  );
}

function Top({ K, s }: Of) {
  const archived = s.state === "archived",
    paused = s.state === "paused",
    /* nothing starts again on a need that is closed */
    stops = s.state !== "draft" && !archived && !(paused && SEQ.needClosed(K, s));
  return (
    <Head
      title={<Name key={s.id} K={K} s={s} />}
      said={`${forWhom(K, s, true)}${s.ready ? ` · from the ready sequence ${s.ready}` : ""}`}
      className="o01sq-head"
    >
      <Mark K={K} s={s} size="sm" />
      <State s={s} />
      <Closed K={K} s={s} />
      <Faces who={SEQ.owners(K, s)} size={24} />
      <span className="ms-end o01sq-does">
        {stops ? (
          <Button
            variant="secondary"
            label={paused ? "Start again" : "Pause"}
            icon={<Icon name={paused ? "play" : "pause"} />}
            {...(paused ? held("messaging") : {})}
            data-sq-pause=""
            onClick={() => SEQ.pause(K)}
          />
        ) : null}
        <MoreMenu
          variant="secondary"
          alignment="end"
          label="More for this sequence"
          icon={<Icon name="ellipsis" />}
          items={[
            { label: "Duplicate", icon: <Icon name="copy" />, onClick: () => SEQ.duplicate(K) },
            {
              label: archived ? "Restore from the archive" : "Archive",
              icon: <Icon name={archived ? "archive-restore" : "archive"} />,
              onClick: () => SEQ.archive(K)
            }
          ]}
        />
      </span>
    </Head>
  );
}

/** the three parts from a pick to a running sequence, and the one thing to do now */
function Guide({ K, s }: Of) {
  const g = SEQ.guide(s),
    note = SEQ.fitNote(s);
  return (
    <section className="o01sq-guide" data-sq-guide="">
      {note ? <Banner status="info" title={note} /> : null}
      <Stepper
        activeStep={g.at}
        label="From a draft to a running sequence"
        horizontalOptions={{ minimumStepWidth: 130, collapsedVariant: "withLabel" }}
      >
        <Step step={0} label="Pick a start" description={g.start} />
        <Step step={1} label="Check steps" description={g.check} />
        <Step step={2} label="Add people" description={g.add} />
      </Stepper>
      {/* in the editor the step's own button is the next thing to do; with every step checked it is Add people, in the top bar */}
      {g.next > -1 && SEQ.Q.mode !== "step" ? (
        <Button
          variant="primary"
          label={`Check step ${g.next + 1}`}
          endContent={<Icon name="arrow-right" />}
          data-sq-step={String(g.next)}
          onClick={() => SEQ.edit(K, g.next)}
        />
      ) : null}
    </section>
  );
}

function Steps({ K, s }: Of) {
  const figures = SEQ.figures(s),
    locked = SEQ.locked(s);
  return (
    <ol className="o01sq-steps">
      {s.steps.map((x, i) => {
        const c = SEQ.CH[x.ch],
          f = figures[i];
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a step is known by its place
          <li key={i} data-sq-at={String(i)}>
            <Channel ch={x.ch} size={16} />
            {i ? (
              <p className="o01sq-wait" data-sq-wait="">
                <span>
                  Wait <b className="num">{x.d} days</b>
                  {x.cond ? ", " : null}
                  {x.cond ? <em>{x.cond.toLowerCase()}</em> : null}
                </span>
              </p>
            ) : null}
            <div className="ms-h">
              <h3>{c.l}</h3>
              <small>
                Day {SEQ.dayAt(s, i)} · {i ? `sent at ${APPSENDING.start}` : "sent when a person is added"}
              </small>
              <span className="ms-end o01sq-does">
                {s.people && !s.fresh ? (
                  <small className="num">
                    <b className={f.sent ? "" : "z"}>{f.sent}</b> sent · <b className={f.after ? "" : "z"}>{f.after}</b>{" "}
                    {f.word}
                  </small>
                ) : x.ok ? (
                  <small className="o01sq-ok">
                    <Icon name="check" /> Checked
                  </small>
                ) : s.fresh ? (
                  <small className="w">To check</small>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  label="Preview"
                  icon={<Icon name="eye" />}
                  data-sq-prev={String(i)}
                  onClick={() => SEQ.preview(K, i)}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  label="Edit"
                  icon={<Icon name="pencil" />}
                  data-sq-step={String(i)}
                  onClick={() => SEQ.edit(K, i)}
                />
              </span>
            </div>
            {/* a click on the text opens it with the caret in it; the keyboard has the Edit button */}
            {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: as said above */}
            <div className="o01sq-text" onClick={() => SEQ.edit(K, i, true)}>
              {x.subj ? (
                <p className="o01sq-subject">
                  <small>Subject</small> <Rich text={x.subj} />
                </p>
              ) : null}
              {x.b ? <Rich text={x.b} /> : <small>An invitation goes with no note.</small>}
            </div>
          </li>
        );
      })}
      <li className="end">
        <span className="o01sq-ch">
          <Icon name="octagon-x" size={16} />
        </span>
        {locked ? (
          <p className="o01sq-wait">
            <Icon name="lock" /> {SEQ.LOCKED}
          </p>
        ) : (
          <p className="o01sq-wait">
            <Button
              size="sm"
              variant="secondary"
              label="Add a step"
              icon={<Icon name="plus" />}
              data-sq-addst=""
              onClick={() => SEQ.addStep(K)}
            />
          </p>
        )}
        <h3>The sequence stops for a person who replies</h3>
        <small>
          Also on a refusal, when the person is selected for an interview, or when you stop it for that person
        </small>
      </li>
    </ol>
  );
}

function SendsFrom({ K, s }: Of) {
  const from = [...new Set(s.steps.map(x => SEQ.CH[x.ch].from))],
    who = SEQ.sender(K, s);
  return (
    <section>
      <Title
        end={
          <Button
            size="sm"
            variant="ghost"
            label="Connections"
            endContent={<Icon name="arrow-right" />}
            data-go="o01-connections"
          />
        }
      >
        Sends from
      </Title>
      {from.map(f => {
        const a = SEQ.account(f);
        if (!who.me)
          return (
            <div key={f} className="ms-who o01sq-acc">
              <Face who={who} size={24} />
              <span>
                <b>
                  {who.n}, {a.name}
                </b>
                <small>They set it up. Change a step or a rule, and it sends from your account</small>
              </span>
            </div>
          );
        return (
          <div key={f} className="ms-who o01sq-acc">
            {a.is === "on" || a.is === "sample" ? <Face who={who} size={24} /> : <Icon name="plug" size={16} />}
            <span>
              {a.is === "on" || a.is === "sample" ? (
                <>
                  <b>Your {a.name}</b>
                  <small>
                    {a.is === "sample"
                      ? "A sample account, not connected for real"
                      : f === "Outlook"
                        ? "Signed in, same thread for each email"
                        : "Signed in, through your own session"}
                  </small>
                </>
              ) : (
                <b className={a.is === "off" ? "w" : ""}>
                  {a.is === "off" ? `${a.cap} is not connected` : `${a.cap}: state not known`}
                </b>
              )}
            </span>
          </div>
        );
      })}
    </section>
  );
}

function Settings({ K, s }: Of) {
  const rules = [
    ["Stop on a reply", "On every channel of the person"],
    ["Weekdays only", "Nothing on Saturday and Sunday"],
    ["Skip people contacted in 90 days", "By anyone of the firm"],
    ["Ask me before each send", SEQ.dryRuns() ? "Off: each send waits in dry run" : "Off: each step goes at its time"]
  ];
  return (
    <aside className="o01sq-rail">
      <SendsFrom K={K} s={s} />
      <section>
        <Title>Rules</Title>
        {rules.map(([name, says], k) =>
          /* a campaign asks nobody before a send */
          SEQ.campaigns() && k === 3 && !SEQ.rule(s, 3) ? null : (
            <Switch
              key={name}
              label={name}
              description={says}
              labelPosition="start"
              labelSpacing="spread"
              value={SEQ.rule(s, k)}
              onChange={on => SEQ.setRule(K, k, on)}
              data-sq-tg={String(k)}
            />
          )
        )}
      </section>
      <section>
        <Title
          end={
            <SegmentedControl size="sm" label="Language" value={s.lang || "EN"} onChange={l => SEQ.setLang(K, l)}>
              {["FR", "NL", "EN"].map(l => (
                <SegmentedControlItem key={l} value={l} label={l} data-sq-lang={l} />
              ))}
            </SegmentedControl>
          }
        >
          Language
        </Title>
        <small>The language Write with AI uses. Texts already written stay as they are.</small>
      </section>
    </aside>
  );
}

export function One({ K, s }: Of) {
  const { Q } = SEQ,
    why = SEQ.stateOf(s).why,
    p = Q.mode === "open" && Q.tab === "people" ? K.P[Q.person] : undefined,
    sends = Object.values(Q.D.runs[s.id] || {}).reduce((a, r) => a + Object.keys(r.steps || {}).length, 0);
  return (
    <Beside className="o01sq" side={p ? <PersonPanel K={K} s={s} p={p} /> : null}>
      <Top K={K} s={s} />
      <div className="ms-page">
        {why ? <Banner status="warning" title={why} /> : null}
        {s.state === "archived" || Q.over ? null : <SaidLine said={nothingConnected("messaging")} />}
        {s.fresh ? <Guide K={K} s={s} /> : null}
        {Q.mode === "step" ? (
          <Editor K={K} s={s} />
        ) : (
          <>
            <div className="o01sq-tabs">
              <TabList value={Q.tab} onChange={v => SEQ.pickTab(K, v)}>
                <Tab value="steps" label={`Steps ${s.steps.length}`} data-sq-tab="steps" />
                <Tab value="people" label={`People ${s.people}`} data-sq-tab="people" />
                <Tab value="results" label={`Results ${sends}`} data-sq-tab="results" />
              </TabList>
              <small>{SEQ.hours(s)}</small>
            </div>
            {Q.tab === "people" ? (
              <People K={K} s={s} />
            ) : Q.tab === "results" ? (
              <Results K={K} s={s} />
            ) : (
              <div className="o01sq-two">
                <Steps K={K} s={s} />
                <Settings K={K} s={s} />
              </div>
            )}
          </>
        )}
      </div>
    </Beside>
  );
}
