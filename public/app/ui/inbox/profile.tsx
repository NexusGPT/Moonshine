/* The profile beside a conversation: the person's needs with the reading of the open one, their conversations, the facts. */
import { type ReactNode, useEffect } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Kbd } from "@astryxdesign/core/Kbd";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import type { App, Need } from "../../../../src/screen-types.ts";
import { Html, Icon, Score } from "../../_kit/react/kit.tsx";
import { plus } from "../../_kit/react/page.tsx";
import { Side } from "../../_kit/react/side.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { Logo } from "../need-parts.tsx";
import { INBOX } from "../screen-inbox.ts";
import { NoLongerInCrm } from "../table/cells.tsx";
import { saidOf } from "../verdicts.ts";
import { APPBRAND } from "../words.ts";
import { Closed, Facts, NewThreadRow, type Of, Turn } from "./parts.tsx";

const MARK: { [status: string]: string[] } = {
  met: ["good", "check"],
  probable: ["info", "equal"],
  not_stated: ["warn", "circle-help"],
  not_met: ["bad", "x"]
};
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <Collapsible trigger={<b>{title}</b>} defaultIsOpen>
    {children}
  </Collapsible>
);
const NeedLine = (props: { K: App; need: Need; sub: string; end: ReactNode }) => (
  <span className="o01ib-nline" data-ib-in={props.need.i}>
    <Logo K={props.K} n={props.need} size="sm" />
    <span>
      <b>{props.need.need}</b>
      <small>{props.sub}</small>
    </span>
    <Closed K={props.K} need={props.need} />
    {props.end}
  </span>
);

type Shown = ReturnType<typeof INBOX.profile>;
/** what each criterion of the need says of the person */
function Read({ p, crit }: Shown) {
  if (!crit) return <small>{APPBRAND.name} reads this person against the need once its criteria are set.</small>;
  if (p.score == null && crit.length) return <small>{crit[0].r.ev}</small>;
  return (
    <ul className="o01ib-crit">
      {crit.map(({ c, r }) => {
        const [tone, icon] = MARK[r.status] || MARK.not_stated;
        return (
          <li key={c.name} data-ib-crit="" data-tip={r.ev}>
            <span className={`o01mk t-${tone}`}>
              <Icon name={icon} />
            </span>
            <span>{c.name}</span>
            <b>{saidOf(r)}</b>
          </li>
        );
      })}
    </ul>
  );
}
/** a stored application, read by the AI against the open needs */
function Fit({ K, t }: Of) {
  useEffect(() => {
    INBOX.askFit(K, t);
  }, [K, t]);
  return (
    <>
      <small role="status">{INBOX.fitLine(t)}</small>
      {INBOX.fitOf(t)?.sample ? <Html html={AiSampleLine.html(true)} /> : null}
    </>
  );
}

function InNeeds({ K, t, of }: Of & { of: Shown }) {
  const { p, need, fits, also } = of,
    n = also.length + (need ? 1 : 0),
    c = INBOX.entry(t);
  return (
    <section className="o01ib-in" data-ib-needs="">
      <h3>{n ? `In ${plus(n, "need")}` : fits ? "Not in a need yet. Could fit" : "Not in a need yet"}</h3>
      {need ? (
        <Collapsible
          defaultIsOpen
          trigger={
            <NeedLine
              K={K}
              need={need}
              sub={`${need.client} · ${of.stage}`}
              end={of.crit ? <Score of={p} size={32} /> : null}
            />
          }
        >
          <Read {...of} />
        </Collapsible>
      ) : null}
      {also.map(({ need: x, score }) => (
        <NeedLine
          key={x.i}
          K={K}
          need={x}
          sub={x.client}
          end={score == null ? <small className="z">No score yet</small> : <b className="num">{score}</b>}
        />
      ))}
      {!n && fits ? (
        <>
          <NeedLine K={K} need={fits} sub={`${fits.client} · ${fits.clientTeam}`} end={<Score of={p} size={32} />} />
          {t.real ? <Fit K={K} t={t} /> : null}
          <Read {...of} />
        </>
      ) : null}
      {n && !need ? <small>This thread is not attached to a need yet.</small> : null}
      {!n && !fits ? (
        <small>
          {c.status === "declined" ? "Not now." : "Add this person to a need to read the profile against its criteria."}
        </small>
      ) : null}
      {!need && INBOX.holder(t) == null ? <small>Every member sees it until someone takes it.</small> : null}
    </section>
  );
}

