/* The parts of a person that more than one screen shows: the picture, a text cut at a few lines, the jobs, the files, the CV and "Get full
   info". Each draws itself again when its answer comes (live.ts), so a screen only places it. Every value is outside data, drawn as text. */
import { hueOf } from "../../_kit/mark.ts";
import "../table/table.css";
import "./parts.css";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Token } from "@astryxdesign/core/Token";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { O01CO } from "../data.ts";
import { APPSERVICE } from "../words.ts";
import { cvOf, goTo, partsOf } from "./cv.ts";
import { KIND, busy, download, filesOf, kindOf, labels, openFile, readAgain } from "./files.ts";
import { get, price, stateOf, usable, whoOf } from "./full.ts";
import { answers, listen } from "./live.ts";
import { came, gone, isLoaded, photoOf } from "./photo.ts";
import { type Spoken, between, languages, shortDay, size, txt } from "./text.ts";
import type { CvRec, FxPanelPerson, FxPerson } from "./types.ts";

const useAnswers = () => useSyncExternalStore(listen, answers);

export const Part = (props: { title: string; said?: ReactNode; end?: ReactNode; children: ReactNode }) => (
  <section>
    <Title said={props.said} end={props.end}>
      {props.title}
    </Title>
    {props.children}
  </section>
);
/** what could not be read, and the way to read it again */
export const Failed = ({ title, why, again }: { title: string; why?: string; again: () => void }) => (
  <Banner
    status="error"
    title={title}
    description={why}
    endContent={<Button size="sm" variant="secondary" label="Try again" data-pn-retry="" onClick={again} />}
  />
);

/** the letters of a person, their picture over them once it has loaded; `lazy` asks it when it comes into view */
export function CopyPhoto(props: {
  id: string;
  photo: string | null | undefined;
  letters: string;
  name: string;
  size: number;
  lazy?: boolean;
}) {
  useAnswers();
  const img = useRef<HTMLImageElement>(null),
    url = photoOf(props.id, props.photo),
    wait = !!props.lazy && !isLoaded(url);
  useEffect(() => {
    const el = img.current;
    if (!el || !wait) return;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      el.src = url;
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [url, wait]);
  return (
    <span className="av pe-photo" data-hue={hueOf(props.name)} style={{ "--s": `${props.size}px` }}>
      {props.letters}
      {url ? (
        <img
          key={url}
          ref={img}
          src={wait ? undefined : url}
          alt=""
          decoding="async"
          className={isLoaded(url) ? "on" : ""}
          onLoad={e => {
            came(url);
            e.currentTarget.classList.add("on");
          }}
          onError={() => gone(url)}
        />
      ) : null}
    </span>
  );
}

/** the words of a text that a criterion rests on: `show` draws them marked */
export type Marks = { has: (text: string) => boolean; show: (text: string) => ReactNode };
/** a text cut at a few lines, with "More" only when something is cut; one with a marked word is shown whole */
export function Clip({ text, lines, marks }: { text: string; lines: number; marks?: Marks | null }) {
  const p = useRef<HTMLParagraphElement>(null),
    [asked, setOpen] = useState(false),
    [cut, setCut] = useState(false),
    marked = !!marks?.has(text),
    open = asked || marked;
  useEffect(() => {
    const el = p.current;
    if (!el || open) return;
    const width = new ResizeObserver(() => setCut(el.scrollHeight > el.clientHeight + 1));
    width.observe(el);
    return () => width.disconnect();
  }, [open]);
  return (
    <div className="pe-clip">
      <p ref={p} style={open ? undefined : { WebkitLineClamp: lines }}>
        {marked ? marks?.show(text.trim()) : text.trim()}
      </p>
      {!marked && (cut || open) ? (
        <Press
          label={open ? "Less" : "More"}
          className="ms-lnk"
          aria-expanded={open}
          data-pc-more=""
          onClick={() => setOpen(!open)}
        >
          {open ? "Less" : "More"}
        </Press>
      ) : null}
    </div>
  );
}

/** company: its name alone, when `at` says more than that */
export type Job = { title: string; at?: string; company?: string; site?: string | null; when?: string; text?: string };
/** jobs and schools: the mark of the place, what, where and when; without `K` the marks are left out */
export function Jobs(props: { K?: App; xs: Job[]; first?: number; lines?: number; marks?: Marks | null }) {
  const { K, xs, first, lines = 4, marks } = props;
  const [all, setAll] = useState(false),
    shown = all || !first ? xs : xs.slice(0, first);
  return (
    <>
      <ul className="pe-jobs">
        {shown.map((x, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a job has no id and the list keeps its order
          <li key={i} data-pn-job="" data-pf-hit={marks?.has([x.title, x.at, x.text].join(" ")) ? "" : undefined}>
            {K ? <Html html={O01CO(K, x.company || x.at || x.title, x.site)} /> : null}
            <div>
              <b>{marks ? marks.show(x.title) : x.title}</b>
              {x.at || x.when ? (
                <small>
                  {x.at && marks ? marks.show(x.at) : x.at}
                  {x.at && x.when ? " · " : ""}
                  {x.when}
                </small>
              ) : null}
              {x.text ? <Clip text={x.text} lines={lines} marks={marks} /> : null}
            </div>
          </li>
        ))}
      </ul>
      {shown.length < xs.length ? (
        <Button size="sm" variant="ghost" label={`Show all ${xs.length}`} onClick={() => setAll(true)} />
      ) : null}
    </>
  );
}
/** short values as tokens; past `first` the others wait behind a button */
export function Values({ xs, first = 20, marks }: { xs: string[]; first?: number; marks?: Marks | null }) {
  const [asked, setAll] = useState(false),
    all = asked || xs.slice(first).some(x => marks?.has(x)),
    shown = all ? xs : xs.slice(0, first);
  return (
    <div className="pe-toks">
      {shown.map((x, i) => {
        const on = !!marks?.has(x);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: the same value can come twice
          <Token key={i} size="sm" label={x} color={on ? "yellow" : undefined} data-pf-hit={on ? "" : undefined} />
        );
      })}
      {shown.length < xs.length ? (
        <Button size="sm" variant="ghost" label={`${xs.length - shown.length} more`} onClick={() => setAll(true)} />
      ) : null}
    </div>
  );
}

