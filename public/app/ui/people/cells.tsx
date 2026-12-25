/* How a line of the People table reads: the name, each column, a group, and the card of a phone. */
import type { ReactNode } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Face, Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { O01CO } from "../data.ts";
import { Logo } from "../need-parts.tsx";
import { O01NEEDPAGE } from "../screen-need.ts";
import { CopyPhoto } from "../person/parts.tsx";
import { NoContact, None, Pill, Profile, StepPill, Text, Tokens, Two } from "../table/cells.tsx";
import type { Col } from "../table/model.ts";
import type { Draw } from "../table/table.tsx";
import { HERE, about, crmSaid } from "./columns.ts";
import { CP } from "./copy.ts";
import {
  best,
  data,
  furthestEver,
  inCrm,
  inSequence,
  isReal,
  lastOf,
  longDay,
  mode,
  noContact,
  ownerOf,
  page,
  sequencesOf,
  sourceOf,
  sources,
  steps
} from "./members.ts";
import { cuts, dayOf, freeOn, initials, stateTone } from "./said.ts";
import type { Place, Row } from "./types.ts";

/** a text with the letters the search found marked */
const Found = ({ children }: { children: string }) =>
  mode.copy && CP.words.length
    ? // biome-ignore lint/suspicious/noArrayIndexKey: the same letters can stand twice in a text
      cuts(children, CP.words).map(([t, hit], i) => (hit ? <mark key={`${i}${t}`}>{t}</mark> : t))
    : children;

/** the picture of a line: the photo of the CRM copy, asked once the line is in view, or the person's initials */
export const Photo = ({ K, r, size, lazy }: { K: App; r: Row; size: number; lazy?: boolean }) =>
  r.line || !r.p ? (
    <CopyPhoto
      id={String(r.line?.id ?? r.id)}
      photo={r.line?.photo}
      letters={initials(about.name(r))}
      name={about.name(r)}
      size={size}
      lazy={lazy}
    />
  ) : (
    <Html html={K.av(r.p, size)} />
  );

/** a score as a ring; a person without one says why */
export const Points = ({ of: { sc, nc }, size = 28 }: { of: Pick<Place, "sc" | "nc">; size?: number }) =>
  sc == null ? (
    <small className="z" data-tip={nc ? "The criteria of the need are not confirmed" : "Not scored yet"}>
      {nc ? "No criteria" : "No score"}
    </small>
  ) : (
    <span className="ring" style={{ "--s": `${size}px`, "--v": sc }} data-tip={`Score ${sc} of 100`}>
      <b>{sc}</b>
    </span>
  );

export function State({ K, r }: { K: App; r: Row }) {
  if (r.line?.removedAt) return <span className="z">Gone since {dayOf(r.line.removedAt)}</span>;
  if (about.blocked(K, r)) return <NoContact />;
  const state = about.state(r);
  if (state) return <Pill tone={stateTone(state)} icon="circle-dot" label={state} />;
  return r.line ? <None /> : <None said="Not in the CRM" />;
}

/** the need a line stands in, the newest first, and how many more */
function InNeeds({ K, r }: { K: App; r: Row }) {
  const places = r.m ? [r.m] : about.places(K, r),
    [m] = places,
    n = m && data(K).needs[m.n];
  if (!n) return <None said="No need yet" />;
  const all = places
    .map(x => {
      const y = data(K).needs[x.n];
      return `${y.need}, ${y.client}: ${steps()[x.s]}${x.sc == null ? "" : `, score ${x.sc}`}`;
    })
    .join("\n");
  return (
    <span className="ms-ic" data-pp-nds={all} title={all}>
      <Logo K={K} n={n} size="xs" />
      <span>{n.need}</span>
      <span className="pp-step">
        <Icon name={O01NEEDPAGE.SIC[m.s]} size={12} />
      </span>
      {places.length > 1 ? <small className="num">+{places.length - 1}</small> : null}
    </span>
  );
}

function Owner({ K, r }: { K: App; r: Row }) {
  const name = about.owner(K, r),
    who = r.p && !r.line ? ownerOf(K, r.p) : null,
    face = { i: initials(name), ...who, n: name };
  if (!name) return <None said="No owner" />;
  return (
    <span className="ms-ic" title={name}>
      <Face who={face} />
      <span>
        <Found>{name}</Found>
      </span>
    </span>
  );
}

/** the column "CRM record" of a person the app holds */
function Crm({ K, r }: { K: App; r: Row }) {
  if (!r.p || !inCrm(K, r.p)) return <None said="Not in the CRM" />;
  const { no, since } = crmSaid(K, r.p, isReal(K));
  return <Two a={no} b={since && `since ${since}`} />;
}

