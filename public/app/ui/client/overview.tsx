/* The Overview: how the work with the client stands, what is next, the conversations that wait and what happened last. */
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { List, ListItem } from "@astryxdesign/core/List";
import { Icon } from "../../_kit/react/kit.tsx";
import { Figure, Figures, Title } from "../../_kit/react/page.tsx";
import { APPBRAND, plural } from "../words.ts";
import { TalkItem } from "./conversations.tsx";
import { agoDays, daysTo, short } from "./days.ts";
import { needLines, pastSaid, type NeedLine } from "./needs.ts";
import { Q, newNeed, pickTab, startFrom } from "./page.ts";
import { Level, LineItem } from "./parts.tsx";
import { talksOf, yourTurn } from "./record.ts";
import { timeline, type Line } from "./timeline.ts";
import type { Visit } from "./types.ts";

function Numbers({ v }: { v: Visit }) {
  const { client: c, placed } = v.rec,
    last = daysTo(c.lastContact?.at),
    { sent = 0, accepted = 0 } = c,
    now = c.placedNow ?? placed.length,
    ends = placed
      .flatMap(p => p.until ?? [])
      .filter(d => (daysTo(d) ?? -1) >= 0)
      .sort()[0];
  return (
    <Figures>
      <div className="ms-fig" data-cl2-tile="relationship">
        <span>Relationship</span>
        <div className="cl-fig">
          <Level of={c.relationship} />
        </div>
        <small>{last == null ? "No contact noted in the CRM" : `Last contact ${agoDays(-last).toLowerCase()}`}</small>
      </div>
      <Figure name="Acceptance" value={sent ? `${Math.round((100 * accepted) / sent)}%` : "–"} quiet={!sent}>
        <small data-cl2-tile="acceptance">{sent ? `${accepted} of ${sent} sent` : "No proposal sent yet"}</small>
      </Figure>
      <Figure name="Placed now" value={now} quiet={!now}>
        <small data-cl2-tile="placed">
          {now ? (ends ? `The next ends ${short(ends)}` : "No end date stated") : "No one placed now"}
        </small>
      </Figure>
    </Figures>
  );
}

/** no line to show: why, and the way on */
function Nothing({ v, needs }: { v: Visit; needs: NeedLine[] }) {
  if (needs.some(l => l.open)) return <p className="z">Nothing is due, and every open request has its need.</p>;
  const past = pastSaid(needs);
  if (needs.length)
    return (
      <div className="cl-none" data-cl2-state="pastonly">
        <p>
          No open need. {plural(needs.length, "past need")}: {past}.
        </p>
        <Button size="sm" variant="secondary" label="Open the Needs tab" onClick={() => pickTab("needs")} />
      </div>
    );
  return (
    <EmptyState
      data-cl2-state="noneed"
      isCompact
      icon={<Icon name="briefcase" size={22} />}
      title="No need yet"
      description={`Neither the CRM nor ${APPBRAND.name} holds a need for ${v.name}.`}
      actions={
        <Button
          variant="secondary"
          label="New need"
          icon={<Icon name="plus" />}
          data-cl2-newneed=""
          onClick={() => newNeed(v.name)}
        />
      }
    />
  );
}

function Next({ v, lines }: { v: Visit; lines: Line[] }) {
  const needs = needLines(v),
    planned = lines.filter(l => l.up && !l.talk),
    waiting = needs.filter(l => l.open && !l.need).slice(0, 3),
    n = planned.length + waiting.length;
  return (
    <section data-cl2-card="nextsteps">
      <Title said={n || null}>Next steps</Title>
      {n ? (
        <List className="cl-whole">
          {planned.slice(0, 6).map(l => (
            <LineItem key={l.key} l={l} />
          ))}
          {waiting.map(({ key, title, team, request: r }) =>
            r ? (
              <ListItem
                key={key}
                startContent={
                  <span className="cl-ico">
                    <Icon name="circle-dashed" />
                  </span>
                }
                label={`${title} is not started`}
                description={[`Request${r.received ? ` of ${short(r.received)}` : ""}, in the CRM only`, team]
                  .filter(Boolean)
                  .join(" · ")}
                endContent={
                  <Button
                    size="sm"
                    variant="secondary"
                    label="Create the need"
                    data-cl2-create={r.id}
                    onClick={() => startFrom(v, r)}
                  />
                }
              />
            ) : null
          )}
        </List>
      ) : (
        <Nothing v={v} needs={needs} />
      )}
    </section>
  );
}

export function Overview({ v }: { v: Visit }) {
  const lines = timeline(v, Q.more),
    talks = talksOf(v).filter(yourTurn),
    past = lines.filter(l => !l.up);
  return (
    <div className="cl-stack">
      <Numbers v={v} />
      <Next v={v} lines={lines} />
      {v.needs.length ? (
        <section data-cl2-card="conversations">
          <Title
            said={talks.length ? `${talks.length} ${talks.length === 1 ? "waits" : "wait"} for you` : null}
            end={<Button size="sm" variant="ghost" label="Open all" onClick={() => pickTab("conversations")} />}
          >
            Conversations
          </Title>
          {talks.length ? (
            <List>
              {talks.slice(0, 3).map(t => (
                <TalkItem key={t.id} v={v} t={t} />
              ))}
            </List>
          ) : (
            <p className="z">No conversation waits for you.</p>
          )}
        </section>
      ) : null}
      <section data-cl2-card="latest">
        <Title
          said={lines.length}
          end={
            past.length ? (
              <Button
                size="sm"
                variant="ghost"
                label="Open all"
                data-cl2-viewall=""
                onClick={() => pickTab("activity")}
              />
            ) : null
          }
        >
          Latest activity
        </Title>
        {past.length ? (
          <List className="cl-whole">
            {past.slice(0, 3).map(l => (
              <LineItem key={l.key} l={l} />
            ))}
          </List>
        ) : (
          <p className="z">No activity in the CRM for this client yet.</p>
        )}
      </section>
    </div>
  );
}
