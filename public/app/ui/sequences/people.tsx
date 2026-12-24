/* The people of a sequence, each with where they stand, the panel of one of them, and what the job recorded. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { IconButton } from "@astryxdesign/core/IconButton";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Face, Html, Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Side } from "../../_kit/react/side.tsx";
import { notReady } from "../not-connected.ts";
import { SEQ } from "../screen-sequences.ts";
import { recordSaid, recordsLine } from "./said.ts";
import type { Seq, Where } from "./types.ts";
import { Channel, Line, Pill, Rich } from "./parts.tsx";

type Of = { K: App; s: Seq };

const Who = ({ K, p }: { K: App; p: Person }) => {
  const { title, company } = SEQ.pos(p);
  return (
    <span className="ms-who">
      <Html html={K.av(p, 30)} />
      <span>
        <Button variant="ghost" className="ms-open" label={p.short} />
        <small>{[title || p.current, company].filter(Boolean).join(" · ")}</small>
      </span>
    </span>
  );
};
const Owner = ({ K, s, p }: Of & { p: Person }) => {
  const who = SEQ.ownerOf(K, s, p);
  return who ? <Face who={who} size={24} /> : null;
};
const Nobody = ({ title, text }: { title: string; text: string }) => (
  /* the way on, Add people, is the main button of the top bar */
  <EmptyState headingLevel={2} icon={<Icon name="users" size={22} />} title={title} description={text} />
);

/** the steps as small marks: those done, the one the person stands at, those to come */
const Dots = ({ s, w }: { s: Seq; w: Where }) => (
  <span className="o01sq-dots">
    {s.steps.map((x, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: a step is known by its place
      <i key={i} className={i < w.done ? "done" : i === w.at && !SEQ.stopped(w) ? "now" : ""}>
        <Channel ch={x.ch} size={12} />
      </i>
    ))}
  </span>
);

export function PersonPanel({ K, s, p }: Of & { p: Person }) {
  const w = SEQ.where(K, s, p),
    run = SEQ.runOf(K, s, p),
    over = SEQ.stopped(w);
  return (
    <Side
      label={p.short}
      mark={<Html html={K.av(p, 36)} />}
      title={p.short}
      sub={p.current || ""}
      end={
        <IconButton
          variant="ghost"
          label="Open the full profile"
          tooltip="Open the full profile"
          icon={<Icon name="maximize-2" size={15} />}
          data-go="o01-person"
          data-arg={`p=${K.idx(p)}`}
        />
      }
      onClose={() => SEQ.pickPerson(K, K.idx(p))}
      footer={
        <>
          <Button
            variant="secondary"
            label="Stop for this person"
            icon={<Icon name="circle-pause" />}
            isDisabled={over}
            data-sq-stopp=""
            onClick={() => SEQ.stop(K, p)}
          />
          <Button variant="secondary" label="Conversation" icon={<Icon name="inbox" />} data-go="o01-inbox" />
        </>
      }
    >
      <div className="o01sq-does">
        <Pill of={w} />
        <small>
          <Icon name="map-pin" /> {K.city(p)}
        </small>
      </div>
      <section>
        <Title>In this sequence</Title>
        <Line
          steps={s.steps}
          say={(x, i) => ({
            title: `Step ${i + 1} · ${SEQ.CH[x.ch].l}`,
            text: SEQ.planned(s, w, i) || SEQ.sentAt(run?.steps?.[i]),
            done: i < w.done,
            now: i === w.at && !over
          })}
        />
      </section>
      {w.next && w.day ? (
        <section>
          <Title>What goes next</Title>
          <div className="o01sq-bubble">
            <Rich text={s.steps[w.at].b} values={SEQ.valuesFor(K, s, p)} />
          </div>
          <small className="o01sq-dry">
            <b>Not sent: dry run.</b> Would go from your {SEQ.account(SEQ.CH[s.steps[w.at].ch].from).name},{" "}
            {SEQ.clock(w.next)}
          </small>
        </section>
      ) : null}
    </Side>
  );
}

