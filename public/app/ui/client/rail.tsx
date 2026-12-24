/* Beside every tab: what the CRM says of the client, and its needs, contacts, teams and placed people, a few lines each. A window shows
   all the lines of one with a search. */
import { useState, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { plural } from "../words.ts";
import { CopyAge } from "./copy-age.tsx";
import { short } from "./days.ts";
import { needLines, pastSaid } from "./needs.ts";
import { again, on, openNeed, pickTab } from "./page.ts";
import { ContactFace, Decides, Folded, LineState, roleOf } from "./parts.tsx";
import { decide, docOf, flat, nameOf } from "./record.ts";
import type { Contact, Visit } from "./types.ts";

export function About({ v }: { v: Visit }) {
  const c = v.rec.client,
    last = c.lastContact,
    facts: [string, ReactNode][] = [
      ["Domain", c.domain],
      ["Sector", c.sector],
      ["Town", [c.town, c.country].filter(Boolean).join(", ")],
      ["Staff", c.staff],
      ["Parent", c.parent?.name],
      ["Owner", c.owner?.name],
      ["Last contact", last?.at ? [short(last.at), last.type?.label?.toLowerCase()].filter(Boolean).join(", ") : ""],
      ["CRM number", c.crmNumber]
    ];
  return (
    <section data-cl2-card="about">
      <Title>About this client</Title>
      <MetadataList columns="single" label={{ position: "start", width: 104 }} className="cl-meta">
        {facts.map(([name, said]) =>
          said ? (
            <MetadataListItem key={name} label={name}>
              {said}
            </MetadataListItem>
          ) : null
        )}
      </MetadataList>
      <CopyAge on={on} at={v.rec.syncedAt} />
    </section>
  );
}

type Line = { key: string; find: string; item: ReactNode };
type Group = {
  id: string;
  title: string;
  tab: string;
  none: string;
  find: string;
  first: number;
  lines: Line[];
  /** what the button to the others says */
  more?: string;
};

/** all the lines of a group over the page, with a search */
function All({ of: g, close }: { of: Group; close: () => void }) {
  const [word, setWord] = useState(""),
    lines = g.lines.filter(l => flat(l.find).includes(flat(word)));
  return (
    <Window
      title={g.title}
      sub={word ? `${lines.length} of ${g.lines.length}` : g.lines.length}
      width={560}
      onClose={close}
      footer={
        <Button
          variant="secondary"
          label="Open the tab"
          data-cl2-pop-tab={g.tab}
          onClick={() => {
            close();
            pickTab(g.tab);
          }}
        />
      }
    >
      <div className="cl-all" data-cl2-pop={g.id}>
        <TextInput
          label={g.find}
          isLabelHidden
          placeholder={g.find}
          startIcon={<Icon name="search" />}
          hasClear
          hasAutoFocus
          value={word}
          onChange={setWord}
          data-cl2-find=""
        />
        {lines.length ? <List>{lines.map(l => l.item)}</List> : <p className="z">Nothing matches.</p>}
      </div>
    </Window>
  );
}

function Linked({ of: g }: { of: Group }) {
  const [all, setAll] = useState(false);
  return (
    <section data-cl2-card={g.id}>
      <Title
        said={g.lines.length}
        end={
          <>
            {g.lines.length > g.first ? (
              <Button
                size="sm"
                variant="ghost"
                isIconOnly
                label={`Open ${g.title.toLowerCase()} in a window`}
                icon={<Icon name="maximize-2" />}
                data-tip="Open in a window"
                data-cl2-expand={g.id}
                onClick={() => setAll(true)}
              />
            ) : null}
          </>
        }
      >
        {g.title}
      </Title>
      {g.lines.length ? (
        <Folded whole first={g.first} said={g.more}>
          {g.lines.map(l => l.item)}
        </Folded>
      ) : (
        <p className="z">{g.none}</p>
      )}
      {all ? <All of={g} close={() => setAll(false)} /> : null}
    </section>
  );
}

const Mark = ({ v, c, on: pressed }: { v: Visit; c: Contact; on: boolean }) => (
  <ToggleButton
    size="sm"
    label={pressed ? `Remove the mark: ${nameOf(c)} decides` : `Mark ${nameOf(c)} as the one who decides`}
    isIconOnly
    icon={<Icon name="user-check" />}
    data-tip={pressed ? "Remove the mark: decides" : "Mark as the one who decides"}
    data-cl2-decide={c.id}
    isPressed={pressed}
    onPressedChange={() => {
      decide(v.rec.client.id, c.id);
      again();
    }}
  />
);

function groups(v: Visit): Group[] {
  const needs = needLines(v),
    open = needs.filter(l => l.open).length,
    { decides } = docOf(v.rec.client.id),
    first = Math.max(2, Math.min(4, open));
  return [
    {
      id: "needs",
      title: "Needs",
      tab: "needs",
      none: "No need yet",
      find: "Find a need",
      first,
      more:
        first >= open && needs.length > first
          ? `See the ${plural(needs.length - first, "past need")}${first === open ? `: ${pastSaid(needs)}` : ""}`
          : undefined,
      lines: needs.map(l => ({
        key: l.key,
        find: [l.title, l.team].join(" "),
        item: (
          <ListItem
            key={l.key}
            label={l.title}
            description={[l.team, l.said].filter(Boolean).join(" · ")}
            endContent={<LineState l={l} />}
            onClick={l.need && (() => openNeed(v, l.need))}
          />
        )
      }))
    },
    {
      id: "contacts",
      title: "Contacts",
      tab: "contacts",
      none: "No contact in the CRM yet",
      find: "Find a contact",
      first: 3,
      lines: v.rec.contacts
        .filter(c => !c.removedAt)
        .map(c => ({
          key: c.id,
          find: [c.name, c.role, c.department, c.email].join(" "),
          item: (
            <ListItem
              key={c.id}
              data-cl2-row={c.id}
              startContent={<ContactFace of={c} />}
              label={nameOf(c)}
              description={roleOf(c) || "No role stated"}
              endContent={
                <>
                  {decides[c.id] ? <Decides /> : null}
                  <Mark v={v} c={c} on={!!decides[c.id]} />
                </>
              }
            />
          )
        }))
    },
    {
      id: "teams",
      title: "Teams",
      tab: "teams",
      none: "No team stated by the contacts",
      find: "Find a team",
      first: 3,
      lines: v.rec.teams.map(t => ({
        key: t.name,
        find: t.name,
        item: (
          <ListItem
            key={t.name}
            label={t.name}
            description={`${plural(t.contacts, "contact")} · ${plural(t.needs, "need")} · ${t.proposals} proposed`}
            endContent={t.byOutcome?.go ? <small>{t.byOutcome.go} accepted</small> : null}
          />
        )
      }))
    },
    {
      id: "placed",
      title: "Placed now",
      tab: "candidates",
      none: "No one is placed now",
      find: "Find a person",
      first: 3,
      lines: v.rec.placed.map(p => ({
        key: `${p.person.id}:${p.need.id ?? p.need.title}`,
        find: [p.person.name, p.person.title, p.need.title].join(" "),
        item: (
          <ListItem
            key={`${p.person.id}:${p.need.id ?? p.need.title}`}
            startContent={<ContactFace of={p.person} />}
            label={nameOf(p.person)}
            description={[...new Set([p.person.title, p.need.title])].filter(Boolean).join(" · ")}
            endContent={p.until ? <small>until {short(p.until)}</small> : null}
          />
        )
      }))
    }
  ];
}

export const Rail = ({ v }: { v: Visit }) => (
  <aside className="cl-rail" aria-label="About the client">
    <About v={v} />
    {groups(v).map(g => (
      <Linked key={g.id} of={g} />
    ))}
  </aside>
);
