/* Add people: everyone of the pool, the selected ones first, each with where they stand; those ticked start the sequence. */
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Html, Icon, Score } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { stopOf } from "../contact-marks.ts";
import { SaidLine } from "../missing.tsx";
import { held, notReady, nothingConnected } from "../not-connected.ts";
import { SEQ } from "../screen-sequences.ts";
import type { Seq } from "./types.ts";
import { APPWORDS } from "../words.ts";

const rank = (K: App, p: Person) => ({ "Kept": 0, "To review": 2 })[K.stage(p)] ?? 1;
const stands = (K: App, p: Person) => {
  const at = K.stage(p);
  if (SEQ.contacted(K, p)) return "Already replied";
  if (at === "Kept") return APPWORDS.stage(1);
  return at === "To review" ? "Found, not reviewed" : APPWORDS.stageOf(at);
};

export function AddPeople({ K, s }: { K: App; s: Seq }) {
  const { add, asking } = SEQ.Q,
    all = K.P.toSorted((a, b) => rank(K, a) - rank(K, b) || (b.score ?? 0) - (a.score ?? 0)),
    n = SEQ.needOf(K, s);
  return (
    /* the window of the reasons is the page's own: it needs this one out of the way */
    <Window
      isOpen={!asking}
      onClose={() => asking || SEQ.back(K)}
      width={680}
      title={`Add people to ${s.name}`}
      sub={
        <span className="num">
          People of {n ? n.need : "the pool"}, {APPWORDS.stage(1).toLowerCase()} first ·{" "}
          <b data-sq-addn="">{add.size}</b> of {all.length} ticked
        </span>
      }
      footer={
        <>
          {notReady("messaging") ? (
            <SaidLine said={nothingConnected("messaging")} />
          ) : (
            <small data-sq-when="">{SEQ.firstStep(s)}</small>
          )}
          <span className="ms-end">
            <Button variant="secondary" label="Cancel" onClick={() => SEQ.back(K)} />
            <Button
              variant="primary"
              label={`Start with ${add.size} ${add.size === 1 ? "person" : "people"}`}
              icon={<Icon name="play" />}
              isDisabled={!add.size}
              {...held("messaging")}
              data-sq-addok=""
              onClick={() => SEQ.addPeople(K)}
            />
          </span>
        </>
      }
    >
      <ul className="o01sq-ticks" data-sq-add="">
        {all.map(p => {
          const i = K.idx(p),
            replied = SEQ.contacted(K, p),
            stop = stopOf(K, p, false);
          return (
            <li key={p.id ?? i}>
              <CheckboxInput
                size="sm"
                label={p.short}
                isLabelHidden
                value={!stop && add.has(i)}
                isDisabled={!!stop}
                onChange={() => SEQ.tick(K, i)}
                data-sq-addt={String(i)}
              />
              {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: the tick box takes the keyboard */}
              <span className={`ms-who ${replied ? "z" : ""}`} onClick={() => stop || SEQ.tick(K, i)}>
                <Html html={K.av(p, 28)} />
                <span>
                  <b>{p.short}</b>
                  <small>{stop || p.current || ""}</small>
                </span>
              </span>
              <Badge label={stands(K, p)} icon={replied ? <Icon name="reply" size={12} /> : null} />
              <Score of={p} size={26} />
            </li>
          );
        })}
      </ul>
    </Window>
  );
}