/* ---- the files ---- */

const Download = ({ id, name }: { id: string; name: string }) => (
  <IconButton
    size="sm"
    variant="ghost"
    label={`Download ${name}`}
    tooltip="Download"
    icon={<Icon name="download" />}
    isLoading={busy.has(id)}
    data-fl-dl={id}
    onClick={() => download(id, name)}
  />
);
/** the files of a person of the CRM; `cvs` is how many CV files the CRM itself counts. Nothing where there is no copy. */
export function Files({ person, first = 0, cvs = 0 }: { person: string; first?: number; cvs?: number }) {
  useAnswers();
  const [all, setAll] = useState(!first),
    slot = filesOf(person);
  if (!slot) return null;
  const names = labels(slot.files),
    shown = all ? slot.files : slot.files.slice(0, first),
    inCrm = cvs ? `${plus(cvs, "CV file")} in the CRM` : "";
  return (
    <Part title="Files" said={[slot.files.length || "", inCrm].filter(Boolean).join(" · ")}>
      {slot.st === "wait" ? <Skeleton height={44} /> : null}
      {slot.st === "fail" ? <Failed title="Files could not be read" again={() => readAgain(person)} /> : null}
      {slot.st === "ok" && !slot.files.length ? <p className="z">No file for this person yet.</p> : null}
      <ul className="pe-files">
        {shown.map((f, i) => {
          const kind = KIND[kindOf(f)];
          return (
            <li key={f.id}>
              <Press
                label={`${names[i]}, ${kind.word}, ${f.name}`}
                className="pe-file"
                data-tip={f.name}
                data-fl-open={f.id}
                data-fl-person={person}
                onClick={() => openFile(person, f.id)}
              >
                <Icon name={kind.icon} size={16} />
                <span>
                  <b>{names[i]}</b>
                  <small>{[kind.word, size(f.size), shortDay(f.at)].filter(Boolean).join(" · ")}</small>
                </span>
              </Press>
              <Download id={f.id} name={f.name} />
            </li>
          );
        })}
      </ul>
      {shown.length < slot.files.length ? (
        <Button size="sm" variant="ghost" label={`Show all ${slot.files.length}`} onClick={() => setAll(true)} />
      ) : null}
    </Part>
  );
}

