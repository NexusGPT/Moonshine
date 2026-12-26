/* The members of the team: what the team did this week, one line for each member, and what a new team starts with. */
import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import type { App } from "../../../../src/screen-types.ts";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { Figure, Figures } from "../../_kit/react/page.tsx";
import { Logo } from "../need-parts.tsx";
import { CREW, type MemberRow } from "../screen-team.ts";
import { O01TLIST } from "../team-list.ts";
import { APPWORDS } from "../words.ts";
import { accountsOf, drop, failed, forgetCode, join } from "./edits.ts";
import { AccountMark, Sample, Week } from "./parts.tsx";

function Totals({ K, ms }: { K: App; ms: MemberRow[] }) {
  const f = CREW.figures(K, ms);
  return (
    <div className="o01cw-figs" data-tm-figures="">
      <Figures>
        <Figure name="Sends this week" value={f.sends} quiet={!f.sends}>
          <Week of={f.week} />
          <Sample />
        </Figure>
        <Figure name="Replies" value={f.replies} quiet={!f.replies} />
        <Figure name="Interviews this week" value={f.interviews} quiet={!f.interviews}>
          {f.target ? (
            <>
              <small>of {f.target}, the weekly target</small>
              <ProgressBar label="Interviews" isLabelHidden value={f.interviews} max={f.target} />
            </>
          ) : null}
        </Figure>
        <Figure
          name="Accounts connected"
          value={
            <>
              {f.seats - f.bad}
              <small> of {f.seats}</small>
            </>
          }
          quiet={f.seats === f.bad}
        >
          {f.bad ? <small className="w">{f.bad} to fix</small> : <small>all fine</small>}
        </Figure>
        <Figure name="Ruled out now" value={f.out} quiet={!f.out}>
          <small>at a client of the agency</small>
        </Figure>
      </Figures>
    </div>
  );
}

/** the first two needs of a member, the rest as a count that names them */
function NeedCell({ K, m }: { K: App; m: MemberRow }) {
  if (!m.needs.length) return <span className="z">No need yet</span>;
  const rest = m.needs.length - 2;
  return (
    <span className="o01cw-needs">
      {m.needs.slice(0, 2).map((n, i) => (
        <span key={n.i} data-tip={`${n.need} · ${n.client}`}>
          <Logo K={K} n={n} size="xs" />
          <span data-tm-title="">{n.need}</span>
          {i && rest > 0 ? (
            <small data-tm-more="" data-tip={m.needs.map(x => `${x.need}, ${x.client}`).join("; ")}>
              +{rest}
            </small>
          ) : null}
        </span>
      ))}
    </span>
  );
}

/** the accounts a member can have, each by its name; under them, what is wrong with which */
function AccountsCell({ m }: { m: MemberRow }) {
  const mine = accountsOf(m).filter(a => a.state !== "none"),
    out = mine.find(a => a.state === "bad"),
    missing = mine.filter(a => a.state === "warn");
  if (mine.length && missing.length === mine.length)
    return (
      <small className="w" data-tm-accounts="">
        None connected yet
      </small>
    );
  return (
    <span className="o01cw-acc" data-tm-accounts="">
      <span>
        {mine.map(a => (
          <span key={a.name} data-state={a.state} data-tip={`${a.name}: ${a.detail}`}>
            <AccountMark of={a} size={16} />
            {a.name}
          </span>
        ))}
      </span>
      {out ? (
        <small className="bad">
          {out.name}: {out.detail}
        </small>
      ) : missing.length ? (
        <small className="w">{missing.map(a => a.name).join(", ")} not connected yet</small>
      ) : (
        <small>{CREW.seats(m)} connected</small>
      )}
    </span>
  );
}

const Role = ({ m }: { m: MemberRow }) => (
  <span data-ta-rolew="">
    {m.role}
    {m.d.access === "invited" ? (
      <>
        <Badge label="Invited" variant="info" />
        <small>{m.last}</small>
      </>
    ) : m.d.access === "ended" ? (
      <Badge label="Invitation ended" />
    ) : m.b.active ? null : (
      <Badge label="Inactive" />
    )}
  </span>
);

