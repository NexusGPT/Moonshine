/* One member of the team: the panel beside the list, the same on the whole page, and what a team lead changes of them. */
import { useState, type ReactNode } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App } from "../../../../src/screen-types.ts";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { Head, Title } from "../../_kit/react/page.tsx";
import { Side, Walk } from "../../_kit/react/side.tsx";
import { CREW, type MemberRow } from "../screen-team.ts";
import { O01TLIST } from "../team-list.ts";
import { APPWORDS } from "../words.ts";
import { change, newTeam, rename, rights, setRole, setTarget, setTeam, toggleActive } from "./edits.ts";
import { Accounts, MemberWeek, NeedsOf, Sample } from "./parts.tsx";

const { ui, set } = CREW;

const nameOf = (m: MemberRow) => `${m.b.n}${m.b.me ? " (you)" : ""}`;
const about = (m: MemberRow) => {
  const seen = m.d.server || !m.b.active ? m.last : `active ${m.last.toLowerCase()}`;
  return [m.role, ...m.b.ind, seen].filter(Boolean).join(" · ");
};

/** Previous and next member, as the keys K and J. */
/** What can be changed of a member of the team document; each change is saved at once. */
function Edit({ m }: { m: MemberRow }) {
  const [name, setName] = useState(m.d.n),
    { teams } = CREW.DOC;
  return (
    <section className="o01cw-edit" aria-label="Change the member">
      <TextInput
        label="Name"
        value={m.b.me ? m.b.n : name}
        isReadOnly={m.b.me}
        description={m.b.me ? "Your name comes from your sign-in" : undefined}
        onChange={setName}
        onBlur={() => name.trim() !== m.d.n && rename(name)}
        onEnter={() => name.trim() !== m.d.n && rename(name)}
      />
      <div className="o01cw-field">
        <span>Role</span>
        <SegmentedControl label="Role" value={APPWORDS.roleKey(m.d.role)} onChange={setRole}>
          {CREW.ROLES.map(r => (
            <SegmentedControlItem key={r} value={r} label={APPWORDS.role(r)} />
          ))}
        </SegmentedControl>
      </div>
      {teams.length > 1 ? (
        <Selector label="Team" options={teams} value={m.d.team} onChange={t => t && setTeam(t)} />
      ) : null}
      <div className="o01cw-new">
        <TextInput
          label={teams.length > 1 ? "Or a new team" : `Team ${m.d.team}, or a new one`}
          placeholder="Name of the new team"
          value={ui.newTeam}
          onChange={t => set({ newTeam: t })}
          onEnter={newTeam}
        />
        <Button variant="secondary" label="Create and move" isDisabled={!ui.newTeam.trim()} onClick={newTeam} />
      </div>
      {APPWORDS.roleKey(m.d.role) === "lead" ? null : (
        <NumberInput
          label="Interviews a week, target"
          value={m.d.target}
          min={0}
          max={20}
          isIntegerOnly
          onChange={n => setTarget(n)}
        />
      )}
      <div className="o01cw-new">
        <small>Saved for the team at each change</small>
        <Button
          size="sm"
          variant="secondary"
          label={m.b.active ? "Deactivate" : "Activate again"}
          icon={<Icon name={m.b.active ? "user-x" : "user-check"} />}
          onClick={toggleActive}
        />
      </div>
    </section>
  );
}

/** The buttons that change a member: on the server each asks first; a member of the team document opens its form. */
function Changes({ m }: { m: MemberRow }) {
  const can = rights(m);
  if (!m.d.server)
    return (
      <Button
        variant="secondary"
        label={ui.manage ? "Done" : "Edit"}
        icon={<Icon name="user-cog" />}
        onClick={() => set({ manage: !ui.manage })}
      />
    );
  if (!can) return null;
  const { who, out } = can,
    lead = APPWORDS.role("lead").toLowerCase();
  return (
    <>
      {can.role ? (
        <Button
          variant="secondary"
          label="Change role"
          isDisabled={can.last}
          tooltip={can.last ? `The only ${lead} of this team: make someone else ${lead} first.` : "Change the role"}
          onClick={() => set({ ask: { m: who, ask: "role", busy: false } })}
          data-ta-role={m.d.id}
        />
      ) : null}
      {out ? (
        <Button
          variant="secondary"
          label={out === "remove" ? "Remove" : "Withdraw"}
          onClick={() => set({ ask: { m: who, ask: out === "remove" ? "remove" : "withdraw", busy: false } })}
          {...{ [`data-ta-${out}`]: m.d.id }}
        />
      ) : null}
    </>
  );
}

