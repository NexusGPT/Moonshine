/* The window Find similar: the profiles to copy, what is taken from them, how deep the search goes, how many people and what it costs. */
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { IconButton } from "@astryxdesign/core/IconButton";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Token } from "@astryxdesign/core/Token";
import type { SimSeed } from "../../../../src/screen-types-search.ts";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Html, Icon, Press, Score } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { O01RUNMAX } from "../screen-search-read.ts";
import { NoContact } from "../table/cells.tsx";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { nrm } from "./lists.ts";
import { AtMost } from "./read-box.tsx";
import {
  SPP,
  SPU,
  SP_SEEDS,
  addPasted,
  addPerson,
  addResume,
  addValues,
  dropSeed,
  dropValue,
  setDepth,
  setMax,
  spCost,
  spDsent,
  spHandle,
  spNeedPeople,
  spOut,
  spPerson,
  spS,
  spVals,
  spWhy,
  stepMax,
  swWhy,
  takePart
} from "./similar.ts";
import { data, fmt } from "./state.ts";
import type { SimSet } from "./types.ts";
import { TEXT_FILES } from "./visit.ts";

const nameOf = (p: Person) => p.short || p.name || "Not stated";
const barred = (K: App, p: Person) => !data(K).canContact(p);

const CV_SAID: { [state: string]: string } = {
  reading: "being read",
  down: "the sentence service did not answer: not read",
  not: "not read here: this window reads a text file only"
};
function Seed({ K, z, i }: { K: App; z: SimSeed; i: number }) {
  const p = z.t === "p" ? spPerson(K, z.id) : null,
    why = swWhy(K, z),
    read = z.f?.length ?? 0;
  if (z.t === "p" && !p) return null;
  return (
    <li data-sp-seed={z.t}>
      {p ? <Html html={K.av(p, 32)} /> : <Icon name={z.t === "li" ? "linkedin" : "file-text"} size={18} />}
      <span className="sch-who">
        <b>{p ? nameOf(p) : z.t === "li" ? `${APPSERVICE.searchHead} profile` : z.name || "Resume"}</b>
        <small>
          {p
            ? p.current || "Not stated"
            : z.t === "li"
              ? `linkedin.com/in/${spHandle(z.url) ?? ""}`
              : `Resume · ${CV_SAID[z.st ?? ""] ?? (read ? `read: ${read} ${read === 1 ? "value" : "values"} found` : "read: nothing found")}`}
        </small>
        {why ? (
          <small className="w" data-o01sw-why="">
            {why}
          </small>
        ) : null}
      </span>
      {p && barred(K, p) ? <NoContact /> : null}
      {p ? <Score of={p} /> : null}
      <IconButton
        size="sm"
        variant="ghost"
        label="Remove this profile"
        tooltip="Remove"
        icon={<Icon name="x" />}
        data-sp-unseed={i}
        onClick={() => dropSeed(K, i)}
      />
    </li>
  );
}

/** the people of the app, by name, under the button that opened it */
function Find({ K, s }: { K: App; s: SimSet }) {
  const q = nrm(SPU.find || ""),
    seeds = new Set(s.seeds.map(z => z.id)),
    list = K.P.filter(p => p.id != null && !seeds.has(p.id) && nrm(p.short || p.name || "").includes(q)).slice(0, 6),
    label = `Find a person of ${APPBRAND.name}`;
  return (
    <div className="sch-find" data-sp-flist="">
      <TextInput
        size="sm"
        label={label}
        isLabelHidden
        hasAutoFocus
        startIcon={<Icon name="search" />}
        placeholder={label}
        value={SPU.find ?? ""}
        data-sp-fq=""
        onChange={v => {
          SPU.find = v;
          K.redraw();
        }}
      />
      {list.map(p => (
        <Press key={p.id} label={`Add ${nameOf(p)}`} data-sp-fadd={p.id} onClick={() => addPerson(K, String(p.id))}>
          <Html html={K.av(p, 22)} />
          <b>{nameOf(p)}</b>
          <small>{p.current || "Not stated"}</small>
          <Icon name="plus" />
        </Press>
      ))}
      {list.length ? null : (
        <small>
          {K.P.length
            ? `No person of ${APPBRAND.name} has this name.`
            : `No person in ${APPBRAND.name} yet. People found by a search, or added from the CRM, show here.`}
        </small>
      )}
    </div>
  );
}

