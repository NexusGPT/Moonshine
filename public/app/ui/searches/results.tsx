/* The people of the open search in the big table of the app (table/): how each column reads, what is done to the ticked ones, and the
   lines under it. */
import { useState } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Token } from "@astryxdesign/core/Token";
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { plus } from "../../_kit/react/page.tsx";
import { O01CO } from "../data.ts";
import { SaidLine } from "../missing.tsx";
import { blocked, closed, missing } from "../search-asked.ts";
import { O01RUNMAX } from "../screen-search-read.ts";
import { NoContact, None, Pill, Profile, Text, Tokens, Two } from "../table/cells.tsx";
import type { Col } from "../table/model.ts";
import { BigTable, type Draw } from "../table/table.tsx";
import { APPSERVICE } from "../words.ts";
import { R, again, data, nf, per, pid, pos, str } from "./base.ts";
import { askBulk, bulkOf } from "./contact-bulk.ts";
import { isReading, noContact } from "./crm.ts";
import { code, found, inRole, mail, otw, tel, words } from "./facts.ts";
import { Free, Ring } from "./marks.tsx";
import { model } from "./model.ts";
import { readMore } from "./moves.ts";
import { source } from "./notes.ts";
import { REASONS, matchOf } from "./own.ts";
import { addTicked, widenBy } from "./people-moves.ts";
import { MISS, OUT, education, isRunning, peopleTable, ticked } from "./people-table.ts";
import { nm, profOf } from "./person.ts";
import { isOut, rowsOf } from "./rows.ts";
import { openPanel } from "./score.ts";
import { simOf } from "./similar-run.ts";
import { Miss } from "./strip.tsx";
import { FIRSTL, WK, isWd, labelsOf, wdOf, wdTot } from "./widen.ts";
import { rnOf } from "./why.ts";

/** which search of the list found this person: the first one, or one it was widened by */
function FoundBy({ S, p }: { S: SearchRec; p: Person }) {
  const by = labelsOf(S, p),
    say = (l: string) => {
      if (l === FIRSTL) return "the first search";
      if (l.startsWith("Similar to ")) return l;
      const kind = wdOf(S).runs.find(r => r.label === l)?.kind ?? "";
      return `${(WK[kind]?.[1] ?? "a widen").toLowerCase()} search: ${l}`;
    };
  return (
    <span data-wd-fb="" data-tip={`Found by ${by.map(say).join(". Found by ")}`}>
      {by[0]}
      {by.length > 1 ? ` +${by.length - 1}` : ""}
    </span>
  );
}

function Who({ K, S, p }: { K: App; S: SearchRec; p: Person }) {
  const name = p.short || p.name || "Name not stated",
    wide = isWd(S) && p.pdl,
    langs = profOf(p).lg.map(l => l.name);
  return (
    <span className="ms-twho">
      <Html html={K.av(p, 30)} />
      <span>
        <span className="ms-tname">
          <Press
            label={name}
            className="ms-open"
            data-tip={name}
            onClick={() => peopleTable(K, S).spec.open(pid(K, p))}
          >
            {name}
          </Press>
          {S.isNew(p) ? (
            <span className="nd-new" data-tip="New since the last run">
              {" New "}
            </span>
          ) : null}
        </span>
        <small>
          {wide ? <FoundBy S={S} p={p} /> : null}
          {wide ? " · " : ""}
          {/* a similar search checks the place and the languages: both are said whole */}
          {simOf(K, S)
            ? [str(p.location) || "Place not stated", langs.join(", ")].filter(Boolean).join(" · ")
            : K.city(p)}
          {p.years_total != null && !wide ? ` · ${p.years_total} years` : ""}
        </small>
      </span>
      {noContact(K, p) ? <NoContact /> : null}
      {isReading(p) ? <small data-reading="">reading</small> : null}
      {model(K).inB(p) ? (
        <span className="ms-tdb" role="img" aria-label="Also in the CRM" data-tip="Also in the CRM">
          <Icon name="database" />
        </span>
      ) : null}
      {wide && p.vendor !== "renidly" ? (
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          label={`Find people similar to ${name}`}
          icon={<Icon name="users-round" />}
          data-tip={`Find similar: one search of every person like ${name}`}
          data-wd-sim={pid(K, p)}
          onClick={() => widenBy(K, "similar", p.name || p.short || "", p)}
        />
      ) : null}
      <Profile of={name} href={p.linkedin} />
    </span>
  );
}

