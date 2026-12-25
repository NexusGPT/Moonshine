/* The person beside the People table: where they stand in each need, their profile, what the CRM keeps of them, how to go on. */
import type { ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Token } from "@astryxdesign/core/Token";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Edge, Side, Walk } from "../../_kit/react/side.tsx";
import { isFromFile } from "../copy-ids.ts";
import { CopyAge, type CopyOf } from "../copying.tsx";
import { dayTime } from "../last-contact.ts";
import { Logo } from "../need-parts.tsx";
import { Clip, CvShort, Files, GetFull, Jobs, Part } from "../person/parts.tsx";
import { between, list, newest, plainText } from "../person/text.ts";
import { LeftCrm, Marks, NoContact, PersonMarks, Pill, Profile, StepPill } from "../table/cells.tsx";
import { APPBRAND, plural } from "../words.ts";
import { NOWRITE, addToCrm, addToSequence, openAdd, personOf } from "./actions.ts";
import { Photo, Points } from "./cells.tsx";
import { about, crmSaid } from "./columns.ts";
import { CP, LIST, byRecord } from "./copy.ts";
import {
  Q,
  best,
  data,
  furthest,
  furthestEver,
  idx,
  inCrm,
  inSequence,
  isReal,
  lastOf,
  longDay,
  mode,
  ms,
  msShut,
  noContact,
  openPlace,
  recordNo,
  sequencesOf,
  sourceOfRow,
  sources,
  steps,
  table
} from "./members.ts";
import { eventSaid, freeOn, stateTone } from "./said.ts";
import { at, beside, open, order, setWidth, walk } from "./state.ts";
import type { Id } from "../table/model.ts";
import type { CopyPerson, CopyRecord, Row } from "./types.ts";

/** the line whose person is open; one that left the list is still read from what the app holds */
export function openRow(K: App): Row | null {
  if (Q.open == null) return null;
  const place = openPlace();
  if (place != null) return K.P[place] ? { id: place, p: K.P[place] } : null;
  const id = String(Q.open),
    line = beside.record?.person ?? CP.byId.get(id);
  return { id, line, p: byRecord(K).get(id) };
}

/** the open needs, then the closed ones: a click opens the need */
function InNeeds({ K, p }: { K: App; p: Person }) {
  const X = data(K),
    now = ms(K, p);
  return (
    <Part title="In needs" said={now.length || "None yet"}>
      <List className="pp-needs">
        {[...now, ...msShut(K, p)].map(m => {
          const n = X.needs[m.n],
            closed = X.needClosed(n);
          return (
            <ListItem
              key={m.n}
              data-pp-need={m.n}
              startContent={<Logo K={K} n={n} size="sm" />}
              label={n.need}
              description={[n.client, n.clientTeam].filter(Boolean).join(" · ")}
              endContent={
                <span className="ms-ic" data-tip={m.at ? `Added ${dayTime(m.at)}` : null}>
                  {closed ? (
                    <Pill tone="mute" icon="circle-check" label={closed.text} />
                  ) : (
                    <StepPill v={steps()[m.s]} />
                  )}
                  {m.sc == null ? null : <Points of={m} size={30} />}
                </span>
              }
              onClick={() => {
                X.ui.open = m.n;
                X.open = n;
                X.save("ui");
                K.go("o01-need");
              }}
            />
          );
        })}
      </List>
    </Part>
  );
}

/** a few values as tokens, the others counted */
const Some = ({ xs, most }: { xs: string[]; most: number }) => (
  <span className="pp-toks">
    {xs.slice(0, most).map(x => (
      <Token key={x} size="sm" label={x} />
    ))}
    {xs.length > most ? (
      <small className="num" title={xs.slice(most).join(", ")}>
        +{xs.length - most}
      </small>
    ) : null}
  </span>
);

