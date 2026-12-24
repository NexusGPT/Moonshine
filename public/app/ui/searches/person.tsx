/* A person of the open search beside the list: why they are here, how they read on the criteria, and what the search holds of them. */
import type { ReactNode } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Token } from "@astryxdesign/core/Token";
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Side, Walk } from "../../_kit/react/side.tsx";
import { NoContact, Pill, StepPill } from "../table/cells.tsx";
import { saidOf } from "../verdicts.ts";
import { APPSERVICE, APPWORDS } from "../words.ts";
import { EV, R, again, data, nameOf, pid, pst, sc, str } from "./base.ts";
import { canAsk, isWhole, reachOf } from "./contact.ts";
import { Contact } from "./contact.tsx";
import { noContact } from "./crm.ts";
import { Ring } from "./marks.tsx";
import { fitOf } from "./judged.ts";
import { inNeed } from "./need-add.ts";
import { addPerson, closePerson, skip, step, widenBy } from "./people-moves.ts";
import { walk } from "./people-table.ts";
import { cap, profOf, recent, spanOf } from "./person.ts";
import { RNF, loadRn } from "./reads.ts";
import { isWd, profileOf } from "./widen.ts";

type Of = { K: App; S: SearchRec; p: Person };
const Part = ({ id, name, children }: { id: string; name: string; children: ReactNode }) => (
  <section data-psec={id}>
    <h3>{name}</h3>
    {children}
  </section>
);

/** what the people search says of the person: never the app's score, never added to it */
export function Fit({ p }: { p: Person }) {
  const f = fitOf(p);
  if (!f) return null;
  return (
    <Part id="fit" name="Search fit">
      <div data-search-fit="">
        {f.score == null ? null : (
          <p>
            <b className="num" data-search-fit-score="">
              {f.score}
            </b>{" "}
            <small>out of 100, from {APPSERVICE.search}</small>
          </p>
        )}
        {f.reason ? <p data-search-fit-reason="">{f.reason}</p> : null}
        <ul className="nd-reads">
          {f.checks.map(c => (
            <li key={c.label} data-search-fit-check={c.verdict} data-tip={c.hint}>
              <span className={`nd-mk t-${c.tone}`}>
                <Icon name={c.icon} size={12} />
              </span>
              <span>{c.label}</span>
              <small>{c.text}</small>
              {c.preferred ? <small>preferred</small> : null}
            </li>
          ))}
        </ul>
      </div>
    </Part>
  );
}

/** the full record of a person comes after the list: what is said while it is read, and when it cannot be */
export function Record({ K, S, p }: Of) {
  const whole = isWhole(p),
    at = whole ? RNF.get(p.id) || "wait" : S.fullState;
  if (!p.lite && !(whole && at === "fail")) return null;
  if (at !== "fail")
    return (
      <p className="z" data-full-state="wait" role="status">
        Loading the full record of this person.
      </p>
    );
  return (
    <Banner
      status="warning"
      title="The full record of this person could not be loaded"
      description="Shown: what the list holds."
      data-full-state="fail"
      endContent={
        whole ? (
          <Button
            size="sm"
            variant="secondary"
            label="Try again"
            data-rn-refull={p.id}
            onClick={() => {
              RNF.delete(p.id);
              loadRn(K, S, p);
              again(K);
            }}
          />
        ) : undefined
      }
    />
  );
}

/** one search of every match, made from this profile; nothing runs before the click */
function Similar({ K, S, p }: Of) {
  if (!isWd(S) || !p.pdl || S.at == null || isWhole(p)) return null;
  const f = profileOf(p),
    level = f.level && (/level$/i.test(f.level) ? cap(f.level) : `${cap(f.level)} level`),
    says = [f.title, level, cap(f.industry), f.place, ...f.skills.slice(0, 2)].map(str).filter(Boolean);
  return (
    <Part id="similar" name="Find similar">
      <p className="srs-tokens">
        {says.map(v => (
          <Token key={v} size="sm" label={v} />
        ))}
      </p>
      <Button
        size="sm"
        variant="secondary"
        label="Find similar"
        icon={<Icon name="users-round" />}
        data-tip="Runs one search of every match, made from this profile. Nothing runs before this click"
        data-wd-simgo={pid(K, p)}
        onClick={() => widenBy(K, "similar", p.name || p.short || "", p)}
      />
    </Part>
  );
}

