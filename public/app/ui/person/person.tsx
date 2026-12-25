/* The page of a person, above the needs: who they are, what the CRM holds, what was said, the team's notes, and their score in each need. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import type { App, Person, ScreenView } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Blank, Head } from "../../_kit/react/page.tsx";
import { isFromFile } from "../copy-ids.ts";
import { Q, idx, isReal } from "../people/members.ts";
import { AddToNeed } from "../people/windows.tsx";
import { initials } from "../people/said.ts";
import { NoLongerInCrm, PersonMarks, Pill } from "../table/cells.tsx";
import { webLink } from "../dom.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { CopyPhoto, GetFull } from "./parts.tsx";
import { Profile } from "./profile.tsx";
import { copyOf } from "./record.ts";
import { Scores } from "./scores.tsx";
import { S, type Tab as Part, enter, personOf } from "./state.ts";
import { Activity, Conversations, Notes, Record } from "./tabs.tsx";
import { allNotes, placesOf, talkWith } from "./talk.ts";
import { decode } from "./text.ts";
import "./person.css";

/** where the profile address comes from */
const FROM: { [from: string]: string } = { crm: "From the CRM", file: "From their CV" };

function Top({ K, p }: { K: App; p: Person }) {
  const id = p.bo?.id,
    ofFile = isFromFile(id),
    record = id && !ofFile,
    copy = copyOf(id),
    name = decode(p.name),
    link = webLink(copy?.linkedin || p.linkedin),
    from = copy?.linkedinFrom === undefined ? p.linkedinFrom : copy.linkedinFrom,
    place = decode(p.location),
    company = decode(p.positions?.[0]?.company);
  return (
    <Head
      title={
        <span className="pe-title">
          {isReal(K) && id ? (
            <CopyPhoto
              id={String(id)}
              photo={copy?.photo || p.photo}
              letters={p.initials || initials(p.name)}
              name={p.name}
              size={48}
            />
          ) : (
            <Html html={K.av(p, 48)} />
          )}
          <span>{name}</span>
        </span>
      }
      said={decode(p.headline)}
    >
      {p.open_to_work ? <Pill tone="good" icon="circle-check" label="Open to work" /> : null}
      <PersonMarks K={K} p={p} />
      <NoLongerInCrm p={p} />
      <span className="pe-facts">
        {[place, company, !p.years_total ? "" : `${p.years_total} years of experience`].filter(Boolean).join(" · ") ||
          "Location not stated"}
        {link ? (
          <>
            {" · "}
            <a
              href={link}
              target="_blank"
              rel="noopener"
              data-tip={ofFile && from === "crm" ? "From the imported file" : FROM[from ?? ""]}
            >
              {APPSERVICE.searchHead} profile <Icon name="external-link" size={12} />
            </a>
          </>
        ) : null}
      </span>
      <span className="ms-end pe-acts">
        <GetFull K={K} p={p} />
        <Button
          size="sm"
          variant="secondary"
          label={record ? "Note in the CRM" : "Add to the CRM"}
          icon={<Icon name={record ? "sticky-note" : "database"} />}
          data-crm-write={record ? "note" : "candidate"}
          data-crm-person={idx(K, p)}
        />
      </span>
    </Head>
  );
}

const Nobody = ({ K }: { K: App }) => {
  const none = isReal(K) && !K.P.length;
  return (
    <Blank
      title={none ? `No person in ${APPBRAND.name} yet` : "Person not found"}
      said={
        none
          ? "People come from a search or from the CRM."
          : "No person sits at this place in People. The link may be old."
      }
      does={
        <Button label={none ? "Go to People" : "Back to People"} icon={<Icon name="users" />} data-go="o01-people" />
      }
    />
  );
};

const PersonPage: ScreenView = ({ K, state }) => {
  const p = personOf(K),
    [, draw] = useState(0);
  if (!p) return <Nobody K={K} />;
  enter(K, state, p);
  /* the state "none" draws a person in no need */
  const places = state === "none" ? [] : placesOf(K, p),
    talk = talkWith(K, p, places).length,
    of = { K, p, places },
    tabs: [id: Part, label: string, icon: string, n?: number][] = [
      ["profile", "Profile", "user"],
      ["record", "Record", "database"],
      ["conv", "Conversations", "messages-square", talk],
      ["notes", "Notes", "sticky-note", allNotes(K, p).length],
      ["activity", "Activity", "history"]
    ];
  return (
    <div className="ms-screen pe">
      <Top K={K} p={p} />
      <div className="ms-page pe-page">
        <div className="pe-main" data-pn-main="">
          <TabList
            role="tablist"
            edge="outsetStart"
            value={S.tab}
            onChange={to => {
              const tab = tabs.find(([id]) => id === to);
              if (!tab) return;
              S.tab = tab[0];
              draw(n => n + 1);
            }}
            hasDivider
            aria-label="Parts of the person"
          >
            {tabs.map(([id, label, icon, n]) => (
              <Tab
                key={id}
                value={id}
                label={n ? `${label} ${n}` : label}
                icon={<Icon name={icon} />}
                panelId="pe-part"
                data-pn-tab={id}
              />
            ))}
          </TabList>
          <div className="pe-part" id="pe-part" role="tabpanel" key={`${S.tab}${idx(K, p)}`}>
            {S.tab === "record" ? (
              <Record {...of} />
            ) : S.tab === "conv" ? (
              <Conversations {...of} />
            ) : S.tab === "notes" ? (
              <Notes {...of} />
            ) : S.tab === "activity" ? (
              <Activity {...of} />
            ) : (
              <Profile {...of} />
            )}
          </div>
        </div>
        <Scores {...of} />
      </div>
      {Q.sheet === "add" ? <AddToNeed K={K} /> : null}
    </div>
  );
};

export default PersonPage;
