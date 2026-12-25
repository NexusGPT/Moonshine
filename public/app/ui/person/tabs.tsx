/* The parts of the page of a person beside the profile: the CRM record, the conversations, the notes, the activity. */
import { hueOf } from "../../_kit/mark.ts";
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Avatar } from "@astryxdesign/core/Avatar";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { dayTime } from "../last-contact.ts";
import { idx, isReal, longDay, recordNo } from "../people/members.ts";
import { ago, freeOn } from "../people/said.ts";
import type { Place } from "../people/types.ts";
import { addNote } from "../person-notes.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { Clip, Failed, Part, Values } from "./parts.tsx";
import { copyOf, readAgain, recordOf, sync, syncNow, syncedAt } from "./record.ts";
import { channel, setChannel } from "./state.ts";
import { activityOf, allNotes, talkWith } from "./talk.ts";

type Of = { K: App; p: Person };

/** the CRM record that could not be read, with "Try again"; nothing when it was read */
export function NotRead({ K, p }: Of) {
  const r = recordOf(p.bo?.id);
  return r?.st === "off" ? (
    <Failed title="The CRM copy did not answer" why={r.why} again={() => readAgain(K, p)} />
  ) : null;
}

/** when the copy last read the CRM, and "Sync now" */
function Synced({ K, p }: Of) {
  const at = syncedAt(p.bo?.id);
  if (!at && !sync.on && !sync.failed) return null;
  return (
    <p className="pe-sync" data-pn-syncline="" role="status">
      <small>
        {sync.on ? "Syncing with the CRM" : sync.failed ? "The sync did not start" : `Synced with the CRM ${ago(at)}`}
      </small>
      <Button
        size="sm"
        variant="ghost"
        label={sync.failed ? "Try again" : "Sync now"}
        icon={<Icon name="refresh-cw" />}
        isLoading={sync.on}
        data-pn-syncnow=""
        onClick={() => syncNow(K, p)}
      />
    </p>
  );
}

function facts(K: App, p: Person): [name: string, value: string | null | undefined][] {
  const [job] = p.positions ?? [];
  if (!isReal(K))
    return [
      ["Record", `BND-${40210 + idx(K, p) * 137}`],
      ["Status in the CRM", "Candidate"],
      ["Current title", job?.title],
      ["Company", job?.company],
      ["Location", K.city(p) || p.location],
      ["Availability", "From 2 January"],
      ["Daily rate wished", "650 to 720 EUR"]
    ];
  const { bo } = p,
    q = copyOf(bo?.id);
  return [
    ["Record", recordNo(bo?.id)],
    ["State in the CRM", bo?.state?.label],
    ["Title", p.headline || job?.title],
    ["Location", p.location],
    ["Availability", freeOn(bo?.availability)],
    ["Owner", bo?.owner?.name],
    ["In the CRM since", longDay(bo?.since)],
    ["Needs in the CRM", q?.inNeeds == null ? "" : String(q.inNeeds)],
    ["Email", q?.emails?.[0] || q?.email],
    ["Phone", q?.phones?.[0] || q?.phone]
  ];
}
export function Record({ K, p }: Of) {
  const real = isReal(K);
  if (real && !p.bo?.id)
    return (
      <Part title="CRM record">
        <p className="z">Not in the CRM. This person was found outside the CRM.</p>
      </Part>
    );
  return (
    <>
      <NotRead K={K} p={p} />
      <Part
        title="CRM record"
        said={real ? null : "sample"}
        end={
          real ? null : (
            <Button
              size="sm"
              variant="secondary"
              label="Open in the CRM"
              icon={<Icon name="external-link" />}
              onClick={() => K.toast("Not connected here: the record shows sample values")}
              data-tip="Not connected here: the record shows sample values"
            />
          )
        }
      >
        <MetadataList columns="single" label={{ position: "start", width: 132 }}>
          {facts(K, p).map(([name, value]) => (
            <MetadataListItem key={name} label={name}>
              {value || <span className="z">Not stated</span>}
            </MetadataListItem>
          ))}
        </MetadataList>
        {real || !(p.xf || p.pdl || p.src === "found") ? <Synced K={K} p={p} /> : null}
      </Part>
      {real ? null : (
        <Part title="Documents">
          <Values xs={[`CV from ${APPSERVICE.search}, generated`, "Call notes, 2 December"]} />
        </Part>
      )}
    </>
  );
}

