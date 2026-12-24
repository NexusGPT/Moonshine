/* The page New search: one sentence in the box, or a start from something else; beside it the need it is for and the searches it already has. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { TextArea } from "@astryxdesign/core/TextArea";
import type { App, Need, ScreenView } from "../../../../src/screen-types.ts";
import { Faces, Icon, Press } from "../../_kit/react/kit.tsx";
import { Head, Title, plus } from "../../_kit/react/page.tsx";
import { Logo } from "../need-parts.tsx";
import { O01SNAME } from "../data.ts";
import { O01NEEDSRCH } from "../screen-need.ts";
import { Pill } from "../table/cells.tsx";
import { APPBRAND } from "../words.ts";
import { Box } from "./box.tsx";
import { CW, cwConfirm, cwPropose, cwSentence } from "./crit.ts";
import { startFrom } from "./pieces.ts";
import { ReadBox, Reading } from "./read-box.tsx";
import { run } from "./run.ts";
import { DR, M, TRY, WAYS, data, fmt } from "./state.ts";
import { arrive, enter } from "./visit.ts";
import { WayWindow } from "./ways.tsx";
import "./search.css";

/** what the people a search finds are scored by, or one sentence that says it */
function ScoredBy({ K }: { K: App }) {
  const X = data(K),
    S = CW.search,
    { crit } = X.model,
    ok = X.critOK(),
    redraw = K.redraw,
    close = () => {
      Object.assign(S, { open: false, st: "edit", props: [] });
      redraw();
    };
  if (S.open)
    return (
      <section data-s-cwwr="">
        <Title
          said="Who should score highest? Say it in one sentence."
          end={
            <IconButton
              size="sm"
              variant="ghost"
              label="Close"
              tooltip="Close"
              icon={<Icon name="x" />}
              data-s-cwx="search"
              onClick={close}
            />
          }
        >
          Write the assessment criteria
        </Title>
        <TextArea
          label="The criterion, in your words"
          isLabelHidden
          rows={2}
          value={S.text}
          description="Started from your search sentence, which stays as it is in the box. You check it before it scores anybody."
          data-s-cwq=""
          onChange={v => {
            Object.assign(S, { text: v, st: "edit", props: [] });
            redraw();
          }}
        />
        <div className="sch-bar">
          {S.st === "proposed" ? (
            <>
              {S.props.map(p => (
                <b key={p.name} title={p.source}>
                  {p.name} <span className="num">{Math.round(100 / (X.model.scored.length + 1))}%</span>
                </b>
              ))}
              <Button size="sm" variant="ghost" label="Edit on the Criteria screen" data-go="o01-criteria" />
              <Button
                size="sm"
                variant="secondary"
                label="Confirm the criterion"
                icon={<Icon name="check" />}
                data-s-cwok="search"
                onClick={() => {
                  const n = cwConfirm(X, "search");
                  if (n)
                    K.toast(
                      `${n} assessment ${n === 1 ? "criterion is" : "criteria are"} confirmed. The AI now reads the people of this need.`
                    );
                  redraw();
                }}
              />
            </>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              label="Add as a criterion"
              data-s-cwgo="search"
              onClick={() => cwPropose("search", S.text, redraw)}
            />
          )}
        </div>
      </section>
    );
  return (
    <div className="sch-toks" data-s-crit="">
      <small>Scored by</small>
      {ok ? (
        <>
          {crit.map(c => (
            <span key={c.id} data-tip={c.def || c.name}>
              <Pill
                tone={c.must ? "ink" : "mute"}
                icon={c.must ? "shield-check" : "circle-dot"}
                label={c.must ? c.name : `${c.name} ${X.model.S.w[c.id] || 0}%`}
              />
            </span>
          ))}
          {X.okDate(ok) ? <small data-s-critok="">Confirmed on {X.okDate(ok)}</small> : null}
          <IconButton
            size="sm"
            variant="ghost"
            label="Edit the assessment criteria"
            tooltip="Edit the assessment criteria"
            icon={<Icon name="pencil" />}
            data-go="o01-criteria"
          />
        </>
      ) : (
        <>
          <Button
            size="sm"
            variant="secondary"
            label="Assessment criteria"
            icon={<Icon name="plus" />}
            data-s-cwopen=""
            onClick={() => {
              Object.assign(S, { open: true, st: "edit", text: cwSentence(M.q), props: [] });
              redraw();
            }}
          />
          <small data-s-critok="">Not confirmed</small>
        </>
      )}
    </div>
  );
}