function Readings({ K, p }: Pick<Of, "K" | "p">) {
  const { model: M } = data(K);
  if (sc(K, p) == null) return null;
  return (
    <>
      <h3>Assessment criteria</h3>
      <ul className="nd-reads">
        {M.crit.map(c => {
          const r = M.read(p, c),
            [, tone, icon] = EV[r.status] || EV.not_stated;
          return (
            <li key={c.id} data-reading="">
              <span className={`nd-mk t-${tone}`}>
                <Icon name={icon} size={12} />
              </span>
              <b title={c.def || c.name}>{c.name}</b>
              <small className="num">{saidOf(r)}</small>
              {c.must ? (
                <Badge className="ms-ink" label="Must-have" />
              ) : (
                <span className="num" data-tip={`Points in the score of 100, at a weight of ${M.S.w[c.id]}%`}>
                  +{M.pts(p, c).toFixed(1)}
                </span>
              )}
              {r.ev ? <p>{r.ev}</p> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const openFull = (K: App) => {
  R.full = true;
  again(K);
};
/** what the search holds: the last three jobs, two schools, twelve skills; the full profile holds the rest */
function Holds({ K, S, p }: Of) {
  const f = profOf(p),
    jobs = recent(
      f.ps.filter(x => str(x.company) || x.from || x.to || str(x.description) || str(x.title) !== str(p.headline))
    ).slice(0, 3),
    schools = recent(f.ed).slice(0, 2),
    r = p.pdl ? reachOf(p, S.runId) : null,
    reach = !!r && (isWhole(p) || canAsk(p, S.runId) || r.mails.length + r.phones.length + r.links.length > 0),
    any = f.about || jobs.length || schools.length || f.sk.length || f.lg.length || reach;
  if (!any)
    return p.lite ? null : (
      <p className="z" data-pempty="">
        The search gave no more than this for this person.
      </p>
    );
  return (
    <div data-pv={p.id}>
      {f.about ? (
        <Part id="about" name="About">
          <p className="srs-about">{f.about}</p>
        </Part>
      ) : null}
      {jobs.length ? (
        <Part id="exp" name="Experience">
          <ul className="srs-past">
            {jobs.map((x, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: two jobs can read the same
              <li key={i}>
                <b>{x.title || "Role not stated"}</b>
                <small>{[x.company, spanOf(x.from, x.to), x.location].filter(Boolean).join(" · ")}</small>
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
      {schools.length ? (
        <Part id="edu" name="Education">
          <ul className="srs-past">
            {schools.map((x, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: two degrees can read the same
              <li key={i}>
                <b>{x.school || "School not stated"}</b>
                <small>{[x.degree, x.field, spanOf(x.from, x.to)].filter(Boolean).join(" · ")}</small>
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
      {f.sk.length ? (
        <Part id="skills" name="Skills">
          <p className="srs-tokens">
            {f.sk.slice(0, 12).map(x => (
              <Token key={x} size="sm" label={x} />
            ))}
            {f.sk.length > 12 ? <small title={f.sk.slice(12).join(", ")}>+{f.sk.length - 12}</small> : null}
          </p>
        </Part>
      ) : null}
      {f.lg.length ? (
        <Part id="lang" name="Languages">
          <p className="srs-tokens">
            <Languages of={f.lg} />
          </p>
        </Part>
      ) : null}
      {reach ? (
        <Part id="contact" name="Contact">
          <Contact K={K} S={S} p={p} />
        </Part>
      ) : null}
      <Press label="Full profile" className="ms-lnk" data-sr-full="" onClick={() => openFull(K)}>
        Full profile
      </Press>
    </div>
  );
}
export const Languages = ({ of }: { of: { name: string; level?: string }[] }) => (
  <>
    {of.map(l => (
      <Token
        key={l.name}
        size="sm"
        label={l.level ? `${l.name}, ${l.level.toLowerCase().replace(/_/g, " ")}` : l.name}
      />
    ))}
  </>
);

/** the two answers to a person: skip them, or put them in the need; a must-have that fails is asked about first */
export function Answers({ K, p }: Pick<Of, "K" | "p">) {
  const i = pid(K, p);
  if (R.askAdd === i)
    return (
      <span className="srs-ask" data-ask-add="">
        <small>{p.short} fails a must-have.</small>
        <Button
          size="sm"
          variant="ghost"
          label="Cancel"
          data-sr-add-no=""
          onClick={() => {
            R.askAdd = null;
            again(K);
          }}
        />
        <Button
          size="sm"
          variant="primary"
          label="Add anyway"
          data-sr-add-yes={i}
          onClick={() => addPerson(K, i, true)}
        />
      </span>
    );
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        label="Skip"
        icon={<Icon name="minus" />}
        data-tip="Skip  X"
        data-sr-skip={i}
        onClick={() => skip(K)}
      />
      {inNeed(K, p) ? (
        <Pill tone="mute" icon="check" label="In the need" />
      ) : (
        <Button
          size="sm"
          className="ms-end"
          variant="primary"
          label="Add to the need"
          icon={<Icon name="bookmark" />}
          data-tip="Add to the need  S"
          data-sr-add={i}
          onClick={() => addPerson(K, i)}
        />
      )}
    </>
  );
}

export function PersonPanel({ K, S, p }: Of) {
  const i = pid(K, p),
    ids = walk(),
    at = pst(K, p),
    name = p.short || p.name || "Name not stated";
  return (
    <Side
      key={p.id}
      className="person"
      label={name}
      mark={<Html html={K.av(p, 40)} />}
      title={name}
      sub={p.current}
      end={<Ring K={K} p={p} size={34} of={S} />}
      onClose={() => closePerson(K)}
      bar={
        <>
          {at >= 1 ? (
            <StepPill v={APPWORDS.stages[at]} />
          ) : inNeed(K, p) ? (
            <StepPill v={APPWORDS.stage(1)} />
          ) : (
            <Pill tone="info" icon="search" label="In this search" />
          )}
          {noContact(K, p) ? <NoContact /> : null}
          <small className="ms-ic">
            <Icon name="map-pin" size={12} />
            {K.city(p)}
          </small>
          <Walk at={ids.indexOf(i)} of={ids.length} by={d => step(K, d)}>
            <Button
              size="sm"
              variant="ghost"
              isIconOnly
              label="Open the full profile"
              icon={<Icon name="maximize-2" />}
              data-sr-full=""
              onClick={() => openFull(K)}
            />
          </Walk>
        </>
      }
      footer={<Answers K={K} p={p} />}
    >
      <div className="nd-sidebody">
        {sc(K, p) != null && p.reason ? <p>{p.reason}</p> : null}
        <p className="srs-found">
          Found by {nameOf(S)}, {S.foundAt(p)}
          {S.isNew(p) ? <Badge variant="info" label="New" /> : null}
        </p>
        <Fit p={p} />
        <Similar K={K} S={S} p={p} />
        <Readings K={K} p={p} />
        <Record K={K} S={S} p={p} />
        <Holds K={K} S={S} p={p} />
      </div>
    </Side>
  );
}