const Reached = ({ on, icon, what }: { on: boolean; icon: string; what: string }) => (
  <span
    role="img"
    className={on ? "srs-has" : "z"}
    aria-label={on ? `${what} found` : `No ${what.toLowerCase()} found`}
    data-tip={on ? `${what} found` : `No ${what.toLowerCase()} found`}
    data-contact={`${what.toLowerCase()}-${on ? 1 : 0}`}
  >
    <Icon name={icon} />
  </span>
);

const Reach = ({ p }: { p: Person }) => (
  <span className="srs-reach">
    <Reached on={mail(p)} icon="mail" what="Email" />
    <Reached on={tel(p)} icon="phone" what="Phone" />
  </span>
);

function Cell({ K, S, c, p }: { K: App; S: SearchRec; c: Col<Person>; p: Person }) {
  switch (c.id) {
    case "match": {
      const m = matchOf(S, p);
      if (!m) return <None said="Not ranked" />;
      return (
        <span className="ms-two" data-so-match="">
          <span>
            <b className="num" data-tip="Rank among the best matches">
              {m.r}
            </b>
            {m.cv ? <Token size="sm" label="CV" /> : null}
          </span>
          <small>{(m.k || []).flatMap(k => REASONS[k] ?? []).join(" · ")}</small>
        </span>
      );
    }
    case "status":
      return (
        <span className="srs-two">
          {otw(p) ? <span data-otw="">Open to work</span> : null}
          <Free p={p} />
        </span>
      );
    case "score":
      return <Ring K={K} p={p} size={30} of={S} />;
    case "role": {
      const { title, company, website } = pos(p)[0] || {},
        years = inRole(p);
      return title || company || p.headline ? (
        <span className="ms-two" title={[title || p.headline, company].filter(Boolean).join("\n")}>
          <span>{str(title || p.headline) || "Role not stated"}</span>
          {company ? (
            <small>
              <Html html={O01CO(K, company, website)} /> {[company, years].filter(Boolean).join(" · ")}
            </small>
          ) : null}
        </span>
      ) : (
        <None />
      );
    }
    case "words": {
      const xs = found(p, words(S));
      return xs.length ? <Tokens xs={xs} /> : <None said="None found" />;
    }
    case "lang": {
      const all = profOf(p).lg.map(l => l.name);
      return all.length ? (
        <span title={all.join(", ")}>
          {all.slice(0, 3).map(code).join(", ")}
          {all.length > 3 ? <small className="num"> +{all.length - 3}</small> : null}
        </span>
      ) : (
        <None />
      );
    }
    case "skills":
      return <Tokens xs={profOf(p).sk} />;
    case "edu": {
      const e = education(p);
      return e ? <Two a={e.a} b={e.b} /> : <None />;
    }
    case "contact":
      return <Reach p={p} />;
  }
  return <Text>{[c.v(p)].flat().join(", ")}</Text>;
}

/** what a line of a phone shows */
const Card = ({ K, S, p }: { K: App; S: SearchRec; p: Person }) => (
  <div className="ms-tcard">
    <Who K={K} S={S} p={p} />
    <Ring K={K} p={p} size={34} of={S} />
    <p>{[pos(p)[0]?.title || p.headline, pos(p)[0]?.company].filter(Boolean).join(" at ")}</p>
    <span className="ms-ttop">
      <Tokens xs={found(p, words(S))} />
      <Reach p={p} />
    </span>
  </div>
);

