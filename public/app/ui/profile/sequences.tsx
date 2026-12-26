/* The window that puts the person into a sequence: which one, and its first message. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { O01SEQ } from "../screen-sequences.ts";
import { addTo, openSequences, sequenceOf } from "./actions.ts";
import { Letter } from "./messages.tsx";

export function Sequences({ K, p }: { K: App; p: Person }) {
  const all = O01SEQ.open([p.id]),
    now = sequenceOf(p),
    [id, setId] = useState(all[0]?.id),
    one = all.find(s => s.id === id) ?? all[0],
    letter = one && O01SEQ.first(one.id, p),
    first = K.first(p),
    shut = () => openSequences(K, false);
  return (
    <Window
      title={`Add ${first} to a sequence`}
      sub={now ? `Now in ${now}` : undefined}
      width={560}
      onClose={shut}
      footer={
        <>
          <small>A reply stops the sequence.</small>
          <span className="ms-end">
            <Button variant="secondary" label="Cancel" data-pf-shut="" onClick={shut} />
            <Button
              variant="primary"
              label="Add"
              isDisabled={!one}
              data-pf-sqok=""
              onClick={() => one && addTo(K, p, one)}
            />
          </span>
        </>
      }
    >
      {one ? (
        <div className="pf-sheet">
          <RadioList label="Sequence" value={one.id} onChange={setId}>
            {all.map(s => (
              <RadioListItem
                key={s.id}
                value={s.id}
                label={s.name}
                description={`${s.state}, ${s.steps}`}
                data-pf-sq={s.id}
              />
            ))}
          </RadioList>
          {letter ? (
            <div className="o01ib-letters">
              <Letter
                K={K}
                p={p}
                m={{ them: false, by: `Step 1, as ${first} gets it`, text: letter.text, when: "", dry: true }}
                from={letter.from}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <EmptyState
          isCompact
          headingLevel={2}
          title={now ? "No other sequence to join" : "No sequence yet"}
          description="Write one in Sequences, then add people to it."
          actions={
            <Button
              label="Create a sequence"
              icon={<Icon name="plus" />}
              onClick={() => {
                openSequences(K, false);
                K.go("o01-sequences", "state=new");
              }}
            />
          }
        />
      )}
    </Window>
  );
}