export function Profile({ K, t }: Of) {
  const of = INBOX.profile(K, t),
    { p, need, before, next } = of,
    study = (p.education || [])[0],
    studied = study ? [study.school, study.degree, study.field].filter(Boolean).join(", ") : "",
    spoken = (p.languages || []).map(l => l.name).join(", "),
    declined = INBOX.entry(t).status === "declined";
  return (
    <Side
      className="o01ib-profile"
      label={`Profile of ${p.short}`}
      mark={<Html html={K.av(p, 40)} />}
      title={p.short}
      sub={
        <>
          {p.current}
          <br />
          {[K.city(p), p.years_total == null ? "" : `${p.years_total} years`].filter(Boolean).join(" · ")}{" "}
          <NoLongerInCrm p={p} />
        </>
      }
      onClose={() => INBOX.set(K, { prof: false })}
      footer={
        <>
          <Button
            variant="secondary"
            label="Full profile"
            tooltip="Open the full profile"
            icon={<Icon name="user" />}
            data-go="o01-person"
            data-arg={`p=${K.idx(p)}`}
          />
          {need ? (
            <Button variant="secondary" label="Open the need" icon={<Icon name="briefcase" />} data-go="o01-need" />
          ) : (
            <>
              {of.fits && !of.also.length ? (
                <Button
                  variant="secondary"
                  label="Not now"
                  icon={<Icon name="x" />}
                  isDisabled={declined}
                  data-s-decline=""
                  onClick={() => INBOX.change(K, t, { status: "declined" }, "not now. Nothing was sent.")}
                />
              ) : null}
              <Button
                variant="secondary"
                label="Add to a need"
                icon={<Icon name="plus" />}
                endContent={t.kind ? <Kbd keys="a" /> : null}
                data-s-add=""
                onClick={() => INBOX.addTo(K)}
              />
            </>
          )}
        </>
      }
    >
      <InNeeds K={K} t={t} of={of} />
      <Part title="Threads with this person">
        <List>
          {INBOX.threadsOf(t.p).map(o => (
            <ListItem
              key={o.id}
              label={<Facts K={K} t={o} />}
              endContent={<Turn K={K} t={o} />}
              isSelected={o.id === t.id}
              onClick={() => INBOX.go(K, o.id)}
              data-ib-with={o.id}
            />
          ))}
        </List>
        <NewThreadRow K={K} p={t.p} />
      </Part>
      {spoken || studied ? (
        <Part title="Details">
          <MetadataList>
            {spoken ? <MetadataListItem label="Languages">{spoken}</MetadataListItem> : null}
            {studied ? <MetadataListItem label="Studies">{studied}</MetadataListItem> : null}
          </MetadataList>
        </Part>
      ) : null}
      <Part title="Next step">
        <span className="o01ib-next">
          <span>
            <b>{next[0]}</b>
            <small>{next[1]}</small>
          </span>
          <Badge variant={next[2] === "Today" ? "warning" : "neutral"} label={next[2]} />
        </span>
      </Part>
      {before.length ? (
        <Part title="Contacted by the firm">
          <MetadataList>
            {before.map(b => (
              <MetadataListItem key={b.by} label={INBOX.isMe(b.by) ? "You" : INBOX.nameOf(K, b.by)}>
                {[b.day, b.via].filter(Boolean).join(" · ")}
              </MetadataListItem>
            ))}
          </MetadataList>
        </Part>
      ) : null}
    </Side>
  );
}