export function Conversations({ K, p, places }: Of & { places: Place[] }) {
  const all = talkWith(K, p, places),
    kinds = [...new Set(all.map(x => x.kind))],
    now = kinds.includes(channel()) ? channel() : "all",
    shown = now === "all" ? all : all.filter(x => x.kind === now),
    options = ["all", ...kinds].map(value => ({
      value,
      label: value === "all" ? `All ${all.length}` : `${value} ${all.filter(x => x.kind === value).length}`
    })),
    waits = recordOf(p.bo?.id)?.st === "loading";
  return (
    <>
      <NotRead K={K} p={p} />
      <Part
        title="Conversations"
        said={isReal(K) ? null : "sample"}
        end={
          kinds.length < 2 ? null : options.length < 5 ? (
            <SegmentedControl size="sm" label="Channel" value={now} onChange={to => setChannel(K, to)}>
              {options.map(o => (
                <SegmentedControlItem key={o.value} value={o.value} label={o.label} data-pn-ch={o.value} />
              ))}
            </SegmentedControl>
          ) : (
            <Selector
              size="sm"
              label="Channel"
              isLabelHidden
              options={options}
              value={now}
              onChange={to => setChannel(K, to)}
            />
          )
        }
      >
        <ol className="pe-lines">
          {shown.map((x, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a message has no id and the list keeps its order
            <li key={i} data-pn-msg="">
              <Icon name={x.ic} size={16} />
              <div>
                <b>{x.kind}</b>
                <small>{[x.from, x.by].filter(Boolean).join(" · ")}</small>
                {x.text ? <Clip text={x.text} lines={6} /> : null}
              </div>
              <time>{x.day || <span className="z">Not stated</span>}</time>
            </li>
          ))}
        </ol>
        {waits ? <Skeleton height={60} /> : null}
        {all.length || waits ? null : (
          <p className="z">
            {isReal(K)
              ? `No message in ${APPBRAND.name} and no history in the CRM for this person`
              : "No message with this person yet"}
          </p>
        )}
      </Part>
    </>
  );
}

export function Notes({ K, p }: Of) {
  const [text, setText] = useState(""),
    list = allNotes(K, p),
    add = () => {
      if (!text.trim()) return;
      addNote(K, p, isReal(K), text.trim());
      setText("");
      K.toast("Note added for the team");
      K.redraw();
    };
  return (
    <Part title="Notes" said="Your team reads them">
      <div className="pe-write">
        <TextArea
          label="Write a note for the team"
          isLabelHidden
          placeholder="Write a note for the team"
          rows={2}
          value={text}
          onChange={setText}
          data-pn-note=""
          onKeyDown={e => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
            e.preventDefault();
            add();
          }}
        />
        <Button
          size="sm"
          variant="secondary"
          label="Add note"
          isDisabled={!text.trim()}
          data-tip="Add note  ⌘↵"
          data-pn-addnote=""
          onClick={add}
        />
      </div>
      {list.length ? null : <p className="z">No note yet. Write the first one above.</p>}
      <ol className="pe-lines">
        {list.map(n => (
          <li key={`${n.at}${n.t}`} data-pn-said="">
            <Avatar
              name={n.w.n}
              size={24}
              tooltip={false}
              className={n.w.me ? "ms-me" : ""}
              data-hue={n.w.me ? undefined : hueOf(n.w.n)}
            />
            <div>
              <b>
                {n.w.n}
                {n.w.me && n.w.n !== "You" ? " (you)" : ""}
              </b>
              <p>{n.t}</p>
            </div>
            <time>{dayTime(n.at)}</time>
          </li>
        ))}
      </ol>
    </Part>
  );
}

export function Activity({ K, p, places }: Of & { places: Place[] }) {
  const list = activityOf(K, p, places);
  return (
    <>
      <NotRead K={K} p={p} />
      <Part title="Activity across needs" said={isReal(K) ? null : "sample"}>
        {list.length ? null : <p className="z">No activity yet</p>}
        <ol className="pe-lines">
          {list.map((x, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: an event has no id and the list keeps its order
            <li key={i}>
              <Icon name={x.icon} size={16} />
              <div>
                <b>{x.what}</b>
                <small>{x.sub}</small>
              </div>
              <time>{x.day}</time>
            </li>
          ))}
        </ol>
      </Part>
    </>
  );
}
