/* The team's accounts: one line for each member with the state of both accounts, and the daily limits that hold for each. */
import { useEffect, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import type { App } from "../../../../src/screen-types.ts";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { Figure, Figures, Title } from "../../_kit/react/page.tsx";
import { CONN, type TeamLine } from "../screen-connections.ts";
import { ServiceMark } from "../service-mark.tsx";
import { APPSERVICE } from "../words.ts";
import * as team from "./accounts.ts";
import { Failed } from "./card.tsx";

const State = ({ on }: { on?: boolean }) => (
  <Badge variant={on ? "success" : "neutral"} label={on ? "Connected" : "Not connected"} />
);

function Line({ K, m }: { K: App; m: TeamLine }) {
  const on = team.signedIn(m),
    acc = team.accountsOf(m),
    name = m.name || "Not stated",
    row = on ? { "data-cn-row": team.idOf(m) } : { "data-cn-invited": team.idOf(m) };
  return (
    <tr {...row}>
      <td>
        <span className="ms-who">
          <Face who={{ n: name, i: "", me: team.isMe(m) }} size={28} />
          <span>
            <b>
              {name}
              {team.isMe(m) ? <small> you</small> : null}
            </b>
          </span>
        </span>
      </td>
      <td data-of={APPSERVICE.networkHead}>{on ? <State on={acc.network} /> : null}</td>
      <td data-of={APPSERVICE.emailHead}>{on ? <State on={acc.email} /> : null}</td>
      <td data-of="Sign-in">
        {on ? "Signed in" : "Invited"}
        {!on && m.inviteEndsAt ? <small>The code works until {CONN.when(m.inviteEndsAt)}</small> : null}
      </td>
      <td className="r">
        {!team.waits(m) ? null : team.isMe(m) ? (
          <Button
            size="sm"
            variant="secondary"
            label="Connect yours"
            onClick={() => {
              CONN.N.tab = "connectors";
              CONN.redraw();
            }}
          />
        ) : (
          <Button
            size="sm"
            variant="secondary"
            label={team.reminder(m)}
            icon={<Icon name="bell" />}
            onClick={() => team.remind(K, m)}
            data-cn-remind={team.idOf(m)}
          />
        )}
      </td>
    </tr>
  );
}

export function Team({ K }: { K: App }) {
  const [show, setShow] = useState("all"),
    { members, failed } = team.TEAM,
    limits = team.limits();
  useEffect(() => {
    team.readTeam();
  }, []);
  if (!members)
    return (
      <div className="ms-page" aria-busy="true">
        <Skeleton height={220} />
      </div>
    );
  if (failed)
    return (
      <div className="ms-page">
        <Failed title="The members of the team could not be read here." again={() => team.readTeam(true)} />
      </div>
    );
  /* those who signed in first, then the invitations nobody took yet */
  const all = [...members.filter(team.signedIn), ...members.filter(m => m.access === "invited")],
    need = all.filter(team.waits),
    list = show === "need" ? need : all;
  return (
    <div className="ms-page">
      <section>
        <Title
          said="A reminder is a dry run: nothing is sent."
          end={
            <SegmentedControl size="sm" label="Members shown" value={show} onChange={setShow}>
              <SegmentedControlItem value="all" label={`All ${all.length}`} data-cn-tf="all" />
              <SegmentedControlItem value="need" label={`Needs attention ${need.length}`} data-cn-tf="need" />
            </SegmentedControl>
          }
        >
          Members
        </Title>
        <table className="ms-table o01cx-team">
          <thead>
            <tr>
              <th>Member</th>
              <th>
                <span className="o01cx-net">
                  {APPSERVICE.networkLogo ? <ServiceMark {...APPSERVICE.networkLogo} size={14} /> : null}
                  {APPSERVICE.networkHead}
                </span>
              </th>
              <th>{APPSERVICE.emailHead}</th>
              <th>Sign-in</th>
              <th aria-label="What to do" />
            </tr>
          </thead>
          <tbody>
            {list.map(m => (
              <Line key={team.idOf(m)} K={K} m={m} />
            ))}
          </tbody>
        </table>
        {list.length ? null : (
          <small>{show === "need" ? "Every member has both accounts connected." : "No member yet."}</small>
        )}
      </section>
      {limits.length ? (
        <section>
          <Title said="for each member, from the team's rules of contact">Limits a day</Title>
          <Figures>
            {limits.map(l => (
              <Figure key={l.name} name={l.name} value={l.n} quiet={!l.n} />
            ))}
          </Figures>
        </section>
      ) : null}
    </div>
  );
}
