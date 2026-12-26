/* Add people: everyone of the pool, the selected ones first, each with where they stand; those ticked start the sequence. */
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Html, Icon, Score } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { SaidLine } from "../missing.tsx";
import { held, notReady, nothingConnected } from "../not-connected.ts";
import { SEQ } from "../screen-sequences.ts";
import type { Seq } from "./types.ts";
import { APPWORDS } from "../words.ts";

/** where a person stands on the need of the sequence, else in general */
const stands = (K: App, p: Person, step: number | undefined) => {
  const at = step === undefined ? K.stage(p) : APPWORDS.stage(step);
  if ((step ?? 0) >= 3 || SEQ.contacted(K, p)) return "Already replied";
  if (at === "Kept") return APPWORDS.stage(1);
  return step === 0 || at === "To review" ? "Found, not reviewed" : APPWORDS.stageOf(at);
};

export function AddPeople({ K, s }: { K: App; s: Seq }) {
  const { add, asking } = SEQ.Q,
    all = SEQ.offered(K, s),
    n = SEQ.needOf(K, s),
    there = s.people || 0;
  return (
    /* the window of the reasons is the page's own: it needs this one out of the way */
    <Window
      isOpen={!asking}
      onClose={() => asking || SEQ.back(K)}
      width={680}
      title={`Add people to ${s.name}`}
      sub={
        <span className="num">
          {n
            ? `Those ${APPWORDS.stage(1).toLowerCase()} for ${n.need} are ticked`
            : "Everyone you can contact, the highest score first"}{" "}
          · <b data-sq-addn="">{add.size}</b> of {all.length} ticked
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
              label={
                add.size
                  ? `${s.state === "active" ? "Add" : "Start with"} ${add.size} ${add.size === 1 ? "person" : "people"}`
                  : there && s.state !== "active"
                    ? `Start with the ${there} already in it`
                    : "Tick the people to add"
              }
              icon={<Icon name="play" />}
              isDisabled={!add.size && !(there && s.state !== "active")}
              {...held("messaging")}
              data-sq-addok=""
              onClick={() => SEQ.addPeople(K)}
            />
          </span>
        </>
      }
    >
      <ul className="o01sq-ticks" data-sq-add="">
        {all.map(({ p, step }) => {
          const i = K.idx(p),
            at = stands(K, p, step),
            replied = at === "Already replied";
          return (
            <li key={p.id ?? i}>
              <CheckboxInput
                size="sm"
                label={p.short}
                isLabelHidden
                value={add.has(i)}
                onChange={() => SEQ.tick(K, i)}
                data-sq-addt={String(i)}
              />
              {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: the tick box takes the keyboard */}
              <span className={`ms-who ${replied ? "z" : ""}`} onClick={() => SEQ.tick(K, i)}>
                <Html html={K.av(p, 28)} />
                <span>
                  <b>{p.short}</b>
                  <small>{p.current || ""}</small>
                </span>
              </span>
              <Badge label={at} icon={replied ? <Icon name="reply" size={12} /> : null} />
              <Score of={p} size={26} />
            </li>
          );
        })}
      </ul>
    </Window>
  );
}
