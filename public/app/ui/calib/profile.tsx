/* A candidate as the calibration shows them, without a name until it is asked for: what the AI read, then their record. A section the
   record lacks is left out. */
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import type { App } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { Logo } from "../need-parts.tsx";
import { score } from "./engine.ts";
import type { Config, Profile, Weights } from "./types.ts";

type Shown = { K: App; p: Profile; cfg: Config; weights: Weights; blind: boolean; label: string; single?: boolean };

/** a text of a few lines, and the rest of it at a click */
function Long({ text, lines }: { text: string; lines: number }) {
  const el = useRef<HTMLParagraphElement>(null),
    [open, setOpen] = useState(false),
    [cut, setCut] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another text is measured again
  useLayoutEffect(() => {
    const p = el.current;
    if (p && !open) setCut(p.scrollHeight > p.clientHeight + 1);
  }, [text, open]);
  return (
    <>
      <p ref={el} className="cal-long" style={open ? undefined : { WebkitLineClamp: lines }}>
        {text}
      </p>
      {cut || open ? (
        <Button
          size="sm"
          variant="ghost"
          className="ms-lnk cal-more"
          label={open ? "less" : "more"}
          aria-expanded={open}
          data-cd-more=""
          onClick={() => setOpen(!open)}
        />
      ) : null}
    </>
  );
}

/** what the AI read: closed it says the match, open each criterion with the words it rests on */
function Assessment({ p, cfg, weights, single }: Shown) {
  const [open, setOpen] = useState(false);
  if (p.unread)
    return (
      <p className="cal-asm" data-unread="">
        <Icon name="scan-eye" /> Not read by the AI yet: judge on the profile
      </p>
    );
  const match = Math.round(score(p, weights)),
    met = (id: string) => p.musts?.[id] !== false,
    unread = (id: string) => p.scores[id] == null || cfg.people.every(q => !((q.scores[id] ?? 0) > 0)),
    proof = (id: string, none: boolean) => {
      const said = p.proof?.[id] ?? [];
      if (said.length)
        return (
          <small>
            {said
              .slice(0, 4)
              .map(s => `“${s}”`)
              .join(", ")}
          </small>
        );
      return none ? <small>Nothing in this profile names it</small> : null;
    };
  return (
    <div className="cal-asm" data-asm="">
      <Press
        label={`Current assessment, ${match}% match`}
        aria-expanded={open}
        data-asm-row=""
        onClick={() => setOpen(!open)}
      >
        <span>Current assessment</span>
        <b className="num" data-match={match}>
          {match}% match
        </b>
        <ProgressBar label="Match" isLabelHidden value={match} />
        {cfg.musts.map(m => (
          <span key={m.id} className={met(m.id) ? "" : "w"} data-tip={`${m.name}: ${met(m.id) ? "yes" : "no"}`}>
            <Icon name={met(m.id) ? "check" : "x"} />
          </span>
        ))}
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </Press>
      {open ? (
        <div data-asm-body="">
          <ul>
            {cfg.musts.map(m => (
              <li key={m.id} data-must={m.id}>
                <span>{m.name}</span>
                <b>{met(m.id) ? "Yes" : "No"}</b>
                {proof(m.id, !met(m.id))}
              </li>
            ))}
            {cfg.criteria.map(c => (
              <li key={c.id} data-crit={c.id}>
                <span>{c.name}</span>
                {unread(c.id) ? (
                  <span className="z" data-unread="">
                    not read yet
                  </span>
                ) : (
                  <b className="num">{p.scores[c.id] * 10}%</b>
                )}
                <small className="num">counts for {weights[c.id] ?? 0}%</small>
                {unread(c.id) ? null : proof(c.id, !p.scores[c.id])}
              </li>
            ))}
          </ul>
          <small>
            The match is each criterion's percent times what it counts for.{" "}
            {single ? "Only approved changes affect your weights." : "It changes with every answer."}
          </small>
        </div>
      ) : null}
    </div>
  );
}

/** an About that names the person would show the name */
const named = (p: Profile) =>
  (p.name ?? "")
    .toLowerCase()
    .split(/[^a-z\u00c0-\u024f]+/)
    .some(w => w.length > 2 && (p.about ?? "").toLowerCase().includes(w));

export function Candidate(props: Shown) {
  const { K, p, blind, label } = props,
    who = (!blind && p.name) || label,
    skills = p.skills ?? [],
    where = [p.place, p.years].filter(Boolean).join(" · "),
    section = (name: string, title: string, body: React.ReactNode) =>
      body ? (
        <section data-section={name}>
          <Heading level={3}>{title}</Heading>
          {body}
        </section>
      ) : null,
    lines = (list?: string[]) =>
      list?.length ? (
        <ul>
          {list.map(t => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      ) : null;
  return (
    <article className="cal-p" aria-label={who} data-person={p.id}>
      <header>
        <Heading level={2} data-pk-name="">
          {who}
        </Heading>
        {p.title ? <p>{p.title}</p> : null}
        {where ? <small>{where}</small> : null}
        <Assessment {...props} />
      </header>
      {section("about", "About", p.about && !(blind && named(p)) ? <Long text={p.about} lines={4} /> : null) ??
        (p.about ? null : (
          <p className="z" data-section="about">
            No About in this profile
          </p>
        ))}
      {section(
        "exp",
        "Experience",
        p.roles?.length ? (
          <ul className="cal-roles">
            {p.roles.map(r => (
              <li key={`${r.t}${r.c}${r.y}`}>
                <Logo K={K} n={{ client: r.c || r.t || "", clientId: null, domain: "", tone: "soft" }} size="sm" />
                <div>
                  <b>{r.t || r.c}</b>
                  <small>{[r.t && r.c, r.y].filter(Boolean).join(" · ")}</small>
                  {r.d ? <Long text={r.d} lines={2} /> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null
      )}
      {section("edu", "Education", lines(p.edu))}
      {section(
        "skills",
        "Skills",
        skills.length ? (
          <p>
            {skills.slice(0, 12).join(" · ")}
            {skills.length > 12 ? <span className="z"> and {skills.length - 12} more</span> : null}
          </p>
        ) : null
      )}
      {section("lang", "Languages", p.langs?.length ? <p>{p.langs.join(" · ")}</p> : null)}
    </article>
  );
}