/** one part of what is taken from the profiles: its values, one more, or not used at all */
function Part({ K, s, part, values }: { K: App; s: SimSet; part: (typeof SPP)[number]; values: string[] }) {
  const [id, label, , one] = part,
    [typed, setTyped] = useState<string | null>(null),
    off = !!s.off[id];
  return (
    <div className="sch-part" data-sp-ed={id}>
      {values.map(v => (
        <span key={v} data-sp-v={v}>
          <Token
            size="sm"
            label={v}
            isDisabled={off}
            endContent={
              <Press label={`Remove ${v}`} data-sp-vrm="" onClick={() => dropValue(K, id, v)}>
                <Icon name="x" size={12} />
              </Press>
            }
          />
        </span>
      ))}
      {!values.length && !off ? <small>{spWhy(s)}</small> : null}
      {typed == null ? (
        <Button
          size="sm"
          variant="ghost"
          label={`Add a ${one}`}
          icon={<Icon name="plus" />}
          data-sp-vadd=""
          onClick={() => setTyped("")}
        />
      ) : (
        <input
          className="sch-in"
          // biome-ignore lint/a11y/noAutofocus: it opens because the person asked to type here
          autoFocus
          aria-label={`Add a ${one}`}
          placeholder={id === "years" ? "5 to 12" : `Add a ${one}`}
          value={typed}
          data-sp-vin=""
          onChange={e => setTyped(e.target.value)}
          onKeyDown={e => {
            if (e.key !== "Enter" && e.key !== "Escape") return;
            e.preventDefault();
            e.stopPropagation();
            if (e.key === "Escape" || !typed.trim()) return setTyped(null);
            addValues(K, id, typed);
            setTyped("");
          }}
        />
      )}
      <Button
        className="ms-end"
        size="sm"
        variant="ghost"
        label={`${off ? "Use" : "Do not use"} ${label.toLowerCase()}`}
        data-sp-offpart=""
        onClick={() => takePart(K, id, off)}
      />
    </div>
  );
}

const DOTS = Array.from({ length: 10 }, (_, i) => i + 1).flatMap(k =>
  Array.from({ length: 2 * k + 1 }, (_, i) => ({ k, x: i - k }))
);
/** ten levels under the profiles; each is wider and less close to them */
function Pyramid({ depth }: { depth: number }) {
  const top = 16,
    step = 17,
    y = top + depth * step + step / 2;
  return (
    <div className="sch-pyr" data-sp-pyr="">
      <small>Closest at the top. Each level is wider, and less close to your profiles.</small>
      <svg
        viewBox={`0 0 320 ${top + 10 * step + 14}`}
        role="img"
        aria-label="A pyramid of ten levels. Your profiles are at the top; each level is wider."
      >
        <circle className="sd" cx="160" cy={top} r="5.5" />
        {DOTS.map(({ k, x }) => (
          <circle
            key={`${k} ${x}`}
            className={`lv ${k <= depth ? "on" : ""}`}
            data-k={k}
            cx={160 + x * 13.2}
            cy={top + k * step}
            r="3.2"
          />
        ))}
        <line x1="6" x2="258" y1={y} y2={y} />
        <text x="264" y={y + 4}>
          Depth {depth}
        </text>
      </svg>
    </div>
  );
}

function Cost({ K, s }: { K: App; s: SimSet }) {
  const c = SPU.cost.ans,
    miss = spOut(K, s).filter(x => !x).length,
    cannot = miss
      ? ` ${miss === 1 ? "One profile" : `${fmt(miss)} profiles`} cannot start the search on the server (no ${APPSERVICE.searchName} address).`
      : "";
  if (!c) return "Asking the server for the cost of this search";
  if (c.none) return `The cost shows once a profile with a ${APPSERVICE.searchName} address is in the list.${cannot}`;
  if (c.over)
    return `The similar search of the server takes at most ${fmt(c.over)} profiles: lower the maximum to see its cost.`;
  if (c.down) return `The server did not answer: the cost of this search is not known.${cannot}`;
  if (c.refused) return `The server refused a profile: ${c.refused}. Remove it to run the search.`;
  if (c.places) return c.places;
  if (c.free) return cannot.trim();
  return (
    <>
      At most <b className="num">{fmt(c.ceiling ?? 0)}</b> credits.{cannot}
    </>
  );
}