function Facts({ K, r, full }: { K: App; r: Row; full?: CopyPerson }) {
  const langs = full?.languageLevels?.map(l => l.name) ?? about.languages(r),
    skills = full?.skills ?? about.skills(r),
    facts: [name: string, value: ReactNode][] = [
      ["Experience", about.years(r)],
      ["Location", about.city(K, r)],
      ["Source", sources()[sourceOfRow(K, r)].label],
      ["Owner", about.owner(K, r)],
      ["Available", freeOn(r.line?.availability)],
      ["Languages", langs.length ? <Some key="languages" xs={langs} most={4} /> : null],
      ["Skills", skills.length ? <Some key="skills" xs={skills} most={8} /> : null]
    ];
  return (
    <Part title="Profile">
      <MetadataList columns="single" label={{ position: "start", width: 88 }}>
        {facts.map(([name, value]) =>
          value ? (
            <MetadataListItem key={name} label={name}>
              {value}
            </MetadataListItem>
          ) : null
        )}
      </MetadataList>
    </Part>
  );
}

/** the newest jobs and the diplomas of the full record */
function Past({ full, more }: { full: CopyPerson; more: () => void }) {
  const jobs = newest(full.positions).map(x => ({
      title: x.title || "Not stated",
      at: x.company,
      when: [between(x.from, x.to), x.location].filter(Boolean).join(" · ")
    })),
    diplomas = list(full.diplomas).map(d => ({ title: String(d) })),
    rest = jobs.length - 3;
  return (
    <>
      {jobs.length ? (
        <Part title="Experience" said={plural(jobs.length, "job")}>
          <Jobs xs={jobs.slice(0, 3)} />
          {rest > 0 ? <Button size="sm" variant="ghost" label={`${rest} more`} onClick={more} /> : null}
        </Part>
      ) : null}
      {diplomas.length ? (
        <Part title="Education">
          <Jobs xs={diplomas.slice(0, 3)} />
        </Part>
      ) : null}
    </>
  );
}

function History({ record }: { record: CopyRecord | null }) {
  const list = record?.history ?? [];
  return (
    <Part title="CRM history" said={record?.person ? list.length || "Nothing yet" : null}>
      {record?.fail ? <p className="z">{record.fail}</p> : null}
      {record?.loading ? <Skeleton height={44} /> : null}
      <ol className="pp-past">
        {list.slice(0, 12).map((h, i) => {
          const [said, end] = eventSaid(h),
            text = plainText(h.text)?.trim();
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: the history of a record has no id and keeps its order
            <li key={i}>
              <b>{said}</b>
              <small>{[longDay(h.at), end].filter(Boolean).join(" · ")}</small>
              {text && h.kind !== "proposal" ? <Clip text={text} lines={3} /> : null}
            </li>
          );
        })}
      </ol>
    </Part>
  );
}

/** what the CRM holds of a person of the copy: the record, the text of the CV, the files */
function Record({
  id,
  r,
  record,
  more,
  list
}: {
  id: string;
  r: Row;
  record: CopyRecord | null;
  more: () => void;
  list: CopyOf;
}) {
  return (
    <>
      <Part title="CRM record">
        {isFromFile(id) ? (
          <p className="z">Not in the CRM. This person came from a file.</p>
        ) : (
          <>
            <p>
              {r.line?.kind === "consultant" ? "Consultant" : "Candidate"} {recordNo(id)}
            </p>
            <CopyAge list={list} />
          </>
        )}
      </Part>
      <CvShort person={id} open={more} />
      <Files person={id} first={3} cvs={Number(record?.person?.cvs ?? 0)} />
    </>
  );
}

/** the last message and the CRM record of a person the app holds */
function Contact({ K, p }: { K: App; p: Person }) {
  const last = lastOf(K, p, furthestEver(K, p)),
    there = inCrm(K, p),
    { no, since } = crmSaid(K, p, isReal(K)),
    [sequence] = sequencesOf(p);
  return (
    <Part title="Contact">
      <List>
        <ListItem
          startContent={<Icon name={last.icon} />}
          label={last.said}
          description={
            [last.when, inSequence(K, p) && (sequence ? `in the sequence ${sequence.name}` : "in a sequence")]
              .filter(Boolean)
              .join(" · ") || null
          }
          endContent={
            noContact(K, p) || inSequence(K, p) ? null : (
              <Button
                size="sm"
                variant="secondary"
                label="Add to a sequence"
                data-pp-seq={idx(K, p)}
                onClick={() => addToSequence(K, [p])}
              />
            )
          }
        />
        <ListItem
          startContent={<Icon name="database" />}
          label={there ? `CRM record ${no}` : "Not in the CRM"}
          description={there ? since && `In the CRM since ${since}` : `Only in ${APPBRAND.name}`}
          endContent={
            there ? null : (
              <Button
                size="sm"
                variant="secondary"
                label="Add to the CRM"
                isDisabled={isReal(K) && !mode.copy}
                data-tip={isReal(K) && !mode.copy ? NOWRITE : undefined}
                data-pp-crm={idx(K, p)}
                onClick={() => addToCrm(K, [p])}
              />
            )
          }
        />
      </List>
    </Part>
  );
}

