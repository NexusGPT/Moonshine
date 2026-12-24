/* The assessment criteria beside the list: what the AI reads the people on, before it is confirmed. */
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { plus } from "../../_kit/react/page.tsx";
import { Side } from "../../_kit/react/side.tsx";
import { R, again, data } from "./base.ts";
import { inList } from "./rows.ts";
import { confirm, lines } from "./score.ts";

/** the address the Criteria screen goes back to */
export const backTo = (S: SearchRec, state: string) =>
  S.at == null ? "" : `back=${encodeURIComponent(`state=${state}&s=${S.at}`)}`;

export function ScorePanel({ K, S }: { K: App; S: SearchRec }) {
  const X = data(K),
    ok = X.critOK(),
    list = lines(K),
    people = plus(inList(K, S), "person", "people"),
    back = backTo(S, "one");
  return (
    <Side
      label="Assessment criteria of the need"
      title="Assessment criteria of the need"
      sub={`The AI reads the ${people} of this list on them`}
      onClose={() => {
        R.critPan = false;
        again(K);
      }}
      footer={
        ok ? (
          <small data-cp-ok="">Confirmed on {X.okDate(ok)}</small>
        ) : (
          <Button
            variant="primary"
            label={`Confirm and score ${people}`}
            icon={<Icon name="check" />}
            isDisabled={!list.length}
            data-sr-critok=""
            onClick={() => confirm(K, S)}
          />
        )
      }
    >
      <div className="nd-sidebody" data-crit-panel="">
        <p>Change, remove or add one, then confirm.</p>
        <ul className="srs-cps">
          {list.map(c => (
            <li key={c.name} data-cp-row="">
              <b>{c.name}</b>
              <Button
                size="sm"
                variant="ghost"
                isIconOnly
                label={`Change ${c.name}`}
                icon={<Icon name="pencil" />}
                data-tip="Change it on the Criteria screen"
                data-go="o01-criteria"
                data-arg={back}
              />
              {c.must ? <Badge className="ms-ink" label="Must-have" /> : <small className="num">Weight {c.w}%</small>}
              {c.must ? <small>{c.def || "A person without it leaves the list."}</small> : null}
            </li>
          ))}
        </ul>
        <Button
          size="sm"
          variant="secondary"
          label="Add a criterion"
          icon={<Icon name="plus" />}
          data-go="o01-criteria"
          data-arg={back}
        />
      </div>
    </Side>
  );
}
