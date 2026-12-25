/* The page of one person in one need: who they are and where they stand, the full profile, and beside it their score, what happened, the
   messages, the CRM record and the notes. */
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import type { App, Person, ScreenView } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Head, Title } from "../../_kit/react/page.tsx";
import { webLink } from "../dom.ts";
import { Logo } from "../need-parts.tsx";
import { Why } from "../need/why.tsx";
import { data, idx, isReal, noContact, steps } from "../people/members.ts";
import { Notes } from "../person/tabs.tsx";
import { allNotes, placesOf } from "../person/talk.ts";
import { decode } from "../person/text.ts";
import type { Reason } from "../reason.ts";
import { O01NEED, O01NEEDPAGE as P } from "../screen-need.ts";
import { NoContact, NoLongerInCrm, Pill, StepPill } from "../table/cells.tsx";
import { APPBRAND, APPSERVICE, plural } from "../words.ts";
import { addToCrm, ask, changeStep, closed, crmWriter, inCrm, openSequences, saveReason } from "./actions.ts";
import { Crm, Events } from "./crm.tsx";
import { Messages } from "./messages.tsx";
import { Profile } from "./profile.tsx";
import { noAi } from "../ai-draft.ts";
import { Score } from "./score.tsx";
import { Sequences } from "./sequences.tsx";
import { S, type Tab as Part, around, enter, personOf, show, tab } from "./state.ts";
import { activityOf, talkOf } from "./talk.ts";
import "../person/person.css";
import "./profile.css";

type Of = { K: App; p: Person };

function Walk({ K, p }: Of) {
  const { at, of, before, after } = around(K, p);
  return (
    <span className="ms-end pf-walk">
      {S.next && at > -1 ? (
        <small data-pf-nx="" role="status">
          Next person: {at + 1} of {of}
        </small>
      ) : null}
      {[
        ["Previous person", "chevron-left", "K", -1, before] as const,
        ["Next person", "chevron-right", "J", 1, after] as const
      ].map(([label, icon, key, by, to]) => (
        <Button
          key={key}
          size="sm"
          variant="secondary"
          isIconOnly
          label={label}
          icon={<Icon name={icon} />}
          isDisabled={!to}
          data-tip={`${label}  ${key}`}
          data-pf-nav={by}
          onClick={() => show(K, to)}
        />
      ))}
    </span>
  );
}
function Top({ K, p }: Of) {
  const link = webLink(decode(p.linkedin)),
    facts = [
      decode(p.location),
      decode(p.positions?.[0]?.company),
      decode(p.education?.[0]?.school),
      p.years_total ? `${p.years_total} years of experience` : ""
    ].filter(Boolean);
  return (
    <Head
      title={
        <span className="pe-title">
          <Html html={K.av(p, 48)} />
          <span data-pf-who="">{decode(p.name)}</span>
        </span>
      }
      said={decode(p.headline)}
    >
      {p.open_to_work ? <Pill tone="good" icon="circle-check" label="Open to work" /> : null}
      {noContact(K, p) ? <NoContact /> : null}
      <NoLongerInCrm p={p} />
      <span className="pe-facts">
        {facts.join(" · ") || "Location not stated"}
        {link ? (
          <>
            {" · "}
            <a href={link} target="_blank" rel="noopener">
              {APPSERVICE.searchHead} profile <Icon name="external-link" size={12} />
            </a>
          </>
        ) : null}
        {" · "}
        <a href={`?view=o01-person&p=${idx(K, p)}`} data-go="o01-person" data-arg={`p=${idx(K, p)}`}>
          All needs and notes
        </a>
      </span>
      <Walk K={K} p={p} />
    </Head>
  );
}

function Status({ K, p }: Of) {
  const skip = P.skipped(p),
    now = skip ? "Skipped" : steps()[P.stepOf(p)],
    shut = data(K).needClosed(data(K).open);
  if (shut)
    return (
      <span data-tip={`${shut.text}: this need is closed`}>
        <StepPill v={now} />
      </span>
    );
  return (
    <DropdownMenu
      alignment="start"
      button={{
        size: "sm",
        variant: "secondary",
        label: `${now}: change the status in this need`,
        children: <StepPill v={now} />,
        "data-pf-menu": ""
      }}
      items={[...steps(), "Skipped"].map((v, i) => ({
        label: <span data-pf-set={i < steps().length ? i : -1}>{v}</span>,
        icon: <Icon name={P.SIC[i] ?? "minus"} />,
        endContent: v === now ? <Icon name="check" /> : undefined,
        onClick: () => {
          if (v !== now) changeStep(K, p, i < steps().length ? i : -1);
        }
      }))}
    />
  );
}

