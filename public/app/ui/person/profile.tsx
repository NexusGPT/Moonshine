/* The Profile part of the page of a person: who they are, from the CRM copy when it holds them, else from the search or the sample. */
import { type ReactNode, useEffect, useRef } from "react";
import { List, ListItem } from "@astryxdesign/core/List";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { webLink } from "../dom.ts";
import { data, isReal } from "../people/members.ts";
import { O01SRP } from "../screen-searches-prof.ts";
import { APPSERVICE } from "../words.ts";
import { Clip, Cv, Files, FullInfo, type Job, Jobs, Part, Values } from "./parts.tsx";
import { recordOf } from "./record.ts";
import { NotRead } from "./tabs.tsx";
import { type Spoken, between, decode, languages, list, newest, span } from "./text.ts";
import type { CrmPerson } from "./types.ts";

type Of = { K: App; p: Person };
export type Shown = {
  summary: string;
  jobs: Job[];
  schools: Job[];
  training: string;
  skills: string[];
  spoken: string[];
};
const names = (xs: (string | { name?: string } | null)[] | undefined) =>
  (xs ?? []).flatMap(s => decode(typeof s === "string" ? s : s?.name) || []);

export function fromCopy(q: CrmPerson, p: Person): Shown {
  const spoken: Spoken[] | undefined = q.languageLevels?.length ? q.languageLevels : q.languages;
  return {
    summary: q.summary?.trim() ?? "",
    jobs: newest(q.positions).map(x => ({
      title: x.title || "Not stated",
      at: x.company,
      when: [between(x.from, x.to), x.location].filter(Boolean).join(" · "),
      text: x.description
    })),
    schools: list(q.diplomas).map(d => ({ title: String(d) })),
    training: String(q.training ?? "").trim(),
    skills: names(q.skills ?? p.skills),
    spoken: languages(spoken)
  };
}
export const fromPerson = (p: Person): Shown => ({
  summary: decode(p.summary || p.about).trim(),
  jobs: (p.positions ?? [])
    .filter(x => !p.pdl || x.company || x.from || x.to || x.description || x.title !== p.headline)
    .map(x => ({
      title: decode(x.title) || "Not stated",
      at: [decode(x.company), decode(x.industry)].filter(Boolean).join(" · "),
      company: decode(x.company),
      site: x.website,
      when: [span(x.from, x.to, new Date().getFullYear()), decode(x.location)].filter(Boolean).join(" · "),
      text: decode(x.description)
    })),
  schools: (p.education ?? []).map(x => {
    const what = [x.degree, x.field].map(decode).filter(Boolean).join(", ");
    return {
      title: decode(x.school) || what || "Not stated",
      at: x.school ? what : "",
      when: x.from && x.to ? `${x.from} to ${x.to}` : String(x.from || x.to || "")
    };
  }),
  training: "",
  skills: names(p.skills),
  spoken: languages(p.languages)
});