const Part = ({ title, said, children }: { title: string; said?: ReactNode; children: ReactNode }) => (
  <section>
    <Title said={said}>{title}</Title>
    {children}
  </section>
);
const needsTitle = (m: MemberRow) => (m.b.partner ? "Needs of the team" : "Needs");

export function MemberPanel({ K, m, ms }: { K: App; m: MemberRow; ms: MemberRow[] }) {
  return (
    <Side
      key={m.d.id}
      label={nameOf(m)}
      mark={<Face who={{ n: m.b.n, i: m.b.i, me: m.b.me }} size={36} />}
      title={nameOf(m)}
      sub={about(m)}
      bar={<Walk at={m.i} of={ms.length} by={n => CREW.step(K, n)} />}
      onClose={() => CREW.open(null)}
      footer={
        <>
          <Changes m={m} />
          <Button
            variant="secondary"
            label="Full page"
            icon={<Icon name="maximize-2" />}
            onClick={() => set({ full: true })}
            data-s-full=""
          />
        </>
      }
    >
      {ui.manage ? <Edit key={m.d.id} m={m} /> : null}
      <Part title={needsTitle(m)} said={m.needs.length || null}>
        <NeedsOf K={K} m={m} />
      </Part>
      <Part title="This week">
        <MemberWeek m={m} all={ms} />
      </Part>
      <Part title="Accounts" said={<Sample />}>
        <Accounts m={m} />
      </Part>
    </Side>
  );
}

/** The same on the whole page, with the rules the member works under. */
export function MemberPage({ K, m, ms }: { K: App; m: MemberRow; ms: MemberRow[] }) {
  const { lim, who } = CREW.R;
  return (
    <div className="ms-screen">
      <Head title={nameOf(m)} said={about(m)}>
        <Button
          variant="secondary"
          label="Back to the members"
          icon={<Icon name="arrow-left" />}
          onClick={() => set({ full: false })}
        />
        <div className="ms-end">
          <Walk at={m.i} of={ms.length} by={n => CREW.step(K, n)} />
        </div>
      </Head>
      <div className="ms-page o01cw-two">
        <div>
          {" "}
          <Part title="This week">
            <MemberWeek m={m} all={ms} />
          </Part>
          <Part title={needsTitle(m)} said={m.needs.length || null}>
            <NeedsOf K={K} m={m} />
          </Part>
        </div>
        <div>
          {" "}
          <Part title="Accounts" said={<Sample />}>
            <Accounts m={m} />
          </Part>
          <section>
            <Title
              said="the same for the whole team"
              end={<Button size="sm" variant="secondary" label="Change" onClick={() => CREW.tab("rules")} />}
            >
              Rules of contact
            </Title>
            <MetadataList>
              <MetadataListItem label="Daily limits">
                {lim.inv} invitations, {lim.msg} messages, {lim.inm} paid messages, {lim.mail} emails
              </MetadataListItem>
              <MetadataListItem label="Second contact">after {CREW.waitOf()} days without a reply</MetadataListItem>
              <MetadataListItem label="People at a client">
                ruled out, {CREW.clientList(K).length} clients
              </MetadataListItem>
              <MetadataListItem label="Already contacted by a colleague">{CREW.WHO[who][0]}</MetadataListItem>
            </MetadataList>
          </section>
        </div>{" "}
      </div>
    </div>
  );
}

/** The question before a member of the server changes. */
export function Question() {
  const { ask } = ui;
  if (!ask) return null;
  const q = O01TLIST.question(ask.m, ask.ask);
  return (
    <AlertDialog
      isOpen
      title={q.title}
      description={q.text}
      actionLabel={q.does}
      actionVariant={ask.ask === "role" ? "primary" : "destructive"}
      isActionLoading={ask.busy}
      onAction={change}
      onOpenChange={open => open || set({ ask: null })}
      data-ta={ask.ask}
    />
  );
}
