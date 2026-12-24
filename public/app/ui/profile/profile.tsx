/* The full profile, in parts under a line of links to each; the passages of the criterion that is picked are marked in it. */
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { data } from "../people/members.ts";
import { Clip, Jobs, type Marks, Part, Values } from "../person/parts.tsx";
import { fromCopy, fromPerson } from "../person/profile.tsx";
import { copyOf } from "../person/record.ts";
import { decode } from "../person/text.ts";
import { plural } from "../words.ts";
import { type Quote, sentences } from "./marks.ts";
import { S, pick, quoteFor } from "./state.ts";

const marksOf = (q: Quote): Marks => ({
  has: q.has,
  show: text =>
    q.cut(text).map(([piece, quoted], i) => {
      // biome-ignore lint/suspicious/noArrayIndexKey: a piece is known by its place in the text
      return quoted ? <mark key={i}>{piece}</mark> : piece;
    })
});
/** the text about the person: each sentence that holds a quoted word is one passage */
const About = ({ text, marks }: { text: string; marks: Marks | null }) =>
  marks?.has(text) ? (
    <p className="pf-about">
      {sentences(text).map((s, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a sentence is known by its place in the text
        <span key={i} data-pf-hit={marks.has(s) ? "" : undefined}>
          {marks.show(s)}{" "}
        </span>
      ))}
    </p>
  ) : (
    <Clip text={text} lines={6} />
  );

/** the criterion whose passages are marked, and the way from one to the next */
function MarkBar({ K, id }: { K: App; id: string }) {
  const at = useRef(0),
    [found, setFound] = useState(0),
    hits = () => [...document.querySelectorAll("[data-pf-profile] [data-pf-hit]")],
    go = (to: number) => {
      const all = hits();
      if (!all.length) return;
      at.current = (to + all.length) % all.length;
      for (const [i, x] of all.entries()) x.toggleAttribute("data-now", i === at.current);
      all[at.current].scrollIntoView({ block: "start" });
    };
  // biome-ignore lint/correctness/useExhaustiveDependencies: another criterion starts again at its first passage
  useLayoutEffect(() => {
    setFound(hits().length);
    go(0);
  }, [id]);
  return (
    <span className="pf-mb" data-pf-mb="">
      <Icon name="highlighter" />
      <b>{data(K).model.crit.find(c => c.id === id)?.name}</b>
      <small data-pf-hits="" role="status">
        {found ? plural(found, "passage") : "No passage found"}
      </small>
      {found > 1 &&
        [[-1, "Previous passage", "chevron-up"] as const, [1, "Next passage", "chevron-down"] as const].map(
          ([by, label, icon]) => (
            <Button
              key={by}
              size="sm"
              variant="ghost"
              isIconOnly
              label={label}
              icon={<Icon name={icon} />}
              data-pf-hitnav={by}
              onClick={() => go(at.current + by)}
            />
          )
        )}
      <Button
        size="sm"
        variant="ghost"
        isIconOnly
        label="Clear the marks"
        icon={<Icon name="x" />}
        data-pf-pick={id}
        onClick={() => pick(K, id)}
      />
    </span>
  );
}

export function Profile({ K, p }: { K: App; p: Person }) {
  const copy = copyOf(p.bo?.id),
    /* a person of the CRM whose line here holds no profile of its own */
    s = copy && !p.positions?.length && !p.summary ? fromCopy(copy, p) : fromPerson(p),
    quote = quoteFor(K, p, S.pick),
    marks = quote && marksOf(quote),
    certs = (p.certifications ?? []).map(c => ({ title: decode(c.name), at: decode(c.by) })),
    all: [id: string, title: string, count: number, body: ReactNode][] = [
      ["about", "About", s.summary ? 1 : 0, <About key={p.id} text={s.summary} marks={marks} />],
      ["exp", "Experience", s.jobs.length, <Jobs key={p.id} K={K} xs={s.jobs} marks={marks} />],
      ["edu", "Education", s.schools.length, <Jobs key={p.id} K={K} xs={s.schools} marks={marks} />],
      ["cert", "Licenses", certs.length, <Jobs key={p.id} K={K} xs={certs} marks={marks} />],
      ["skills", "Skills", s.skills.length, <Values key={p.id} xs={s.skills} first={30} marks={marks} />],
      ["lang", "Languages", s.spoken.length, <Values key={p.id} xs={s.spoken} marks={marks} />]
    ],
    shown = all.filter(([, , count]) => count),
    empty = all.filter(([, , count]) => !count).map(([, title]) => title.toLowerCase());
  return (
    <div className="pf-profile" data-pf-profile="">
      {shown.length > 1 || S.pick ? (
        <nav className="pf-jump" aria-label="Parts of the profile">
          {shown.map(([id, title]) => (
            <Button
              key={id}
              size="sm"
              variant="ghost"
              label={title}
              data-pf-jump={id}
              onClick={() => document.getElementById(`pf-${id}`)?.scrollIntoView({ block: "start" })}
            />
          ))}
          {S.pick ? <MarkBar key={p.id} K={K} id={S.pick} /> : null}
        </nav>
      ) : null}
      {shown.map(([id, title, count, body]) => (
        <div key={id} id={`pf-${id}`} className="pf-part">
          <Part title={id === "cert" ? "Licenses and certifications" : title} said={id === "about" ? null : count}>
            {body}
          </Part>
        </div>
      ))}
      {empty.length ? <p className="z">Not stated: {empty.join(", ")}</p> : null}
    </div>
  );
}
