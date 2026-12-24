/* The Teams tab: who is in each team, what it values and why it says no. */
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { ListItem } from "@astryxdesign/core/List";
import { Token } from "@astryxdesign/core/Token";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { APPBRAND, plural } from "../words.ts";
import { newNeed } from "./page.ts";
import { refusals } from "./answers.ts";
import { Bars, ContactFace, Decides, Folded } from "./parts.tsx";
import { NOTEAM, docOf, nameOf, teamSaid } from "./record.ts";
import type { Team, Visit } from "./types.ts";
import { newestOf, teamOf, valuesOf } from "./values.ts";

const Add = ({ v, team }: { v: Visit; team?: string }) => (
  <Button
    size="sm"
    variant="secondary"
    label="New need"
    icon={<Icon name="plus" />}
    data-tip={team ? "New need for this team" : undefined}
    data-cl-teamneed={team ?? ""}
    onClick={() => newNeed(v.name, team)}
  />
);

function Values({ v, team }: { v: Visit; team: string }) {
  const n = newestOf(v, team),
    { must, shares } = n ? valuesOf(v, n) : { must: [], shares: [] },
    closed = n && v.X.needClosed(n);
  return (
    <>
      <h3>What this team values</h3>
      {must.length || shares.length ? <Bars rows={shares} unit="%" /> : null}
      {must.length ? (
        <p className="cl-toks">
          <small>Must have</small>
          {must.map(m => (
            <Token key={m} size="sm" label={m} />
          ))}
        </p>
      ) : null}
      <small>
        {!n
          ? `No need in ${APPBRAND.name} for this team yet`
          : must.length || shares.length
            ? `From its newest need, ${n.need}${closed ? ` (${closed.text})` : ""}`
            : `No criteria kept for its newest need, ${n.need}, yet`}
      </small>
    </>
  );
}

function One({ v, t }: { v: Visit; t: Team }) {
  const { decides } = docOf(v.rec.client.id),
    contacts = v.rec.contacts.filter(c => !c.removedAt && teamOf(c.department) === t.name),
    no = refusals(
      v.rec.proposals.rows.filter(p => p.reason && teamOf(p.need.team) === t.name),
      "declined-client"
    ),
    go = t.byOutcome?.go ?? 0;
  return (
    <section className="cl-team" data-cl-team={t.name}>
      <Title end={<Add v={v} team={teamSaid(t.name) ? t.name : undefined} />}>{t.name}</Title>
      <p>
        <small>
          {plural(t.needs, "need")}, {t.openNeeds} open · {t.proposals} proposed, {go} accepted
        </small>
      </p>
      {contacts.length ? (
        <Folded first={contacts.length > 4 ? 3 : 4}>
          {contacts.map(c => (
            <ListItem
              key={c.id}
              startContent={<ContactFace of={c} />}
              label={nameOf(c)}
              description={c.role || "No role stated"}
              endContent={decides[c.id] ? <Decides /> : null}
            />
          ))}
        </Folded>
      ) : (
        <p className="z">No contact in this team.</p>
      )}
      <Values v={v} team={t.name} />
      <h3>They say no when</h3>
      {no.length ? <Bars rows={no} /> : <small>No refusal with a reason from this team yet</small>}
    </section>
  );
}

export function Teams({ v }: { v: Visit }) {
  const { teams, proposals } = v.rec;
  if (!teams.length)
    return (
      <EmptyState
        icon={<Icon name="network" size={22} />}
        title={NOTEAM}
        description="No contact of this client names a team, and no need says which one it is for."
        actions={<Add v={v} />}
      />
    );
  return (
    <>
      <div className="cl-teams">
        {teams.map(t => (
          <One key={t.name} v={v} t={t} />
        ))}
      </div>
      {proposals.total > proposals.rows.length ? (
        <p className="cl-foot">
          <small>
            The reasons come from the latest {proposals.rows.length} of {proposals.total} proposals
          </small>
        </p>
      ) : null}
    </>
  );
}
