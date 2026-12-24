/* The window that puts the person into a sequence: which one, and its first message. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Window } from "../../_kit/react/window.tsx";
import { addTo, openSequences, sequenceOf, sequences } from "./actions.ts";
import { Letter } from "./messages.tsx";
import { opening } from "./talk.ts";

export function Sequences({ K, p }: { K: App; p: Person }) {
  const all = sequences(),
    now = sequenceOf(K, p),
    [name, setName] = useState((all.find(s => s.name === now) ?? all[0]).name),
    one = all.find(s => s.name === name) ?? all[0],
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
          <small>A reply stops the sequence. Each later step waits for your approval.</small>
          <span className="ms-end">
            <Button variant="secondary" label="Cancel" data-pf-shut="" onClick={shut} />
            <Button
              variant="primary"
              label="Add"
              isDisabled={name === now}
              data-pf-sqok=""
              onClick={() => addTo(K, p, name)}
            />
          </span>
        </>
      }
    >
      <div className="pf-sheet">
        <RadioList label="Sequence" value={name} onChange={setName}>
          {all.map(s => (
            <RadioListItem
              key={s.name}
              value={s.name}
              label={s.name}
              description={`${s.when}. ${s.does}`}
              data-pf-sq={s.name}
            />
          ))}
        </RadioList>
        <div className="o01ib-letters">
          <Letter
            K={K}
            p={p}
            m={{ them: false, by: `Step 1, written for ${first}`, text: opening(K, p), when: "", dry: true }}
            from={one.by}
          />
        </div>
      </div>
    </Window>
  );
}