export function People({ K, s }: Of) {
  const [typed, setTyped] = useState(""),
    { Q } = SEQ,
    q = typed.trim().toLowerCase(),
    all = SEQ.people(K, s).map(p => ({ p, w: SEQ.where(K, s, p) })),
    rows = all.filter(
      ({ p, w }) => SEQ.FILTERS[Q.filter](w) && (!q || `${p.short} ${p.current || ""}`.toLowerCase().includes(q))
    ),
    open = K.P[Q.person];
  if (!all.length)
    return s.people ? (
      <Nobody
        title={`${s.people} people in this sequence`}
        text="Their list is drawn on the first sequence of the need."
      />
    ) : (
      <Nobody
        title="No one in this sequence yet"
        text={`Add the selected people of the need.${SEQ.dryRuns() ? " Nothing is sent: dry run." : ""}`}
      />
    );
  const filters: { [k: string]: string } = {
    all: "All",
    due: SEQ.overview(K).dueName,
    wait: "Waiting",
    stop: "Stopped"
  };
  return (
    <section>
      <div className="ms-bar o01sq-tools">
        <SegmentedControl label="Which people" value={Q.filter} onChange={v => SEQ.pickFilter(K, v)}>
          {Object.entries(filters).map(([k, label]) => (
            <SegmentedControlItem
              key={k}
              value={k}
              label={`${label} ${all.filter(x => SEQ.FILTERS[k](x.w)).length}`}
              data-sq-flt={k}
            />
          ))}
        </SegmentedControl>
        <div className="o01sq-find ms-end">
          <TextInput
            label="Search the people"
            isLabelHidden
            placeholder="Find a person"
            startIcon={<Icon name="search" />}
            hasClear
            value={typed}
            onChange={setTyped}
            data-sq-find=""
          />
        </div>
      </div>
      <table className="ms-table o01sq-people">
        <thead>
          <tr>
            <th>Person</th>
            <th className="c-at">Where in the sequence</th>
            <th>Status</th>
            <th className="c-next">Next send</th>
            <th className="c-own">Owner</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ p, w }) => (
            <tr
              key={p.id ?? p.short}
              className={open === p ? "on" : ""}
              data-open=""
              data-sq-pp={String(K.idx(p))}
              onClick={() => SEQ.pickPerson(K, K.idx(p))}
            >
              <td>
                <Who K={K} p={p} />
              </td>
              <td className="c-at">
                <Dots s={s} w={w} />
                <small>
                  Step {w.at + 1} of {s.steps.length} · {SEQ.CH[s.steps[w.at].ch].s}
                </small>
              </td>
              <td>
                <Pill of={w} />
              </td>
              <td className={`num c-next ${w.next ? "" : "z"}`}>{w.next || "None"}</td>
              <td className="c-own">
                <Owner K={K} s={s} p={p} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length ? null : (
        <EmptyState
          isCompact
          headingLevel={2}
          title="Nobody here"
          description={q ? `No person here matches “${typed.trim()}”.` : "Nobody of this sequence stands here now."}
        />
      )}
    </section>
  );
}

export function Results({ K, s }: Of) {
  const rows = SEQ.records(K, s);
  if (!rows.length)
    return (
      <Nobody
        title={notReady("messaging") ? "Nothing sent yet" : "No step sent yet"}
        text={`Add people: each step is recorded here per person.${SEQ.dryRuns() ? " Nothing is sent: dry run." : ""}`}
      />
    );
  return (
    <section>
      <Title said={s.steps.map((_, i) => `step ${i + 1}: ${rows.filter(y => y.i === i).length}`).join(" · ")}>
        {recordsLine(rows.map(y => y.r))}
      </Title>
      <table className="ms-table o01sq-people">
        <thead>
          <tr>
            <th>Person</th>
            <th className="c-at">Step</th>
            <th>Status</th>
            <th className="c-next">When</th>
            <th className="c-own">Owner</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ p, i, r }) => {
            const ch = r.ch || s.steps[i].ch;
            return (
              <tr key={`${p.id} ${i}`} data-sq-rr={String(K.idx(p))}>
                <td>
                  <Who K={K} p={p} />
                </td>
                <td className="c-at">
                  <Channel ch={ch} />
                  <small>
                    Step {i + 1} · {SEQ.CH[ch].s}
                  </small>
                </td>
                <td>
                  <Pill of={recordSaid(r)} />
                </td>
                <td className="num c-next">
                  {r.at || ""}
                  <small>
                    {r.on ? new Date(r.on).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}
                  </small>
                </td>
                <td className="c-own">
                  <Owner K={K} s={s} p={p} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