/** the older block of the search, which asks the email and the phone and draws itself again in place: here its button says what it asks */
function AskContact({ K, p }: Of) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const name = () => {
      for (const b of el.querySelectorAll("button[data-rn-ask]"))
        for (const n of b.childNodes)
          if (n.nodeType === Node.TEXT_NODE && n.nodeValue?.trim() === "Get full info")
            n.nodeValue = "Get email and phone";
    };
    name();
    const seen = new MutationObserver(name);
    seen.observe(el, { childList: true, subtree: true });
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={host} data-pn-rn="">
      <Html html={O01SRP.block(K, p)} />
    </div>
  );
}
/** what the search gave of a found person: the ways to reach them, and on this page only their gender and birth year */
function Found({ K, p }: Of) {
  const c = p.contact ?? {},
    own = p.vendor === "renidly",
    rec = data(K).foundOf(p.id),
    once = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(x => !!x))],
    mails = own ? [] : once([c.workEmail, ...(c.personalEmails ?? []), ...(c.emails ?? []).map(e => e?.address)]),
    phones = own ? [] : once([c.mobilePhone, ...(c.phones ?? [])]),
    /* a stored address opens only when it is one of the web */
    links = own ? [] : (c.profiles ?? []).flatMap(x => (webLink(x?.url) ? [[webLink(x.url), x.network || x.url]] : [])),
    row = (icon: string, value: ReactNode, key: string) => (
      <ListItem key={key} startContent={<Icon name={icon} />} label={value} />
    ),
    facts = [
      rec?.gender ? `${rec.gender.charAt(0).toUpperCase()}${rec.gender.slice(1)}` : "",
      Number.isInteger(rec?.birthYear) ? `Born in ${rec?.birthYear}` : ""
    ].filter(Boolean);
  return (
    <>
      {own || mails.length || phones.length || links.length || p.cm || p.ct ? (
        <Part title="Contact">
          {own ? <AskContact K={K} p={p} /> : null}
          <List>
            {mails.map(m => row("mail", decode(m), `m${m}`))}
            {phones.map(t => row("phone", decode(t), `t${t}`))}
            {links.map(([href, name]) =>
              row(
                "link",
                <a href={href} target="_blank" rel="noopener">
                  {decode(name)}
                </a>,
                href ?? ""
              )
            )}
          </List>
          {!own && !mails.length && !phones.length && (p.cm || p.ct) ? (
            <p>
              {[p.cm ? "An email" : "", p.ct ? "a phone number" : ""].filter(Boolean).join(" and ")} found by the
              search; open the search for the details.
            </p>
          ) : null}
        </Part>
      ) : null}
      {facts.length ? (
        <div data-pn-found-facts="">
          <Part
            title={`From ${APPSERVICE.search}`}
            said={rec?.search ? `Found by ${decode(rec.search)}` : "Found by a search"}
          >
            <p>{facts.join(" · ")}</p>
          </Part>
        </div>
      ) : null}
    </>
  );
}

export function Profile({ K, p }: Of) {
  const id = String(p.bo?.id ?? ""),
    record = isReal(K) && id ? recordOf(id) : null,
    copy = record?.copy.person;
  if (record && !copy)
    return record.st === "loading" ? (
      <div aria-busy="true">
        <Skeleton height={120} />
      </div>
    ) : (
      <NotRead K={K} p={p} />
    );
  const s = copy ? fromCopy(copy, p) : fromPerson(p),
    empty = [
      s.summary ? "" : "About",
      s.jobs.length ? "" : "Experience",
      s.schools.length || s.training ? "" : "Education",
      s.skills.length ? "" : "Skills",
      s.spoken.length ? "" : "Languages"
    ].filter(Boolean);
  return (
    <>
      <FullInfo K={K} p={p} />
      {s.summary ? (
        <Part title="About">
          <Clip text={s.summary} lines={6} />
        </Part>
      ) : null}
      {s.jobs.length ? (
        <Part title="Experience" said={s.jobs.length}>
          <Jobs K={K} xs={s.jobs} />
        </Part>
      ) : null}
      {copy ? (
        <>
          <Cv key={id} person={id} />
          <Files key={`f${id}`} person={id} cvs={copy.cvs} />
        </>
      ) : null}
      {s.schools.length || s.training ? (
        <Part title="Education" said={s.schools.length || null}>
          <Jobs K={K} xs={s.schools} />
          {s.training ? (
            <>
              <h3>Training</h3>
              <Clip text={s.training} lines={4} />
            </>
          ) : null}
        </Part>
      ) : null}
      {s.skills.length ? (
        <Part title="Skills" said={s.skills.length}>
          <Values xs={s.skills} first={30} />
        </Part>
      ) : null}
      {s.spoken.length ? (
        <Part title="Languages">
          <Values xs={s.spoken} />
        </Part>
      ) : null}
      {p.xf ? <Found K={K} p={p} /> : null}
      {empty.length ? <p className="z">Not stated: {empty.join(", ").toLowerCase()}</p> : null}
    </>
  );
}
