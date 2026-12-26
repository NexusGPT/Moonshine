/* The small parts the list of the team, a member's panel and a member's page share. */
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { List, ListItem } from "@astryxdesign/core/List";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import type { App } from "../../../../src/screen-types.ts";
import { Faces, Icon } from "../../_kit/react/kit.tsx";
import { Figure, Figures } from "../../_kit/react/page.tsx";
import { Logo } from "../need-parts.tsx";
import { DASH } from "../screen-dash.ts";
import { CREW, type MemberRow } from "../screen-team.ts";
import { ServiceMark } from "../service-mark.tsx";
import { APPWORDS } from "../words.ts";
import { accountsOf, remind } from "./edits.ts";

/** Marks a figure that has no real source yet; a signed-in person sees none, so no mark. */
export const Sample = () =>
  CREW.signedIn() ? null : (
    <Badge className="o01cw-sample" label="sample" data-tip="Sample figure: no real source yet" />
  );

/** The sends of a week, a bar for each day; `days` writes the day and its count under each bar. */
export function Week({ of, days }: { of: number[]; days?: boolean }) {
  const most = Math.max(...of);
  if (!most && !days) return null;
  return (
    <span className={`o01cw-week ${days ? "days" : ""} ${most ? "" : "none"}`} data-tm-week="">
      {of.map((n, i) => {
        const now = i === CREW.today();
        return (
          <span key={CREW.DAYS[i]} className={now ? "now" : ""} data-tip={days ? null : `${CREW.DAYS[i]}: ${n} sends`}>
            <i style={{ "--v": n ? Math.max(0.06, n / most) : 0 }} />
            {days ? (
              <small>
                {now ? "Today" : CREW.DAYS[i]} <b className="num">{n}</b>
              </small>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}

/** the week of one member in figures, over its bars */
export function MemberWeek({ m, all }: { m: MemberRow; all: MemberRow[] }) {
  const today = m.week[CREW.today()],
    most = today > 0 && all.every(x => x === m || x.week[CREW.today()] < today);
  return (
    <div className="o01cw-mine">
      <Figures>
        <Figure name="Sends" value={m.sends} quiet={!m.sends} />
        <Figure name="Replies" value={m.b.rep || 0} quiet={!m.b.rep} />
        <Figure name="Interviews this week" value={m.b.int} quiet={!m.b.int}>
          <small>{m.b.partner || !m.b.target ? "no target" : `of ${m.b.target}`}</small>
        </Figure>
        <Figure name="To review" value={m.b.rev || 0} quiet={!m.b.rev} />
      </Figures>
      <Week of={m.week} days />
      {most ? <small>The most sends of the team today</small> : null}
    </div>
  );
}

const STATE: { [state: string]: { variant: "success" | "error" | "warning" | "neutral"; label: string } } = {
  ok: { variant: "success", label: "Connected" },
  bad: { variant: "error", label: "Signed out" },
  warn: { variant: "warning", label: "Not connected" },
  none: { variant: "neutral", label: "No seat" }
};
/** the logo of the service an account is at, when its connector has one, else an icon */
export const AccountMark = ({ of: a, size }: { of: ReturnType<typeof accountsOf>[number]; size: number }) =>
  a.logo ? <ServiceMark {...a.logo} size={size} /> : <Icon name={a.icon} size={size} />;

/** A member's three accounts: the state, what is wrong and the button that asks for it, and today's sends against the limits. */
export const Accounts = ({ m }: { m: MemberRow }) => (
  <div className="o01cw-accs">
    {accountsOf(m).map(a => (
      <div key={a.name} data-tm-acc={a.state}>
        <AccountMark of={a} size={16} />
        <div>
          <b>{a.name}</b>
          {/* a detail that only says the state again is left out */}
          {a.state === "none" || /^(connected|not connected yet)$/i.test(a.detail) ? null : <small>{a.detail}</small>}
        </div>
        <Badge {...STATE[a.state]} />
        {a.today.map(t => (
          <ProgressBar
            key={t.name}
            className="o01cw-use"
            label={`${t.name} today`}
            value={t.n}
            max={t.max}
            variant={t.n >= t.max ? "warning" : "accent"}
            hasValueLabel
            formatValueLabel={(n, max) => `${n} of ${max}`}
          />
        ))}
        {a.state === "bad" || a.state === "warn" ? (
          <Button
            size="sm"
            variant="secondary"
            label={a.state === "bad" ? "Ask to sign in" : "Send a reminder"}
            onClick={() => remind(m)}
          />
        ) : null}
      </div>
    ))}
  </div>
);

/** The open needs a member works on; a click opens the need. */
export function NeedsOf({ K, m }: { K: App; m: MemberRow }) {
  const word = (i: number) => APPWORDS.stage(i).toLowerCase();
  if (!m.needs.length) return <small>No need yet</small>;
  return (
    <List density="compact" hasDividers>
      {m.needs.map(n => (
        <ListItem
          key={n.i}
          data-tm-needline=""
          startContent={<Logo K={K} n={n} size="sm" />}
          label={n.need}
          description={
            <>
              {n.client} · {n.clientTeam}
              <br />
              {n.found} {word(0)}, {n.contacted} {word(2)}, {n.replied} {word(3)}
            </>
          }
          endContent={
            m.b.partner ? (
              <Faces who={n.own || []} size={20} />
            ) : (
              <small>{n.own[0]?.n === m.b.own ? "Lead" : "With"}</small>
            )
          }
          onClick={() => DASH.need(K, n)}
        />
      ))}
    </List>
  );
}