/* ---- the CV ---- */

const Under = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <h3>{name}</h3>
    {children}
  </div>
);
function Record({ person, r }: { person: string; r: CvRec }) {
  const cv = partsOf(r);
  return (
    <div className="pe-cv">
      {cv.name ? (
        <span className="ms-ic">
          <Press
            label={`Read from ${cv.name}`}
            className="ms-lnk"
            data-cv-file={cv.file}
            onClick={() => openFile(person, cv.file)}
          >
            Read from {cv.name}
          </Press>
          {cv.file ? <Download id={cv.file} name={cv.name} /> : null}
        </span>
      ) : null}
      {cv.role ? <p>{cv.role}</p> : null}
      {cv.jobs.length ? (
        <Under name="Experience">
          <Jobs xs={cv.jobs} first={5} lines={3} />
        </Under>
      ) : null}
      {cv.degrees.length ? (
        <Under name="Education">
          <Jobs xs={cv.degrees.map(title => ({ title }))} />
        </Under>
      ) : null}
      {cv.certificates.length ? (
        <Under name="Certifications">
          <Values xs={cv.certificates} />
        </Under>
      ) : null}
      {cv.tools.length ? (
        <Under name="Tools">
          <Values xs={cv.tools} first={12} />
        </Under>
      ) : null}
      {cv.languages.length ? (
        <Under name="Languages">
          <Values xs={languages(cv.languages)} />
        </Under>
      ) : null}
    </div>
  );
}
/** the text read from a person's CVs, one record at a time */
export function Cv({ person }: { person: string }) {
  useAnswers();
  const box = useRef<HTMLDivElement>(null),
    [i, setI] = useState(0),
    slot = cvOf(person),
    n = slot?.recs.length ?? 0;
  /* from the panel's "Open the full CV" */
  useEffect(() => {
    if (!n || goTo.person !== person) return;
    goTo.person = null;
    box.current?.scrollIntoView({ block: "start" });
  }, [n, person]);
  if (!slot) return null;
  return (
    <div ref={box} data-cv-sec={person}>
      <Part
        title="CV"
        end={
          n > 1 ? (
            <span className="ms-ic">
              {[-1, 1].map(by => (
                <IconButton
                  key={by}
                  size="sm"
                  variant="ghost"
                  label={by < 0 ? "Previous CV" : "Next CV"}
                  tooltip={by < 0 ? "Previous CV" : "Next CV"}
                  icon={<Icon name={by < 0 ? "chevron-left" : "chevron-right"} />}
                  isDisabled={!slot.recs[i + by]}
                  data-cv-step={by}
                  onClick={() => setI(i + by)}
                />
              ))}
              <small className="num">
                CV {i + 1} of {n}
              </small>
            </span>
          ) : null
        }
      >
        {slot.recs[i] ? <Record key={i} person={person} r={slot.recs[i]} /> : <Skeleton height={96} />}
      </Part>
    </div>
  );
}
/** the CV beside a list: the role, the languages, the last jobs, and the way to the whole of it */
export function CvShort({ person, open }: { person: string; open: () => void }) {
  useAnswers();
  const slot = cvOf(person);
  if (!slot) return null;
  if (!slot.recs[0]) return <Skeleton height={60} />;
  const cv = partsOf(slot.recs[0]);
  return (
    <Part title="CV" said={slot.recs.length > 1 ? slot.recs.length : null}>
      <div className="pe-cv" data-cv-short={person}>
        {cv.role ? <p>{cv.role}</p> : null}
        {cv.languages.length ? <Values xs={languages(cv.languages)} /> : null}
        <Jobs xs={cv.jobs.slice(0, 3).map(({ title, when }) => ({ title, when }))} />
      </div>
      <Button
        size="sm"
        variant="ghost"
        label="Open the full CV"
        endContent={<Icon name="arrow-right" />}
        data-cv-go={person}
        onClick={() => {
          goTo.person = person;
          open();
        }}
      />
    </Part>
  );
}