function Bulk({ K }: { K: App }) {
  const [ask, setAsk] = useState(false),
    ids = ticked(),
    people = ids.map(i => per(K, i)).filter(Boolean),
    blocked = people.some(p => noContact(K, p)),
    info = ask ? bulkOf(people) : null,
    n = people.filter(p => p.vendor === "renidly").length;
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        label="Add to the need"
        icon={<Icon name="bookmark" />}
        data-sr-addsel=""
        onClick={() => addTicked(K)}
      />
      <Button
        size="sm"
        variant="secondary"
        label="Add to a sequence"
        icon={<Icon name="workflow" />}
        isDisabled={blocked}
        data-tip={blocked ? "A person marked Do not contact is never put in a sequence" : undefined}
        data-sr-seq=""
        onClick={() =>
          K.toast(
            `Sample: ${plus(ids.length, "person", "people")} would go into a sequence. Open Sequences to pick one`
          )
        }
      />
      {n ? (
        <Button
          size="sm"
          variant="secondary"
          label={`Get full info (${n})`}
          icon={<Icon name="mail" />}
          data-rn-bulk=""
          onClick={() => setAsk(true)}
        />
      ) : null}
      <AlertDialog
        isOpen={!!R.askSel}
        onOpenChange={on => {
          if (on) return;
          R.askSel = false;
          again(K);
        }}
        title="Some of them fail a must-have. Add anyway?"
        description="They stand out of the list of this search because a must-have of the need is not met."
        actionLabel="Add anyway"
        onAction={() => addTicked(K, true)}
      />
      <AlertDialog
        isOpen={ask}
        onOpenChange={setAsk}
        title={`Get the full info of ${plus(info?.now.length ?? 0, "person", "people")}?`}
        description={info?.price ?? ""}
        actionLabel="Get full info"
        onAction={() => {
          setAsk(false);
          if (info) askBulk(K, info.now);
        }}
      />
    </>
  );
}

/** beside the count: how many do not match in full, how many are out of the list, and the change the chat made in the sample */
function Beside({ K, S }: { K: App; S: SearchRec }) {
  const T = peopleTable(K, S),
    all = rowsOf(K, S),
    miss = all.filter(nm).length,
    out = all.filter(p => isOut(K, p)).length,
    on = !!T.quick("stand")?.v.includes(MISS);
  return (
    <>
      {data(K).critOK() && !isRunning() ? (
        <Button
          size="sm"
          variant="ghost"
          label="Assessment criteria"
          icon={<Icon name="scale" />}
          data-sr-setcrit=""
          onClick={() => openPanel(K, S)}
        />
      ) : null}
      {miss ? (
        <Button
          size="sm"
          variant={on ? "secondary" : "ghost"}
          label={`${nf(miss)} not matching`}
          aria-pressed={on}
          data-tip="Their full record misses a required keyword group or language: kept, ranked last"
          data-sr-miss=""
          onClick={() => T.pick("stand", on ? [] : [MISS])}
        />
      ) : null}
      {out && !isRunning() && !T.quick("stand")?.v.includes(OUT) ? (
        <span className="nd-skh" data-out-group="">
          <small>
            Out of the list: {out} {out === 1 ? "person fails" : "people fail"} a must-have
          </small>
          <Button size="sm" variant="ghost" label="Show them" onClick={() => T.view("out")} />
        </span>
      ) : null}
      {R.chg === 1 && S.k === "a" ? (
        <Token
          size="sm"
          icon={<Icon name="sparkles" size={12} />}
          label="Changed by the chat"
          endContent={
            <Press
              label="Undo"
              className="ms-lnk"
              data-sr-undo=""
              onClick={() => {
                R.chg = 2;
                K.toast("Undone: the search is back to Belgium");
                again(K);
              }}
            >
              Undo
            </Press>
          }
        />
      ) : null}
    </>
  );
}

/** a run on its way: how many are read, and the three things it does */
function Running({ K, S }: { K: App; S: SearchRec }) {
  const run = R.run;
  if (!run) return null;
  return (
    <div className="srs-going" role="status">
      <span className="srs-read">
        <b className="num">
          <span data-sr-count="">{run.read}</span> of {run.tot} read
        </b>
        <ProgressBar label="Reading the new profiles" isLabelHidden value={Math.round((run.read / run.tot) * 100)} />
      </span>
      <ol className="srs-steps">
        <li className="done">
          <Icon name="circle-check" />
          Search {S.src === "Crm" ? "CRM" : S.src} <small>{plus(S.people.length, "person", "people")} found</small>
        </li>
        <li className="on">
          <Icon name="loader-circle" />
          Read the new profiles
        </li>
        <li>
          <Icon name="circle-dashed" />
          Score on {plus(data(K).model.crit.length, "criterion", "criteria")} <small>Then mark the new people</small>
        </li>
      </ol>
    </div>
  );
}