/** `way`: the list of another page the person was opened from; else the People table */
type Way = { ids: Id[]; walk: (by: number) => void; close: () => void; list: CopyOf };
export function PersonPanel({ K, r, way }: { K: App; r: Row; way?: Way }) {
  const { p, line } = r,
    name = about.name(r),
    copyId = p && !line ? null : String(r.id),
    record = copyId ? beside.record : null,
    full = record?.person,
    ids = way?.ids ?? order(),
    state = about.state(r),
    dnc = !!line?.doNotContact || (!!p && noContact(K, p)),
    score = p ? best(ms(K, p)) : null,
    /* a line of the copy joins the app when a need or its page asks for it */
    person = () => p ?? (copyId ? personOf(K, copyId, full) : null),
    whole = () => {
      const who = person();
      if (who) K.go("o01-person", `p=${idx(K, who)}`);
    };
  return (
    <Side
      className="pp-side"
      label={name}
      mark={<Photo K={K} r={r} size={40} />}
      title={name}
      sub={about.title(r) || p?.current}
      end={score?.sc == null ? null : <Points of={score} size={34} />}
      onClose={way?.close ?? (() => open(null))}
      bar={
        <>
          {dnc ? (
            <NoContact />
          ) : state ? (
            <Pill tone={stateTone(state)} icon="circle-dot" label={state} />
          ) : p && ms(K, p).length ? (
            <StepPill v={steps()[furthest(K, p)]} />
          ) : null}
          {dnc ? null : line ? <Marks of={full ?? line} /> : p ? <PersonMarks K={K} p={p} /> : null}
          {line?.removedAt ? <LeftCrm /> : null}
          <Profile of={name} href={line ? (full?.linkedin ?? line.linkedin) : p?.linkedin} />
          <Walk
            at={way ? ids.indexOf(r.id) : at(ids)}
            of={mode.copy && !way ? Math.max(ids.length, table().look().found) : ids.length}
            by={way?.walk ?? walk}
          >
            <Button
              size="sm"
              variant="ghost"
              isIconOnly
              label="Full profile"
              icon={<Icon name="maximize-2" />}
              onClick={whole}
            />
          </Walk>
        </>
      }
      footer={
        <>
          {way ? null : (
            <Button
              variant="secondary"
              label="Add to a need"
              icon={<Icon name="briefcase" />}
              data-pp-addone=""
              onClick={() => {
                const who = person();
                if (who) openAdd(K, [who]);
              }}
            />
          )}
          <Button variant="primary" label="Open the full profile" data-pp-full="" onClick={whole} />
        </>
      }
    >
      {way ? null : <Edge keep={setWidth} />}
      <div className="pp-body">
        <GetFull
          K={K}
          p={
            copyId
              ? { bo: { id: copyId }, linkedin: line?.linkedin ?? null, linkedinFrom: line?.linkedinFrom }
              : (p ?? { bo: { id: null }, linkedin: null, linkedinFrom: null })
          }
        />
        {p ? <InNeeds K={K} p={p} /> : null}
        <Facts K={K} r={r} full={full} />
        {full ? <Past full={full} more={whole} /> : null}
        {copyId ? (
          <>
            {isFromFile(copyId) ? null : <History record={record} />}
            <Record id={copyId} r={r} record={record} more={whole} list={way?.list ?? LIST} />
          </>
        ) : p ? (
          <Contact K={K} p={p} />
        ) : null}
      </div>
    </Side>
  );
}