function StartFrom({ K }: { K: App }) {
  return (
    <>
      <section>
        <Title>Or start from</Title>
        <div className="sch-ways">
          {WAYS.map(([id, label, icon, says]) => (
            <Press key={id} label={label} data-s-way={id} onClick={() => K.setState(id)}>
              <Icon name={icon} size={18} />
              <b>{label}</b>
              <small>{says}</small>
            </Press>
          ))}
        </div>
      </section>
      <section>
        <Title>Sentences to try</Title>
        <ul className="sch-try">
          {TRY.map(t => (
            <li key={t}>
              <Press
                label={t}
                data-s-try=""
                onClick={() => {
                  startFrom(t);
                  if (K.state() === "loaded") K.redraw();
                  else K.setState("loaded");
                  document.querySelector<HTMLElement>("#view [data-s-q]")?.focus();
                }}
              >
                <Icon name="corner-down-right" />
                {t}
              </Press>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Settings({ K, n }: { K: App; n: Need }) {
  const X = data(K),
    notes = Array.isArray(n.notes) ? n.notes.length : 0,
    none = "Not stated";
  return (
    <section>
      <Title
        said={X.real ? null : `Filled by ${APPBRAND.name}`}
        end={
          X.real ? null : (
            <Button
              size="sm"
              variant="ghost"
              label="Undo"
              data-s-undo=""
              onClick={() =>
                K.toast(
                  `Sample: the need settings are read from the need. Nothing was changed by ${APPBRAND.name} to undo.`
                )
              }
            />
          )
        }
      >
        Need settings
      </Title>
      <MetadataList columns="single" label={{ position: "start", width: 112 }}>
        <MetadataListItem label="Client">
          {n.client ? (
            <span className="sch-toks">
              <Logo K={K} n={n} size="xs" />
              {n.client}
            </span>
          ) : (
            none
          )}
        </MetadataListItem>
        <MetadataListItem label="Team of the client">{n.clientTeam || none}</MetadataListItem>
        <MetadataListItem label="Members">{n.own?.length ? <Faces who={n.own} size={20} /> : none}</MetadataListItem>
        <MetadataListItem label="CRM record">
          {!X.real || n.bo?.id ? `Linked${n.bo?.reference ? ` · ${n.bo.reference}` : ""}` : "Not linked to the CRM"}
        </MetadataListItem>
        <MetadataListItem label="Closes">{n.closes || "No date"}</MetadataListItem>
        <MetadataListItem label="Visible to">{n.team ? `${n.team} team` : none}</MetadataListItem>
        <MetadataListItem label="Intake notes">
          {!X.real || notes ? (
            <Press className="ms-lnk" label="Intake notes" data-go="o01-need" data-arg="tab=notes">
              {X.real ? plus(notes, "note") : "1 note, 1 December"}
            </Press>
          ) : (
            "No note yet"
          )}
        </MetadataListItem>
      </MetadataList>
    </section>
  );
}

function Earlier({ K, n }: { K: App; n: Need }) {
  const X = data(K),
    list = O01NEEDSRCH.of(n);
  return (
    <section>
      <Title said={list.length}>Searches of this need</Title>
      {list.length ? (
        <List hasDividers>
          {list.map(s => {
            const at = X.searches.indexOf(s),
              own = s.way === "sentence" && !s.named ? String(s.text || "").trim() : "",
              people = O01NEEDSRCH.people(n, s);
            return (
              <ListItem
                key={at}
                startContent={<Icon name={s.ic || "search"} size={16} />}
                label={<span data-s-sname="">{own || String(O01SNAME(s) || "Search")}</span>}
                description={[own && own !== s.name ? "From a sentence" : "", s.sched].filter(Boolean).join(" · ")}
                endContent={
                  <small className="num">
                    {fmt(people)} {people === 1 ? "person" : "people"}
                  </small>
                }
                onClick={() => K.go("o01-searches", null, `state=one${at < 0 ? "" : `&s=${at}`}`)}
              />
            );
          })}
        </List>
      ) : (
        <EmptyState isCompact title="No search yet" description="Describe who you look for, then Run search." />
      )}
    </section>
  );
}

const NewSearch: ScreenView = ({ K, state }) => {
  useState(() => {
    arrive(K);
    /* another page asked for the reading to start as this one opens */
    if (DR.run) setTimeout(() => run(K));
    DR.run = false;
  });
  enter(K, state);
  const X = data(K),
    n = X.sgFor || X.open,
    file = state === "file",
    read = file ? null : M.read;
  if (!n)
    return (
      <div className="ms-screen">
        <Head title="Who do you look for?" />
        <div className="ms-page">
          <EmptyState
            icon={<Icon name="briefcase" size={22} />}
            title="No need yet"
            description="A search belongs to a need: create one from a CRM request."
            actions={
              <Button variant="primary" label="Create a need" icon={<Icon name="plus" />} data-go="o01-newneed" />
            }
          />
        </div>
      </div>
    );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: one key for the whole page, windows included
    <div
      className="ms-screen sch"
      onKeyDown={e => {
        if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
        e.preventDefault();
        e.stopPropagation();
        run(K);
      }}
    >
      <Head title="Who do you look for?" said={`${n.need}${n.client ? `, ${n.client}` : ""}`}>
        {K.arg("from") === "need" ? (
          <Button
            size="sm"
            variant="secondary"
            label="Back to the need"
            icon={<Icon name="minimize-2" />}
            data-tip="Back to the need's Searches tab"
            data-nsx-back=""
          />
        ) : null}
      </Head>
      <div className="ms-page sch-page">
        <div className="sch-main">
          {M.reading ? (
            <Reading />
          ) : read ? (
            <ReadBox
              K={K}
              R={read}
              change={() => {
                M.read = null;
                K.redraw();
                document.querySelector<HTMLElement>("#view [data-s-q]")?.focus();
              }}
            />
          ) : (
            <Box K={K} state={state} />
          )}
          {file ? null : <ScoredBy K={K} />}
          {read ? (
            <section data-s-people="">
              <Title>People</Title>
              <small>The results come here, on this screen, when the search runs.</small>
            </section>
          ) : (
            <StartFrom K={K} />
          )}
        </div>
        <aside className="sch-side">
          <Settings K={K} n={n} />
          <Earlier K={K} n={n} />
        </aside>
      </div>
      <WayWindow K={K} state={state} />
    </div>
  );
};
export default NewSearch;
