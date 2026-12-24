/* The full profile of a person of a search, over the page: everything the search holds, and how the score is made. */
import { useState, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Token } from "@astryxdesign/core/Token";
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { NoContact } from "../table/cells.tsx";
import { saidOf } from "../verdicts.ts";
import { R, again, data, nameOf, pos, privOf, sc, str, yn } from "./base.ts";
import { bornOf } from "./judged.ts";
import { Contact } from "./contact.tsx";
import { noContact } from "./crm.ts";
import { Free, Ring } from "./marks.tsx";
import { Answers, Fit, Languages, Record } from "./person.tsx";
import { profOf, recent, spanOf } from "./person.ts";
import { openPanel } from "./score.ts";

const None = () => <p className="z">Not stated</p>;

/** each criterion with what it gives, then the sum that makes the score */
function Made({ K, p, v }: { K: App; p: Person; v: number }) {
  const { model: M } = data(K),
    whole = M.scored.reduce((n, c) => n + (M.S.w[c.id] || 0), 0),
    sum = M.scored.reduce((n, c) => n + M.pts(p, c), 0);
  return (
    <>
      <ul className="srs-made">
        {M.crit.map(c => {
          const r = M.read(p, c);
          return (
            <li key={c.id} data-crit-row={c.id}>
              <b>{c.name}</b>
              <span data-mark="">{saidOf(r)}</span>
              <small className="num">
                {c.must
                  ? `Must-have, no weight · ${yn(r)} · ${r.status === "not_met" ? "out of the list" : "stays in the list"}`
                  : `Nice-to-have, ${M.S.w[c.id] || 0}% weight · counts as ${M.counts(p, c)}`}
              </small>
              {c.must ? null : (
                <span className="num" data-pts="">
                  +{M.pts(p, c).toFixed(1)} points
                </span>
              )}
              {r.ev ? <p>{r.ev}</p> : null}
            </li>
          );
        })}
      </ul>
      <p data-sum="">
        Sum of the points <b className="num">{sum.toFixed(1)}</b> of {whole}
        {whole === 100 ? "" : `, × 100 ÷ ${whole}`}. Match{" "}
        <b className="num" data-match="">
          {v}
        </b>{" "}
        out of 100.
        {whole && Math.round((sum * 100) / whole) !== v ? ` A must-have fails, so the match is ${v}.` : ""}
      </p>
      <small>
        Met counts as 10, likely as 7, not stated as {M.S.neutral}, not met as 0. Points = weight × that number ÷ 10.
      </small>
      <Button
        size="sm"
        variant="ghost"
        label="How this is computed"
        icon={<Icon name="scale" />}
        data-go="o01-criteria"
        data-arg={`p=${encodeURIComponent(p.id)}`}
      />
    </>
  );
}

const Past = ({ of }: { of: { title: string; under: string; text?: string }[] }) =>
  of.length ? (
    <ul className="srs-past">
      {of.map((x, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two lines of a career can read the same
        <li key={i}>
          <b>{x.title}</b>
          <small>{x.under}</small>
          {x.text ? <p>{x.text}</p> : null}
        </li>
      ))}
    </ul>
  ) : (
    <None />
  );

export function FullProfile({ K, S, p }: { K: App; S: SearchRec; p: Person }) {
  const [all, setAll] = useState(false),
    f = profOf(p),
    v = sc(K, p),
    born = bornOf(privOf(p)),
    [now] = pos(p),
    jobs = recent(f.ps),
    facts: [string, ReactNode][] = [
      ["Place", p.location || K.city(p) || "Not stated"],
      ["Experience", p.years_total == null ? "Not stated" : `${p.years_total} years`],
      ["Languages", f.lg.length ? <Languages key="lang" of={f.lg} /> : "Not stated"],
      [
        "Person",
        born.text ? (
          <span key="born" title={born.date} data-pdl-facts="">
            {born.text}
          </span>
        ) : null
      ],
      ["Source", p.pdl ? "The paid people search" : p.bo ? "In CRM" : "The people of the app"],
      ["Found by", `${nameOf(S)}, ${S.foundAt(p)}`]
    ],
    shut = () => {
      R.full = false;
      again(K);
    };
  return (
    <Window
      title={p.name || p.short || "Name not stated"}
      sub={
        [now?.title || p.headline, now?.company].map(str).filter(Boolean).join(" at ") ||
        str(p.current) ||
        "Role not stated"
      }
      width={980}
      className="srs-full"
      onClose={shut}
      footer={<Answers K={K} p={p} />}
    >
      <div className="srs-whole" data-sr-fullbox="">
        <div>
          <Record K={K} S={S} p={p} />
          <section data-sec="about">
            <Title>About</Title>
            {f.about ? <p className="srs-text">{f.about}</p> : <None />}
          </section>
          <section data-sec="exp">
            <Title said={jobs.length || undefined}>Experience</Title>
            <Past
              of={jobs.map(x => ({
                title: x.title || "Role not stated",
                under: [x.company, spanOf(x.from, x.to), x.location].filter(Boolean).join(" · "),
                text: str(x.description)
              }))}
            />
          </section>
          <section data-sec="edu">
            <Title>Education</Title>
            <Past
              of={recent(f.ed).map(x => {
                const degree = [x.degree, x.field].filter(Boolean).join(", ");
                return {
                  title: degree || x.school || "Not stated",
                  under: [degree ? x.school : "", spanOf(x.from, x.to)].filter(Boolean).join(" · ")
                };
              })}
            />
          </section>
          <section data-sec="skills">
            <Title said={f.sk.length || undefined}>Skills</Title>
            {f.sk.length ? (
              <p className="srs-tokens">
                {f.sk.slice(0, all ? undefined : 12).map(x => (
                  <Token key={x} size="sm" label={x} />
                ))}
                {f.sk.length > 12 && !all ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    label={`${f.sk.length - 12} more`}
                    data-sr-skall=""
                    onClick={() => setAll(true)}
                  />
                ) : null}
              </p>
            ) : (
              <None />
            )}
          </section>
        </div>
        <div>
          <div className="srs-who">
            <Html html={K.av(p, 64)} />
            {noContact(K, p) ? <NoContact /> : null}
            {p.open_to_work === true ? <span data-otw="">Open to work</span> : null}
            <Free p={p} />
          </div>
          <MetadataList columns="single" label={{ position: "start", width: 104 }}>
            {facts
              .filter(([, x]) => x)
              .map(([l, x]) => (
                <MetadataListItem key={l} label={l}>
                  {x}
                </MetadataListItem>
              ))}
          </MetadataList>
          <section data-sec="match">
            <Title end={v == null ? undefined : <Ring K={K} p={p} size={46} />}>Match with this need</Title>
            {v == null ? (
              <div className="srs-none">
                <p>
                  <b>Not scored yet.</b> The need has no confirmed assessment criteria.
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  label="Set the criteria"
                  icon={<Icon name="scale" />}
                  data-sr-setcrit=""
                  onClick={() => openPanel(K, S)}
                />
              </div>
            ) : (
              <Made K={K} p={p} v={v} />
            )}
          </section>
          <Fit p={p} />
          {p.lite && !p.vendor ? null : (
            <section data-sec="contact">
              <Title>Contact</Title>
              <Contact K={K} S={S} p={p} />
            </section>
          )}
        </div>
      </div>
    </Window>
  );
}