/** where the people come from and how much of it is read */
function Foot({ K, S }: { K: App; S: SearchRec }) {
  const { real } = model(K),
    from = source(K, S, real),
    fresh = S.people.filter(S.isNew).length,
    run = S.runP,
    all = Number(run?.found),
    read = Number(run?.taken),
    wide = isWd(S) && S.at != null ? wdTot(S) : null,
    going = R.wdRun.size;
  return (
    <div className="srs-foot">
      {!real && (from?.sample || wide) ? <small data-sample="">Sample</small> : null}
      {S.runLine && run?.done !== false ? <small data-run-place="">{S.runLine}</small> : null}
      {wide ? (
        <small data-wd-tot="">
          {plus(wide.n + going, "search", "searches")}
          {going ? `, ${going} running` : ""} · {wide.fetched} people fetched
          {wide.twice ? ` · ${wide.twice} found twice, shown once` : ""}
        </small>
      ) : from ? (
        <>
          <small data-tip={from.tip}>{from.text}</small>
          <small>
            {S.people.length} of {Math.max(S.pool || 0, S.people.length)} evaluated
          </small>
        </>
      ) : (
        <Miss K={K} S={S} over={false} />
      )}
      {fresh ? <small>{fresh} new</small> : null}
      {S.hidden ? (
        <small data-tip="Contacted in the last 90 days">{S.hidden} left out by the rules of contact</small>
      ) : null}
      {run?.done && run.found != null && Number.isFinite(all) && Number.isFinite(read) ? (
        <span className="ms-end">
          <small data-run-read="">
            {nf(read)} of {nf(all)} people read
          </small>
          {all > read && read < O01RUNMAX && S.runId ? (
            <Button
              size="sm"
              variant="secondary"
              label={`Read ${Math.min(100, all - read, O01RUNMAX - read)} more`}
              icon={<Icon name="plus" />}
              data-tip={rnOf(S) ? "It costs credits of the people search" : undefined}
              data-sr-more=""
              {...blocked(S)}
              onClick={() => readMore(K)}
            />
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

export function Results({ K, S }: { K: App; S: SearchRec }) {
  const T = peopleTable(K, S),
    running = isRunning(),
    wait = running && R.run ? Math.max(0, R.run.tot - R.run.read) : R.wdRun.size ? 5 : 0,
    draw: Draw<Person> = {
      name: p => <Who K={K} S={S} p={p} />,
      cell: (c, p) => <Cell K={K} S={S} c={c} p={p} />,
      value: (c, v) =>
        c.id === "stand" ? <Pill tone={v === OUT ? "bad" : "mute"} icon="users" label={v} /> : undefined
    };
  return (
    <section className="srs-people">
      {S.src === "Moonshine" ? null : <SaidLine said={missing(S.src)} />}
      {running ? <Running K={K} S={S} /> : null}
      <SaidLine said={data(K).scoreLine(S.people)} />
      <BigTable
        K={K}
        T={T}
        draw={draw}
        open={R.person}
        top={<Beside K={K} S={S} />}
        bulk={<Bulk K={K} />}
        card={p => <Card K={K} S={S} p={p} />}
        lineClass={p => (isOut(K, p) ? "nd-out" : "")}
        none={
          wait ? (
            <span />
          ) : S.people.length ? undefined : closed(S) ? (
            <span />
          ) : (
            <p className="z">
              No one yet. Run the search to find people in {S.src === "CRM" ? "the CRM" : APPSERVICE.search}.
            </p>
          )
        }
      />
      {wait ? (
        <div className="ms-twait">
          {Array.from({ length: wait }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: grey lines, all the same
            <Skeleton key={i} index={i} height={20} />
          ))}
        </div>
      ) : null}
      {running ? null : <Foot K={K} S={S} />}
    </section>
  );
}
