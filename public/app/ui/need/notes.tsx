/* The Notes part: every note of the need, a line to write one, and the client beside. The notes are kept by the need's document. */
import { useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextArea } from "@astryxdesign/core/TextArea";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { near } from "../dom.ts";
import { O01NEEDDOC } from "../need-doc.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { Client } from "./client.tsx";
import { isReal } from "./facts.ts";
import type { PartOf } from "./parts.tsx";

export function Notes(part: PartOf) {
  const { n, bump } = part,
    id = P.docId(n),
    slot = useRef<HTMLDivElement>(null),
    [which, setWhich] = useState("all"),
    [text, setText] = useState(""),
    [forClient, setForClient] = useState(false),
    list = P.noteList(n).filter(o => which === "all" || o.tag === "Client"),
    add = () => {
      if (!text.trim()) return;
      O01NEEDDOC.addNote(id, text.trim(), forClient ? "Client" : "");
      setText("");
      setForClient(false);
      bump();
    };
  return (
    <div className="nd-two-col">
      <section data-s-notes="">
        <Title
          end={
            <SegmentedControl size="sm" label="Which notes" value={which} onChange={setWhich}>
              <SegmentedControlItem value="all" label="All" data-s-nf="all" />
              <SegmentedControlItem value="Client" label="Client" data-s-nf="client" />
            </SegmentedControl>
          }
        >
          Notes
        </Title>
        <div className="nd-write" data-s-comp="">
          <TextArea
            label="Write a note"
            isLabelHidden
            placeholder="Write a note"
            rows={2}
            value={text}
            onChange={setText}
            data-s-notein=""
            onKeyDown={e => {
              if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
              e.preventDefault();
              add();
            }}
          />
          <ToggleButton
            size="sm"
            label="About the client"
            icon={<Icon name="building-2" />}
            isPressed={forClient}
            onPressedChange={setForClient}
            data-s-notecl=""
          />
          <Button
            className="ms-end"
            size="sm"
            variant="secondary"
            label="Add note"
            isDisabled={!text.trim()}
            data-tip="Add note  ⌘↵"
            data-s-noteadd=""
            onClick={add}
          />
        </div>
        {/* biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: the notes are HTML of the document, their ticks and recordings are its own controls */}
        <div
          className="ned ned-nlt"
          data-s-nlist=""
          onClick={e => {
            const row = near(e.nativeEvent, "[data-nid]")?.dataset.nid ?? "",
              tick = near(e.nativeEvent, "[data-ned-nck]"),
              task = tick && near(e.nativeEvent, ".ned-td");
            if (task) {
              O01NEEDDOC.tickNote(id, row, Number(task.dataset.nt));
              return bump();
            }
            if (near(e.nativeEvent, "[data-ned-nrec]")) O01NEEDDOC.openRecording(id, row, slot.current);
          }}
        >
          {list.map(o => (
            <Html
              key={o.id}
              className="nd-note"
              html={O01NEEDDOC.noteHTML(id, o).replace('class="ned-note"', 'class="ned-note" data-s-note')}
            />
          ))}
          {list.length ? null : <small data-s-nonote="">No note yet. A note is signed with your name.</small>}
        </div>
        <p className="nd-rec">
          <Icon name="mic" />
          <small>
            Meeting recorder: {isReal() ? "no meeting" : "1 meeting"} linked to this need. It is connected in a later
            version.
          </small>
        </p>
      </section>
      <div className="nd-rail">
        <Client {...part} />
      </div>
      <div className="nd-slot" data-s-vslot="" ref={slot} />
    </div>
  );
}