function cell(K: App, c: Col<Row>, r: Row): ReactNode {
  const p = r.p,
    { id } = c;
  switch (id) {
    case "state":
      return <State K={K} r={r} />;
    case "avail":
      return <Text>{freeOn(r.line?.availability)}</Text>;
    case "since":
      return <Text>{longDay(r.line?.since)}</Text>;
    case "upd":
      return <Text>{longDay(r.line?.updatedAt && String(r.line.updatedAt))}</Text>;
    case "title":
      return about.title(r) ? (
        <span title={about.title(r)}>
          <Found>{about.title(r)}</Found>
        </span>
      ) : (
        <None />
      );
    case "skills":
      return <Tokens xs={about.skills(r)} first={mode.copy ? CP.words : []} most={c.w > 280 ? 4 : 2} />;
    case "lang":
      return <Tokens xs={about.languages(r)} />;
    case "loc":
      return <Text>{about.city(K, r)}</Text>;
    case "exp":
      return <Text>{about.years(r)}</Text>;
    case "company": {
      const name = about.company(r);
      return name ? (
        <span className="ms-ic">
          <Html html={O01CO(K, name, p?.positions?.[0]?.website)} />
          <Text>{name}</Text>
        </span>
      ) : (
        <None />
      );
    }
    case "needs":
      return <InNeeds K={K} r={r} />;
    case "best":
      return <Points of={about.best(K, r)} />;
    case "status":
      return about.places(K, r).length ? <StepPill v={steps()[about.step(K, r)]} /> : <None said="No need yet" />;
    case "count":
      return about.places(K, r).length || <span className="z">0</span>;
    case "owner":
      return <Owner K={K} r={r} />;
    case "source":
    case "src": {
      const s = sources()[r.line || !p ? "CRM" : sourceOf(K, p)];
      return (
        <span className="ms-ic">
          <Icon name={s.icon} />
          <span>{s.label}</span>
        </span>
      );
    }
    case "last": {
      const l = p && lastOf(K, p, r.m?.s ?? furthestEver(K, p));
      return l?.when ? <Two a={l.said} b={l.when} /> : <None said="No message yet" />;
    }
    case "seq":
      return p && inSequence(K, p) ? (
        <Pill tone="sky" icon="workflow" label={sequencesOf(p)[0]?.name ?? "In a sequence"} />
      ) : (
        <None said="Not in a sequence" />
      );
    case "crm":
      return <Crm K={K} r={r} />;
  }
  return <Text>{[c.v(r)].flat().filter(Boolean).join(", ")}</Text>;
}

const Name = ({ K, r }: { K: App; r: Row }) => {
  const name = about.short(r),
    from = r.line?.linkedinFrom ?? r.p?.linkedinFrom;
  return (
    <span className="ms-twho">
      <Photo K={K} r={r} size={30} lazy />
      <span>
        <Press label={name} className="ms-open" data-tip={name} onClick={() => page.T?.spec.open(r.id)}>
          <Found>{name}</Found>
        </Press>
        <small>
          <Found>{about.title(r) || about.city(K, r)}</Found>
        </small>
      </span>
      {mode.copy && !r.line ? (
        <span className="ms-tdb" role="img" aria-label={HERE()} data-tip={HERE()}>
          <Icon name="cloud-off" />
        </span>
      ) : null}
      {!mode.copy && r.p && noContact(K, r.p) ? <NoContact /> : null}
      <Profile
        of={name}
        href={r.line ? r.line.linkedin : r.p?.linkedin}
        from={from === "crm" ? ", from the CRM" : from === "file" ? ", from their CV" : ""}
      />
    </span>
  );
};

export const drawPeople = (K: App): Draw<Row> => ({
  name: r => <Name K={K} r={r} />,
  cell: (c, r) => cell(K, c, r),
  value(c, v) {
    if (c.id === "status" && steps().includes(v)) return <StepPill v={v} />;
    if (c.id !== "needs") return undefined;
    const n = data(K).needs.find(x => x.need === v);
    return n ? (
      <span className="ms-ic">
        <Logo K={K} n={n} size="xs" />
        <b>{n.need}</b>
        <small>{n.client}</small>
      </span>
    ) : undefined;
  }
});

/** what a group says of its people: their average score */
export function Average({ K, rows }: { K: App; rows: Row[] }) {
  const known = rows.map(r => about.best(K, r).sc).filter(s => s != null);
  return known.length ? (
    <small>average score {Math.round(known.reduce((a, b) => a + b, 0) / known.length)}</small>
  ) : null;
}

/** a line on a phone: who, the score, where they stand */
export const PersonCard = ({ K, r }: { K: App; r: Row }) => {
  const score = best(about.places(K, r)),
    city = about.city(K, r),
    skills = about.skills(r);
  return (
    <div className="ms-tcard">
      <Name K={K} r={r} />
      {score.sc == null ? <span /> : <Points of={score} size={34} />}
      <span className="pp-two wide">
        {(r.line || mode.copy) && about.stated(K, r) ? <State K={K} r={r} /> : null}
        {about.places(K, r).length ? (
          <InNeeds K={K} r={r} />
        ) : (
          <>
            {city ? <span>{city}</span> : null}
            {skills.length ? <Tokens xs={skills} first={mode.copy ? CP.words : []} /> : null}
          </>
        )}
      </span>
    </div>
  );
};