/** where they stand in the need and what can be done with them */
function Bar({ K, p }: Of) {
  const [, draw] = useState<Reason>(),
    X = data(K),
    skip = P.skipped(p),
    shut = closed(K),
    record = inCrm(K, p),
    crm = crmWriter(K),
    { sequence: name } = talkOf(K, p),
    others = placesOf(K, p).filter(m => m.n !== X.open.i);
  if (S.ask)
    return (
      /* the page's own keys are not heard from a text box; the list of the line closes first */
      <fieldset
        className="pf-ask"
        aria-label={S.ask.kind === "yes" ? "Why select them" : "Why skip them"}
        data-pf-rs=""
        onKeyDown={e => {
          if (e.key !== "Escape" || e.defaultPrevented) return;
          e.preventDefault();
          e.stopPropagation();
          ask(K, null);
        }}
      >
        <Why
          key={`${idx(K, p)}${S.ask.kind}`}
          K={K}
          p={p}
          ask={S.ask}
          onChange={r => {
            if (S.ask) S.ask.reason = r;
            draw(r);
          }}
          onCancel={() => ask(K, null)}
          onSave={() => saveReason(K, p)}
        />
      </fieldset>
    );
  return (
    <div className="pf-do">
      <Status K={K} p={p} />
      {skip || P.stepOf(p) >= 1 ? null : (
        <Button
          size="sm"
          variant="primary"
          label="Select"
          icon={<Icon name="bookmark" />}
          data-tip="Select  S"
          isDisabled={shut}
          data-pf-select=""
          onClick={() => ask(K, "yes")}
        />
      )}
      {skip ? (
        <>
          {skip.reason ? <small>{skip.reason}</small> : null}
          <Button
            size="sm"
            variant="secondary"
            label="Undo skip"
            icon={<Icon name="undo-2" />}
            isDisabled={shut}
            onClick={() => P.takeBackSkip(idx(K, p))}
          />
        </>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          label="Skip"
          icon={<Icon name="minus" />}
          data-tip="Skip  X"
          isDisabled={shut}
          data-pf-skip=""
          onClick={() => ask(K, "no")}
        />
      )}
      {noContact(K, p) ? null : (
        <Button
          size="sm"
          variant="secondary"
          label={name ? `In the sequence ${name}` : "Add to a sequence"}
          icon={<Icon name="workflow" />}
          isDisabled={shut}
          data-pf-seq=""
          onClick={() => openSequences(K, true)}
        />
      )}
      <Button
        size="sm"
        variant="secondary"
        label={record ? "CRM record" : "Add to the CRM"}
        icon={<Icon name="database" />}
        isDisabled={!record && !crm.on}
        isLoading={!record && crm.busy}
        data-tip={record || crm.on ? undefined : crm.why}
        data-pf-crm=""
        onClick={() => (record ? tab(K, "crm") : addToCrm(K, p))}
      />
      {others.length ? (
        <span className="ms-end pf-also">
          <small>Also in</small>
          {others.slice(0, 3).map(m => {
            const n = X.needs[m.n],
              end = X.needClosed(n);
            return (
              <Press
                key={m.n}
                label={`Open ${n.need}, ${n.client}`}
                className="pf-need"
                data-tip={`${n.need}, ${n.client}: ${end ? end.text : steps()[m.s]}`}
                data-pf-need={m.n}
                onClick={() => O01NEED.open(m.n)}
              >
                <Logo K={K} n={n} size="xs" />
                <span>{n.need}</span>
                {m.sc == null ? null : <b className="num">{m.sc}</b>}
              </Press>
            );
          })}
          {others.length > 3 ? <small>and {others.length - 3} more</small> : null}
        </span>
      ) : null}
    </div>
  );
}