function Line({ K, m }: { K: App; m: MemberRow }) {
  const on = CREW.ui.sel === m.i,
    /* another team than this one, then what the member recruits for; the server's members are told apart by their e-mail */
    about = m.d.server
      ? m.b.email
      : [m.b.team === K.T.name ? "" : `Team ${m.b.team}`, ...m.b.ind].filter(Boolean).join(" · ");
  return (
    <tr
      className={`${on ? "on" : ""} ${m.b.active ? "" : "off"}`}
      data-open=""
      data-s-mem={m.i}
      data-ta-row={m.d.server ? m.d.id : undefined}
      onClick={() => CREW.open(on ? null : m.i)}
    >
      <td>
        <span className="ms-who">
          <Face who={{ n: m.b.n, i: m.b.i, me: m.b.me }} size={28} />
          <span>
            <span className="o01cw-name">
              <Button variant="ghost" className="ms-open" label={m.b.n} aria-expanded={on} data-tm-name="" />
              {m.b.me ? <small data-tm-you=""> you</small> : null}
            </span>
            {about ? <small>{about}</small> : null}
          </span>
        </span>
      </td>
      <td>
        <Role m={m} />
      </td>
      <td data-of="Needs">
        <NeedCell K={K} m={m} />
      </td>
      <td data-of="Accounts">
        <AccountsCell m={m} />
      </td>
      <td data-of="Sends this week">
        <span className="o01cw-sends">
          <Week of={m.week} />
          <b className={`num ${m.sends ? "" : "z"}`}>{m.sends}</b>
        </span>
      </td>
      <td
        className={`r num ${m.b.rep ? "" : "z"}`}
        data-of="Replies"
        data-tip={`${m.contacted} people contacted, ${m.b.rep} replied, from the ${m.src} of the member`}
      >
        {m.b.rep || 0}
      </td>
      <td data-of="Interviews this week">
        {m.b.partner || !m.b.target ? (
          <span className="z">No target</span>
        ) : (
          <span className="o01cw-ints">
            <ProgressBar label={`Interviews of ${m.b.n}`} isLabelHidden value={m.b.int} max={m.b.target} />
            <span className="num">
              {m.b.int} of {m.b.target}
            </span>
          </span>
        )}
      </td>
      {CREW.signedIn() ? null : (
        <td data-of="Last active" className="o01cw-last">
          {m.last === "Now" ? <i className="live" /> : null}
          {m.last}
        </td>
      )}
    </tr>
  );
}

/** an invitation of the team document: nobody was written to, so a team lead adds the member here */
const Invited = ({ K }: { K: App }) =>
  CREW.DOC.invites.map((v, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: two invitations can go to one address, and an invitation has no id
    <tr key={i} data-tm-invited="">
      <td colSpan={8}>
        <span className="o01cw-inv">
          <Icon name="mail" size={16} />
          <span>
            <b>{v.mail}</b>
            <small>Invited as {APPWORDS.roleOf(v.role)} · Not sent: dry run</small>
          </span>
          <Button size="sm" variant="ghost" label="Remove" onClick={() => drop(i)} />
          <Button
            size="sm"
            variant="secondary"
            label="Add to the team"
            icon={<Icon name="user-plus" />}
            onClick={() => join(K, i)}
          />
        </span>
      </td>
    </tr>
  ));

/** the code of an invitation just made, shown once */
function Code() {
  const c = O01TLIST.codeWords(),
    [copied, setCopied] = useState(false);
  if (!c) return null;
  const copy = () =>
    navigator.clipboard.writeText(c.code).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => failed("The code could not be copied: select it and copy it by hand.")
    );
  return (
    <Card className="o01cw-code" data-ta-code="">
      <div>
        <b>{c.title}</b>
        <small>{c.text} Lost it? Invite the same e-mail again: a new code replaces this one.</small>
      </div>
      <code data-ta-codev="">{c.code}</code>
      <Button variant="secondary" label={copied ? "Copied" : "Copy"} onClick={copy} data-ta-copy="" />
      <Button variant="ghost" label="Done" onClick={() => forgetCode()} data-ta-done="" />
    </Card>
  );
}

function First() {
  const lead = CREW.leads();
  return (
    <div className="o01cw-first" data-ta-first-row="">
      <div>
        <b data-ta-first="">Invite your first colleague.</b>
        <small>
          {lead
            ? "They get a one-time code to sign up with their e-mail."
            : "A team lead invites the people of this team."}
        </small>
      </div>
      {lead ? (
        <Button
          variant="primary"
          label="Invite a member"
          icon={<Icon name="user-plus" />}
          onClick={() => CREW.set({ invite: CREW.newInvite() })}
        />
      ) : null}
    </div>
  );
}

export function Members({ K, ms }: { K: App; ms: MemberRow[] }) {
  const S = O01TLIST.state;
  if (CREW.signedIn() && !S.data)
    return S.failed ? (
      <Banner
        status="error"
        title="The team could not be read"
        endContent={<Button size="sm" variant="secondary" label="Try again" clickAction={() => O01TLIST.reread()} />}
      />
    ) : (
      <Skeleton height={260} />
    );
  return (
    <>
      <Totals K={K} ms={ms} />
      {S.err ? <Banner status="error" title={S.err} data-ta-err="" /> : null}
      <Code />
      <section>
        <table className="ms-table o01cw-list" data-tm-members="">
          <thead>
            <tr>
              <th>Member</th>
              <th>Role</th>
              <th>Needs</th>
              <th>Accounts</th>
              <th>
                Sends this week <Sample />
              </th>
              <th className="r">Replies</th>
              <th>Interviews this week</th>
              {CREW.signedIn() ? null : <th>Last active</th>}
            </tr>
          </thead>
          <tbody>
            {ms.map(m => (
              <Line key={m.d.id} K={K} m={m} />
            ))}
            {CREW.signedIn() ? null : <Invited K={K} />}
          </tbody>
        </table>
        {CREW.signedIn() && ms.length < 2 ? <First /> : null}
        <small className="o01cw-foot">A member's accounts send only inside the rules of contact of the team.</small>
      </section>
    </>
  );
}