export function Similar({ K }: { K: App }) {
  const X = data(K),
    s = spS(K),
    values = spVals(K, s),
    full = s.seeds.length >= SP_SEEDS,
    chosen = useRef<HTMLInputElement>(null),
    [pyramid, setPyramid] = useState(false),
    seeds = new Set(s.seeds.map(z => z.id)),
    kept = spNeedPeople(K, X)
      .filter(p => !seeds.has(String(p.id)))
      .slice(0, 3),
    open = SPP.find(p => p[0] === SPU.open);
  /* asked for each change of the settings; the same settings are asked once */
  useEffect(() => spCost(K, s, K.redraw));
  return (
    <div className="sch-form">
      <div className="sch-bar">
        <TextInput
          label="Profile address"
          isLabelHidden
          startIcon={<Icon name="link" />}
          placeholder={`Paste a ${APPSERVICE.searchName} profile address`}
          value={SPU.pq}
          isDisabled={full}
          data-s-pq=""
          onChange={v => {
            SPU.pq = v;
            K.redraw();
          }}
          onEnter={() => addPasted(K)}
        />
        <Button
          variant="secondary"
          label="Find in our people"
          icon={<Icon name="database" />}
          isDisabled={full}
          aria-expanded={SPU.find != null}
          data-sp-find=""
          onClick={() => {
            SPU.find = SPU.find == null ? "" : null;
            K.redraw();
          }}
        />
        <Button
          variant="secondary"
          label="Upload a resume"
          data-tip="A text file (.txt or .md)"
          icon={<Icon name="upload" />}
          isDisabled={full}
          data-s-cv=""
          onClick={() => chosen.current?.click()}
        />
        <input
          ref={chosen}
          type="file"
          hidden
          accept={TEXT_FILES}
          data-sp-file=""
          onChange={e => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) addResume(K, f);
          }}
        />
      </div>
      {SPU.find != null ? <Find K={K} s={s} /> : null}
      <section>
        <Title said={`${s.seeds.length} of ${SP_SEEDS}`}>Profiles to copy</Title>
        {s.seeds.length ? (
          <ul className="sch-seeds">
            {s.seeds.map((z, i) => (
              <Seed key={`${z.t}${z.id ?? z.url ?? z.name}`} K={K} z={z} i={i} />
            ))}
          </ul>
        ) : (
          <EmptyState
            isCompact
            title="No profile yet"
            description={`Paste a ${APPSERVICE.searchName} profile address, find a person of ${APPBRAND.name} or upload a resume as a text file.`}
          />
        )}
        <Html html={X.critLine()} />
        {kept.length ? (
          <div className="sch-toks">
            <small>Kept on this need</small>
            {kept.map(p => (
              <Button
                key={p.id}
                size="sm"
                variant="secondary"
                label={barred(K, p) ? `${nameOf(p)} · Do not contact` : nameOf(p)}
                icon={<Html html={K.av(p, 18)} />}
                endContent={<Icon name="plus" />}
                isDisabled={full}
                data-sp-kept={p.id}
                onClick={() => addPerson(K, String(p.id))}
              />
            ))}
          </div>
        ) : null}
      </section>
      <section>
        <Title said="Click one to change it">What {APPBRAND.name} takes from them</Title>
        <div className="sch-toks">
          {SPP.map(([id, label, icon]) => {
            const v = values[id],
              off = s.off[id];
            return (
              <ToggleButton
                key={id}
                size="sm"
                label={label}
                icon={<Icon name={icon} />}
                isPressed={SPU.open === id}
                aria-expanded={SPU.open === id}
                data-sp-part={id}
                onPressedChange={() => {
                  SPU.open = SPU.open === id ? null : id;
                  K.redraw();
                }}
              >
                {label}{" "}
                {off || !v.length ? (
                  <small data-tip={off ? undefined : spWhy(s)}>{off ? "not used" : "not read"}</small>
                ) : (
                  <b className="num">{id === "years" || (id === "loc" && v.length === 1) ? v[0] : v.length}</b>
                )}
              </ToggleButton>
            );
          })}
        </div>
        {open ? <Part key={open[0]} K={K} s={s} part={open} values={values[open[0]]} /> : null}
        <small data-o01sw-notused="">
          Location and Languages filter the people found. Keywords, Job titles, Industries and Years are not used by
          this search: it finds people like your profiles.
        </small>
      </section>
      <div className="sch-two">
        <section>
          <Title
            said={`${s.depth} of 10`}
            end={
              <IconButton
                size="sm"
                variant="ghost"
                label="What depth means"
                tooltip="What depth means"
                icon={<Icon name="info" />}
                aria-expanded={pyramid}
                data-sp-i=""
                onClick={() => setPyramid(!pyramid)}
              />
            }
          >
            Depth
          </Title>
          <input
            type="range"
            min={1}
            max={10}
            value={s.depth}
            aria-label="Depth"
            data-sp-depth=""
            onChange={e => setDepth(K, Number(e.target.value))}
          />
          <small data-sp-dsent="">{spDsent(s.depth)}</small>
          {pyramid ? <Pyramid depth={s.depth} /> : null}
        </section>
        <section>
          <Title>Profiles at most</Title>
          <div className="sch-step">
            <IconButton
              size="sm"
              variant="secondary"
              label="Fewer profiles"
              icon={<Icon name="minus" />}
              data-sp-minus=""
              onClick={() => setMax(K, stepMax(s.max, false))}
            />
            <AtMost value={s.max} label="Profiles at most" hook={{ "data-sp-max": "" }} take={n => setMax(K, n)} />
            <IconButton
              size="sm"
              variant="secondary"
              label="More profiles"
              icon={<Icon name="plus" />}
              data-sp-plus=""
              onClick={() => setMax(K, stepMax(s.max, true))}
            />
          </div>
          {SPU.over ? (
            <small className="w" data-sp-maxover="" role="status">
              A search takes at most {fmt(O01RUNMAX)} people.
            </small>
          ) : null}
          <small data-sp-cost="">
            <Cost K={K} s={s} />
          </small>
        </section>
      </div>
    </div>
  );
}

export const SimilarFoot = ({ K }: { K: App }) => {
  const s = spS(K);
  return (
    <small data-sp-foot="">
      <b className="num">Up to {fmt(s.max)}</b> people, {s.depth} deep, from {s.seeds.length}{" "}
      {s.seeds.length === 1 ? "profile" : "profiles"}
    </small>
  );
};