/** whether a must-have speaks against them, in a few words */
function musts(K: App, p: Person): [words: string, icon: string, tone: string] | null {
  const { model } = data(K),
    all = model.musts.map(c => model.read(p, c)),
    open = all.filter(r => r.pending || r.status !== "met").length;
  if (!all.length) return null;
  if (all.some(r => !r.pending && r.status === "not_met" && r.sure >= 0.8))
    return ["A no on a must-have", "x", "pf-no"];
  if (open) return [`${plural(open, "must-have")} to check`, "circle-help", "w"];
  return [`Passes the ${plural(all.length, "must-have")}`, "check", ""];
}
function Stands({ K, p }: Of) {
  const X = data(K),
    score = X.scoreOf(p),
    { at, of } = around(K, p),
    place = at < 0 ? "" : `${at + 1} of ${of} in this need`,
    gate = score == null ? null : musts(K, p);
  return (
    <Press label="How the score is made" className="pf-sc" data-pf-score="" onClick={() => tab(K, "score")}>
      {score == null ? null : <Html html={X.ringOf(p, 52)} />}
      <span>
        <b>
          {score == null
            ? noAi()
              ? "No score: no AI is connected"
              : "No score yet"
            : place
              ? `Rank ${place}`
              : "Out of the ranking: skipped"}
        </b>
        {gate ? (
          <small className={`ms-ic ${gate[2]}`}>
            <Icon name={gate[1]} size={12} />
            {gate[0]}
          </small>
        ) : score == null && place ? (
          <small>{place}</small>
        ) : null}
      </span>
    </Press>
  );
}

function Activity({ K, p }: Of) {
  const xs = activityOf(K, p);
  return xs.length ? (
    <section>
      <Title said={isReal(K) ? xs.length : "sample"}>Activity in this need</Title>
      <Events xs={xs} />
    </section>
  ) : (
    <EmptyState
      isCompact
      headingLevel={2}
      icon={<Icon name="history" size={20} />}
      title="No activity yet in this need"
      description="A status, a sequence or a message you make here shows in this list."
    />
  );
}
function Side({ K, p }: Of) {
  const tabs: [id: Part, label: string, n?: number][] = [
    ["score", "Score"],
    ["activity", "Activity"],
    ["messages", "Messages", talkOf(K, p).said.length],
    ["crm", "CRM"],
    ["notes", "Notes", allNotes(K, p).length]
  ];
  return (
    <aside className="pf-side">
      <Stands K={K} p={p} />
      <TabList
        role="tablist"
        size="sm"
        value={S.tab}
        onChange={to => {
          const at = tabs.find(([id]) => id === to);
          if (at) tab(K, at[0]);
        }}
        hasDivider
        aria-label="What is known in this need"
      >
        {tabs.map(([id, label, n]) => (
          <Tab key={id} value={id} label={n ? `${label} ${n}` : label} panelId="pf-pane" data-pf-tab={id} />
        ))}
      </TabList>
      <div className="pf-pane" id="pf-pane" role="tabpanel" data-pf-pane="" key={`${S.tab}${idx(K, p)}`}>
        {S.tab === "activity" ? (
          <Activity K={K} p={p} />
        ) : S.tab === "messages" ? (
          <Messages K={K} p={p} />
        ) : S.tab === "crm" ? (
          <Crm K={K} p={p} />
        ) : S.tab === "notes" ? (
          <Notes K={K} p={p} />
        ) : (
          <Score K={K} p={p} />
        )}
      </div>
    </aside>
  );
}

const Nobody = ({ K }: { K: App }) => {
  const open = !!data(K).open;
  return (
    <div className="ms-screen">
      <EmptyState
        headingLevel={2}
        data-pf-empty=""
        icon={<Icon name="user-round-search" size={22} />}
        title={open ? "No person in this need yet" : "No need yet"}
        description={
          open
            ? `Run a search of this need, or add people ${APPBRAND.name} already has.`
            : "Create a need, then search for people."
        }
        actions={
          <Button
            variant="primary"
            label={open ? "Open the need" : "New need"}
            data-go={open ? "o01-need" : "o01-newneed"}
          />
        }
      />
    </div>
  );
};

const PersonInNeed: ScreenView = ({ K, state }) => {
  const p = personOf(K),
    page = useRef<HTMLDivElement>(null);
  if (p) enter(K, state, p);
  /* another person starts at the top; "Next person" is said until the next draw */
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new person is what starts it
  useLayoutEffect(() => {
    if (!S.pick) page.current?.closest(".scr")?.scrollTo(0, 0);
  }, [p]);
  useLayoutEffect(() => {
    S.next = false;
  });
  if (!p) return <Nobody K={K} />;
  return (
    <div className="ms-screen pf" ref={page}>
      <Top K={K} p={p} />
      <div className="ms-page pf-page">
        <Bar K={K} p={p} />
        <Profile K={K} p={p} />
        <Side K={K} p={p} />
      </div>
      {S.sheet ? <Sequences K={K} p={p} /> : null}
    </div>
  );
};

export default PersonInNeed;
