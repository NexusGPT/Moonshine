/* The CRM part: the record of the person with its history, or the record that would be made. */
import { Button } from "@astryxdesign/core/Button";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { isReal, longDay } from "../people/members.ts";
import { Clip, Part } from "../person/parts.tsx";
import { recordOf } from "../person/record.ts";
import { Record } from "../person/tabs.tsx";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { addToCrm, crmFields, crmWriter, inCrm } from "./actions.ts";
import { type Did, sampleHistory } from "./talk.ts";

type Of = { K: App; p: Person };

export const Events = ({ xs }: { xs: Did[] }) => (
  <ol className="pe-lines">
    {xs.map((x, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: an event has no id and the list keeps its order
      <li key={i}>
        <Icon name={x.icon} size={16} />
        <div>
          <b>{x.what}</b>
          {x.how ? <Clip text={x.how} lines={4} /> : null}
        </div>
        <time>{x.day}</time>
      </li>
    ))}
  </ol>
);

function NotThere({ K, p }: Of) {
  const { on, why, busy } = crmWriter(K),
    f = crmFields(p),
    facts = [
      ["Name", f.name],
      ["Current title", f.title],
      ["Company", f.company],
      ["Location", f.place],
      ["Source", `${APPSERVICE.searchHead}, via ${APPBRAND.name}`]
    ];
  return (
    <Part title="Not in the CRM yet" said={isReal(K) ? null : "sample"}>
      <p>{APPBRAND.name} would create this candidate record</p>
      <MetadataList columns="single" label={{ position: "start", width: 112 }}>
        {facts.map(([name, value]) => (
          <MetadataListItem key={name} label={name}>
            {value || <span className="z">Not stated</span>}
          </MetadataListItem>
        ))}
      </MetadataList>
      {on ? null : (
        <p>
          <small>
            {why}. A person found in {APPSERVICE.search} stays in {APPBRAND.name} only.
          </small>
        </p>
      )}
      <Button
        size="sm"
        variant="secondary"
        label="Create the record"
        icon={<Icon name="plus" />}
        isDisabled={!on}
        isLoading={busy}
        data-pf-crm=""
        onClick={() => addToCrm(K, p)}
      />
    </Part>
  );
}
export function Crm({ K, p }: Of) {
  if (!inCrm(K, p)) return <NotThere K={K} p={p} />;
  const read = recordOf(p.bo?.id),
    past: Did[] = isReal(K)
      ? (read?.history ?? []).map(h => ({
          icon: "history",
          what: h.type?.label ?? "Action",
          how: h.text ?? "",
          day: longDay(h.date)
        }))
      : sampleHistory(K, p);
  return (
    <>
      <Record K={K} p={p} />
      <Part title="History in the CRM" said={past.length || null}>
        {past.length ? <Events xs={past} /> : null}
        {!past.length && read?.st !== "off" ? (
          <p className="z">
            {read?.past === "loading"
              ? "Reading the history in the CRM"
              : read?.past === "off"
                ? read.why
                : "No history in the CRM for this person"}
          </p>
        ) : null}
      </Part>
    </>
  );
}
