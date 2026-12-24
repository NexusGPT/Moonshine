/* New sequence: a ready one, a copy of one of the team's, or a blank start, with its steps and what it is for beside it. */
import type { ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { SelectableCardGroup } from "@astryxdesign/core/SelectableCardGroup";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { O01X } from "../data.ts";
import { SEQ } from "../screen-sequences.ts";
import type { Step } from "./ready.ts";
import { Chain, forWhom, length, Outline } from "./parts.tsx";

type Start = { id: string; name: string; text: string; steps: Step[]; replied: ReactNode };

const Card = ({ of }: { of: Start }) => (
  <SelectableCard label={of.name} value={of.id} className="o01sq-start" data-sq-pick={of.id}>
    <b>{of.name}</b>
    <small>{of.text}</small>
    <Chain steps={of.steps} />
    <small className="num">
      {length(of)}
      <span>{of.replied}</span>
    </small>
  </SelectableCard>
);

function ForNeed({ K }: { K: App }) {
  const needs = SEQ.openNeeds(K);
  return (
    <Selector
      label="For the need"
      hasSearch={needs.length > 10}
      value={String(SEQ.Q.needFor)}
      onChange={v => SEQ.setNew(K, { needFor: Number(v) })}
      options={[
        ...needs.map(n => ({ value: String(n.i), label: `${n.need} · ${n.client}` })),
        { value: "-1", label: "No client: a pool of consultants" }
      ]}
      data-sq-needfor=""
    />
  );
}

export function NewSequence({ K }: { K: App }) {
  const { Q } = SEQ,
    blank = Q.way === "blank",
    yours = Q.seqs || [],
    starts: Start[] =
      Q.way === "ready"
        ? SEQ.READY.map(r => ({
            ...r,
            text: r.best,
            /* a figure of the sample: a real installation has no past of its own yet */
            replied: O01X?.real ? null : `${r.rate}% replied`
          }))
        : yours.map(s => ({
            ...s,
            text: forWhom(K, s),
            replied: s.people ? `${SEQ.rate(s)}% replied` : "Not started"
          })),
    picked = blank ? undefined : starts.find(x => x.id === Q.pick),
    kinds = SEQ.kinds(0),
    close = () => SEQ.back(K);
  return (
    <Window
      title="New sequence"
      width={1040}
      onClose={close}
      className="o01sq-nw"
      footer={
        <>
          <small>Next: you check each step, then you add people. Nothing is sent.</small>
          <span className="ms-end">
            <Button variant="secondary" label="Cancel" onClick={close} />
            <Button
              variant="primary"
              label={blank ? "Create the sequence" : "Use this sequence"}
              endContent={<Icon name="arrow-right" />}
              isDisabled={!blank && !picked}
              data-sq-use=""
              onClick={() => SEQ.use(K)}
            />
          </span>
        </>
      }
    >
      <div className="o01sq-ways" data-sq-newbox="">
        <SegmentedControl label="Start from" value={Q.way} onChange={w => SEQ.pickWay(K, w)}>
          <SegmentedControlItem value="ready" label={`Ready ones ${SEQ.READY.length}`} data-sq-way="ready" />
          <SegmentedControlItem value="copy" label={`Copy yours ${yours.length}`} data-sq-way="copy" />
          <SegmentedControlItem value="blank" label="Blank" data-sq-way="blank" />
        </SegmentedControl>
      </div>
      <div className={`o01sq-nb ${blank ? "one" : ""}`}>
        {blank ? null : (
          <SelectableCardGroup
            label="Sequence to start from"
            isLabelHidden
            controlClassName="o01sq-starts"
            value={picked?.id ?? null}
            onChange={pick => SEQ.setNew(K, { pick })}
          >
            {starts.map(x => (
              <Card key={x.id} of={x} />
            ))}
          </SelectableCardGroup>
        )}
        <aside>
          {blank ? (
            <>
              <small>One first step. You add the next ones in the editor.</small>
              <TextInput
                label="Name"
                placeholder="For example: Planners, first touch"
                value={Q.name}
                onChange={name => SEQ.setNew(K, { name })}
                data-sq-bname=""
              />
              <ForNeed K={K} />
              {kinds.length > 1 ? (
                <Selector
                  label="First step"
                  value={Q.channel}
                  onChange={channel => SEQ.setNew(K, { channel })}
                  options={kinds.map(k => ({ value: k, label: SEQ.CH[k].l }))}
                  data-sq-bch=""
                />
              ) : (
                <small>
                  <b>First step</b> {SEQ.CH[kinds[0]].l}
                </small>
              )}
            </>
          ) : picked ? (
            <>
              <Title said={`over ${SEQ.dayAt(picked)} days, stops on a reply`}>{picked.name}</Title>
              <Outline of={{ steps: SEQ.texts(picked.steps) }} />
              <ForNeed K={K} />
              <div className="o01sq-does">
                <small>Language of the texts</small>
                <SegmentedControl
                  size="sm"
                  label="Language of the texts"
                  value={Q.lang}
                  onChange={lang => SEQ.setNew(K, { lang })}
                >
                  {["FR", "NL", "EN"].map(l => (
                    <SegmentedControlItem key={l} value={l} label={l} data-sq-nlang={l} />
                  ))}
                </SegmentedControl>
              </div>
            </>
          ) : (
            <EmptyState
              isCompact
              headingLevel={3}
              title="Pick a sequence"
              description="Its steps and their messages show here"
            />
          )}
        </aside>
      </div>
    </Window>
  );
}
