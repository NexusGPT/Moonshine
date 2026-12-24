/* The Candidates tab: how far the people proposed came, by team, why the answer was no or yes, and everyone proposed. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Face, Icon, Press } from "../../_kit/react/kit.tsx";
import { Figure, Figures, Title } from "../../_kit/react/page.tsx";
import { O01COPY } from "../copy.ts";
import { Ribbon } from "../need-parts.tsx";
import type { Choice } from "../reason.ts";
import { NoContact, Pill } from "../table/cells.tsx";
import { APPBRAND } from "../words.ts";
import {
  OUTCOMES,
  byTeam,
  choicesOf,
  classOf,
  nameKey,
  outcomeSaid,
  reasonOf,
  refusals,
  totals,
  whyYes,
  type Tally
} from "./answers.ts";
import { short } from "./days.ts";
import { STEPS } from "./needs.ts";
import { Q, again, openPerson, useKept } from "./page.ts";
import { Bars, Which } from "./parts.tsx";
import { nameOf, teamSaid } from "./record.ts";
import type { Proposal, Visit } from "./types.ts";

const COLORS = ["var(--c0)", "var(--c1)", "var(--c2)", "var(--c3)"];
/** the four steps over their ribbon, a layer for each team */
function Funnel({ v }: { v: Visit }) {
  const teams = byTeam(v),
    sum = STEPS.map((_, i) => teams.reduce((a, [, n]) => a + n[i], 0));
  if (!teams.length) return null;
  return (
    <section aria-label="How far the proposals came" data-cl-funnel="">
      <div className="cl-leg">
        {teams.map(([team, n], i) => (
          <span key={team}>
            <i style={{ background: COLORS[i] }} />
            {team} <b className="num">{n[0]}</b>
          </span>
        ))}
      </div>
      <div className="ms-six cl-four">
        <Ribbon layers={teams.map(([, n], i) => ({ col: COLORS[i], v: n }))} look={{ h: 92, pad: 0.1 }} />
        {STEPS.map((s, i) => (
          <div key={s} className="ms-step" style={{ "--v": sum[0] ? sum[i] / sum[0] : 0 }}>
            <span className="l">{s}</span>
            <b className="num">{sum[i]}</b>
            <small>
              {i && sum[i - 1] ? `${Math.round((100 * sum[i]) / sum[i - 1])}% of ${STEPS[i - 1]}` : "\u00a0"}
            </small>
          </div>
        ))}
      </div>
    </section>
  );
}

const share = (n: number, of: number) => `${Math.round((100 * n) / of)}%`;
function Numbers({ v }: { v: Visit }) {
  const { sent, accepted, no, left } = totals(v);
  return (
    <Figures>
      <Figure name="Accepted" value={sent ? share(accepted, sent) : "–"} quiet={!sent}>
        <small data-tip="Proposals the client accepted (GO), over proposals sent to the client">
          {sent ? `${accepted} of ${sent} sent to the client` : "Nothing sent to the client yet"}
        </small>
      </Figure>
      <Figure name="Declined by client" value={no} quiet={!no}>
        <small>{sent ? `${share(no, sent)} of the ${sent} sent` : "None sent yet"}</small>
      </Figure>
      <Figure name="Declined by candidate" value={left} quiet={!left}>
        <small>The person said no first</small>
      </Figure>
    </Figures>
  );
}

const Why = ({ title, rows, none }: { title: string; rows: Tally; none: string }) => (
  <section>
    <Title said={rows.reduce((a, [, n]) => a + n, 0) || null}>{title}</Title>
    {rows.length ? <Bars rows={rows} /> : <p className="z">{none}</p>}
  </section>
);

/** the reason of the CRM, then the one a person wrote in the app */
function Reason({ r, mine }: { r: Proposal; mine?: Choice }) {
  const own = mine ? reasonOf(mine) : "",
    kind = classOf(r);
  if (r.reason || own)
    return (
      <span className="cl-reason">
        {r.reason ? <span>{r.reason}</span> : null}
        {own ? (
          <small>
            Your reason in {APPBRAND.name}: {own}
          </small>
        ) : null}
      </span>
    );
  if (kind === "go" && (r.end || r.start))
    return <span>{r.end ? `Placed until ${short(r.end)}` : `Placed since ${short(r.start)}`}</span>;
  return <span className="z">{/^declined/.test(kind) ? "No reason written" : "–"}</span>;
}