/* ---- the whole profile from the search ---- */

/** the button with its price; the day of the read once it is done. Nothing for a person it cannot be read for. */
export function GetFull({ K, p }: { K: App; p: Person | FxPanelPerson }) {
  useAnswers();
  const w = whoOf(K, p),
    s = stateOf(w);
  if (!usable(w)) return null;
  if (s.k === "ok")
    return (
      <small className="ms-ic" data-pfx-done={w.key}>
        <Icon name="circle-check" /> Full info read on {shortDay(s.readAt)}
      </small>
    );
  return (
    <span data-tip={`${APPSERVICE.searchHead} profile, read once and kept for everyone`}>
      <Button
        size="sm"
        variant="secondary"
        label="Get full info"
        icon={<Icon name={s.k === "fail" ? "rotate-cw" : "linkedin"} />}
        endContent={<small data-pfx-price="">{price()}</small>}
        isLoading={s.k === "ask"}
        data-pfx-get={w.key}
        onClick={() => get(w)}
      />
    </span>
  );
}
type Rows = { [field: string]: unknown }[];
const rows = (v: unknown): Rows => (Array.isArray(v) ? v.filter(x => x && typeof x === "object") : []);
function Read({ K, p }: { K: App; p: FxPerson }) {
  const role = [txt(p.title), txt(p.company)].filter(Boolean).join(" at "),
    where = [role, txt(p.location)].filter(Boolean).join(" · "),
    levels = rows(p.languagesLevel),
    names: Spoken[] = Array.isArray(p.languages) ? p.languages : [],
    spoken = languages(levels.length ? levels : names),
    skills = (Array.isArray(p.skills) ? p.skills : []).map(txt).filter(Boolean),
    jobs = rows(p.experience).map(x => ({
      title: txt(x.title) || "Not stated",
      at: txt(x.company),
      when: [between(x.from, x.to), txt(x.location)].filter(Boolean).join(" · ")
    })),
    schools = rows(p.education).map(x => {
      const what = [txt(x.degree), txt(x.field)].filter(Boolean).join(", "),
        school = txt(x.school);
      return { title: school || what || "Not stated", at: school ? what : "", when: between(x.from, x.to) };
    });
  return (
    <div className="pe-cv">
      {txt(p.headline) ? <p>{txt(p.headline)}</p> : null}
      {where ? <small>{where}</small> : null}
      {jobs.length ? (
        <Under name="Experience">
          <Jobs K={K} xs={jobs} first={6} />
        </Under>
      ) : null}
      {schools.length ? (
        <Under name="Education">
          <Jobs K={K} xs={schools} />
        </Under>
      ) : null}
      {skills.length ? (
        <Under name="Skills">
          <Values xs={skills} />
        </Under>
      ) : null}
      {spoken.length ? (
        <Under name="Languages">
          <Values xs={spoken} />
        </Under>
      ) : null}
    </div>
  );
}
/** what the search gave of a person; nothing before it is asked, and why it cannot be asked for an address read from a file */
export function FullInfo({ K, p }: { K: App; p: Person }) {
  useAnswers();
  const w = whoOf(K, p),
    s = stateOf(w),
    file = !!w.li && w.lf === "file";
  if (!s.k && !file) return null;
  return (
    <div data-pfx-block={w.key}>
      <Part
        title={`From ${APPSERVICE.search}`}
        said={s.k === "ok" ? <span data-pfx-at="">Read on {shortDay(s.readAt)}</span> : null}
      >
        {file ? (
          <p className="z" data-pfx-none="">
            The {APPSERVICE.searchName} address of this person was read from a file, not from the CRM: no full info is
            read for it.
          </p>
        ) : s.k === "ask" ? (
          <Skeleton height={96} />
        ) : s.person ? (
          <Read K={K} p={s.person} />
        ) : (
          <Failed title="Full info was not read" why={s.msg} again={() => get(w)} />
        )}
      </Part>
    </div>
  );
}