function People({ v, rows, choices }: { v: Visit; rows: Proposal[]; choices: Choice[] }) {
  const [which, setWhich] = useKept("proposed", "all"),
    [most, setMost] = useState(50),
    [reading, setReading] = useState(false),
    { total } = v.rec.proposals,
    list = rows.filter(r => which === "all" || classOf(r) === which),
    shown = list.slice(0, most),
    mine = new Map(choices.map(c => [nameKey(c.name), c])),
    ids = [...new Set(list.flatMap(r => (r.person.id?.includes(":") ? r.person.id : [])))],
    unread = rows.length < total,
    more = async () => {
      if (list.length <= most) {
        setReading(true);
        const a: { rows?: Proposal[] } | null = await O01COPY.proposals(v.rec.client.id, rows.length);
        Q.more.proposals.push(...(a?.rows ?? []));
        setReading(false);
        again();
      }
      setMost(most + 50);
    };
  return (
    <section data-cl-proposed="">
      <Title said={total}>Everyone proposed</Title>
      <div className="cl-tools">
        <Which
          label="Which outcome"
          value={which}
          onChange={to => {
            setWhich(to);
            setMost(50);
          }}
          list={[
            { id: "all", label: "All", n: total },
            ...Object.entries(OUTCOMES).map(([id, o]) => ({
              id,
              label: o.label,
              n: rows.filter(r => classOf(r) === id).length
            }))
          ]}
        />
      </div>
      <table className="ms-table cl-table cl-people" aria-label="Everyone proposed">
        <thead>
          <tr>
            <th>Person</th>
            <th>Need</th>
            <th>Outcome</th>
            <th>Reason</th>
            <th className="r">Proposed</th>
          </tr>
        </thead>
        <tbody>
          {shown.map(r => {
            const id = r.person.id?.includes(":") ? r.person.id : null,
              said = outcomeSaid(r),
              go = id ? () => openPerson(id, ids) : undefined;
            return (
              <tr
                key={r.id}
                data-cl-prop={classOf(r)}
                data-open={id ?? undefined}
                className={id && id === Q.person ? "on" : ""}
                onClick={go}
              >
                <td>
                  <span className="ms-who">
                    <Face who={{ n: nameOf(r.person), i: "" }} size={28} />
                    <span>
                      {go ? (
                        <Press
                          label={nameOf(r.person)}
                          className="ms-open"
                          onClick={e => {
                            e.stopPropagation();
                            go();
                          }}
                        />
                      ) : (
                        <b>{nameOf(r.person)}</b>
                      )}
                      {r.person.doNotContact ? <NoContact /> : null}
                    </span>
                  </span>
                </td>
                <td>
                  <span className="cl-reason">
                    <span>{r.need.title}</span>
                    {teamSaid(r.need.team) ? <small>{r.need.team}</small> : null}
                  </span>
                </td>
                <td>
                  <Pill tone={said.tone} icon={said.icon} label={said.label} />
                </td>
                <td>
                  <Reason r={r} mine={mine.get(nameKey(r.person.name))} />
                </td>
                <td className="r num">{short(r.at)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {list.length > shown.length || unread ? (
        <p className="cl-foot">
          <small>
            {shown.length} of {which === "all" ? total : list.length}
            {which !== "all" && unread ? ` among the latest ${rows.length} proposals` : ""}
          </small>
          <Button
            size="sm"
            variant="secondary"
            label={list.length > shown.length ? `Show ${Math.min(50, list.length - shown.length)} more` : "Load older"}
            isLoading={reading}
            data-cl-more=""
            onClick={more}
          />
        </p>
      ) : null}
    </section>
  );
}

export function Candidates({ v }: { v: Visit }) {
  if (!v.rec.proposals.total)
    return (
      <EmptyState
        icon={<Icon name="users" size={22} />}
        title="No one was proposed yet"
        description={`Every person proposed to ${v.name} shows here, with the answer and its reason.`}
      />
    );
  const rows = [...new Map([...v.rec.proposals.rows, ...Q.more.proposals].map(r => [r.id, r])).values()].sort((a, b) =>
      String(b.at).localeCompare(String(a.at))
    ),
    choices = choicesOf(v),
    yes = whyYes(choices);
  return (
    <div className="cl-stack">
      <Funnel v={v} />
      <Numbers v={v} />
      <div className="cl-cols">
        <Why title="Why they say no" rows={refusals(rows, "declined-client")} none="The client declined no one yet." />
        <Why title="Why people say no" rows={refusals(rows, "declined-person")} none="No one declined a proposal." />
        {yes.length ? <Why title="Why they say yes" rows={yes} none="" /> : null}
      </div>
      <People v={v} rows={rows} choices={choices} />
    </div>
  );
}
