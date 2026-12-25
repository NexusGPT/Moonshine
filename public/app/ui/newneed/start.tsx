/* Step 1 of a new need: the client and its team, or an open request of the CRM that fills them. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { List, ListItem } from "@astryxdesign/core/List";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { SelectableCardGroup } from "@astryxdesign/core/SelectableCardGroup";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { Needs } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { Logo, NeedState } from "../need-parts.tsx";
import { Pill } from "../table/cells.tsx";
import { APPBRAND } from "../words.ts";
import {
  crmClients,
  dropRequest,
  find,
  loadClients,
  newClient,
  noCrm,
  pickClient,
  pickPool,
  pickTeam,
  requests
} from "./copy.ts";
import type { StepOf } from "./newneed.tsx";
import { Again, ClientLogo, FindRequest, Line, Loading, RequestText, Requests } from "./parts.tsx";
import { waiting } from "./listed.ts";
import { S, clientOf, clients, request, teamsOf } from "./state.ts";
import { source, sourceOf, weightsSaid } from "./weights.ts";

type Row = { name: string; said: string };
/* the first ones of a long list; the picked one is always among them */
const FIRST = 11;

function rowsOf(X: Needs): Row[] {
  const q = S.q.trim().toLowerCase(),
    list = X.real
      ? crmClients.list
      : clients(X)
          .filter(c => [c.name, ...c.teams].some(t => t?.toLowerCase().includes(q)))
          .map(c => ({
            name: c.name,
            said: `${plus(c.needs.length, "need")} · ${plus(c.teams.filter(Boolean).length, "team")}`
          }));
  return list;
}

/** `own`: the person brings the text, so the client's first open request is not picked with it */
export function Clients({ K, X, own = false }: StepOf & { own?: boolean }) {
  const [whole, setWhole] = useState(false),
    list = rowsOf(X),
    q = S.q.trim(),
    known = [...list.map(c => c.name), ...X.crm.map(r => r.c)].some(n => n.toLowerCase() === q.toLowerCase()),
    mine = S.pool ? null : S.client,
    at = list.findIndex(c => c.name === mine),
    first = list.slice(0, whole ? undefined : FIRST),
    cards: Row[] = [
      /* a client typed here, one of a request, or one further down the list */
      ...(mine && !first.some(c => c.name === mine)
        ? [list[at] ?? { name: mine, said: request(X) || S.carry ? "From the CRM request" : "Typed by hand" }]
        : []),
      ...first
    ],
    off = noCrm();
  return (
    <section>
      <Title
        said={X.real ? null : `${list.length} from the CRM`}
        end={
          <TextInput
            size="sm"
            label="Find a client or a team"
            isLabelHidden
            placeholder="Find a client or a team"
            startIcon={<Icon name="search" />}
            hasClear
            value={S.q}
            onChange={v => find("clients", v)}
            data-s-cq=""
          />
        }
      >
        Pick a client
      </Title>
      {X.real && crmClients.err && !off ? (
        <Line icon="cloud-off" act={<Again data-s-ctry="" onClick={() => loadClients()} />} data-nn-bfail="">
          The CRM did not answer. Type the client, or go on with no client.
        </Line>
      ) : null}
      {X.real && !list.length && !crmClients.err && (!crmClients.done || crmClients.busy) ? (
        <Loading label="Reading the companies in the CRM" />
      ) : null}
      {/* the empty value is "No client" */}
      <SelectableCardGroup
        label="Client"
        isLabelHidden
        controlClassName="nn-clients"
        value={S.pool ? "" : (mine ?? null)}
        onChange={name => {
          if (own) S.picked = name;
          if (name) pickClient(X, name);
          else pickPool();
        }}
      >
        {cards.map(c => (
          <SelectableCard key={c.name} label={c.name} value={c.name} data-s-client={c.name}>
            <span className="nn-client">
              <ClientLogo K={K} X={X} name={c.name} size="lg" />
              <span>
                <b>{c.name}</b>
                <small>{c.said}</small>
              </span>
            </span>
          </SelectableCard>
        ))}
        <SelectableCard label="No client" value="" data-s-pool="">
          <span className="nn-client">
            <span className="nn-ico">
              <Icon name="users" size={18} />
            </span>
            <span>
              <b>No client</b>
              <small>People for the pool</small>
            </span>
          </span>
        </SelectableCard>
      </SelectableCardGroup>
      {list.length > FIRST ? (
        <Button
          size="sm"
          variant="ghost"
          label={whole ? "Show less" : `See the ${list.length - FIRST} others`}
          aria-expanded={whole}
          onClick={() => setWhole(!whole)}
        />
      ) : null}
      {q && !known ? (
        <Line
          icon="search-x"
          act={
            <Button
              size="sm"
              variant="secondary"
              label={`New client "${q}"`}
              icon={<Icon name="plus" />}
              data-s-cnew=""
              onClick={() => newClient(X)}
            />
          }
        >
          {list.length
            ? "Not the one you look for?"
            : off
              ? `Go on with "${q}".`
              : `No client named "${q}" in the CRM.`}
        </Line>
      ) : null}
      {X.real && !q && !list.length && crmClients.done && !crmClients.busy && (off || !crmClients.err) ? (
        <Line icon="building-2">{off ? "" : "No company in the CRM yet. "}Type the name of the client.</Line>
      ) : null}
    </section>
  );
}

/** the weights a team starts from */
function Weights({ client, team }: { client: string; team: string | null }) {
  const s = sourceOf(client, team);
  if (s.from === "none") return <Pill tone="warn" icon="circle-dashed" label="No weights yet" />;
  return (
    <span data-tip={s.said}>
      <Pill
        tone={s.from === "team" ? "good" : "mute"}
        icon={s.from === "team" ? "scale" : "building-2"}
        label={s.from === "team" ? "Weights of the team" : `Uses the weights of ${client}`}
      />
    </span>
  );
}
function NewTeam({ X }: { X: Needs }) {
  const [name, setName] = useState<string | null>(null);
  if (name == null)
    return (
      <Button
        size="sm"
        variant="ghost"
        label="New team"
        icon={<Icon name="plus" />}
        data-s-nt=""
        data-tip={
          X.real ? `Typed in ${APPBRAND.name}: the CRM holds no team` : `Kept with the need in ${APPBRAND.name}`
        }
        onClick={() => setName("")}
      />
    );
  const add = () => {
    if (!name.trim()) return;
    pickTeam(X, name.trim());
    setName(null);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears the field inside it
    <div
      className="nn-add"
      onKeyDown={e => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        setName(null);
      }}
    >
      <TextInput
        size="sm"
        label="Name of the team"
        isLabelHidden
        placeholder="Name of the team, for example Procurement"
        hasAutoFocus
        value={name}
        onChange={setName}
        onEnter={add}
        data-s-ntv=""
      />
      <Button size="sm" variant="secondary" label="Add" isDisabled={!name.trim()} data-s-ntok="" onClick={add} />
      <Button size="sm" variant="ghost" label="Cancel" data-s-ntno="" onClick={() => setName(null)} />
    </div>
  );
}
function Teams({ K, X, client }: StepOf & { client: string }) {
  const teams = teamsOf(X, client),
    needs = clientOf(X, client)?.needs ?? [];
  return (
    <section>
      <Title
        said={
          <span data-tip="Weights come from the team, or from the client when the team has none.">
            {source().title}
          </span>
        }
      >
        Team of {client}
      </Title>
      <div className="nn-picks">
        <RadioList
          label={`Team of ${client}`}
          isLabelHidden
          size="sm"
          value={S.team ?? ""}
          onChange={t => {
            pickTeam(X, t || null);
            const s = sourceOf(client, t || null);
            K.toast(s.from === "none" ? "No weights to take over: set them in Calibration" : `${s.title} taken over`);
          }}
        >
          {teams.map(t => {
            const open = needs.filter(n => n.clientTeam === t && X.needOpen(n)),
              w = sourceOf(client, t);
            return (
              <RadioListItem
                key={t}
                value={t}
                label={t}
                description={
                  <>
                    {open.length
                      ? open.map(n => n.need).join(", ")
                      : S.teams[client]?.includes(t)
                        ? `New team, kept in ${APPBRAND.name}`
                        : "No open need"}
                    {w.from === "team" && w.list ? <small className="nn-ws">{weightsSaid(w.list)}</small> : null}
                  </>
                }
                endContent={<Weights client={client} team={t} />}
                data-s-team={t}
              />
            );
          })}
          <RadioListItem
            value=""
            label="The whole client"
            description="No team of the client named"
            endContent={<Weights client={client} team={null} />}
            data-s-team=""
          />
        </RadioList>
      </div>
      <NewTeam X={X} />
    </section>
  );
}

function FromCrm({ K, X }: StepOf) {
  const from = request(X);
  return (
    <section>
      <Title said={requests.err || noCrm() ? null : waiting(X)}>Open requests in the CRM</Title>
      {X.real && !noCrm() ? <FindRequest /> : null}
      {S.carry ? (
        <Line
          icon="check"
          act={<Button size="sm" variant="ghost" label="Clear" data-s-noreq="" onClick={() => dropRequest(X)} />}
          data-nn-carry=""
        >
          <b>{S.carry.t}</b>, {S.carry.c}. From the CRM: paste its job description in the next step.
        </Line>
      ) : null}
      <Requests K={K} X={X} />
      <RequestText X={X} />
      {from ? (
        <Line
          icon="check"
          act={<Button size="sm" variant="ghost" label="Clear" data-s-noreq="" onClick={() => dropRequest(X)} />}
        >
          {X.real ? "Client, title, place and text" : "Client, team and text"} taken from <b>{from.t}</b>
        </Line>
      ) : S.carry || noCrm() ? null : (
        <small>
          {X.real
            ? "A request fills the client, the title, the place and the text."
            : "A request fills the client, the team and the text."}
        </small>
      )}
      {S.reqObj && S.reqNoText && !S.jd.trim() ? (
        <Line icon="file-question">
          This request has no description in the CRM copy. Paste the job description in the next step.
        </Line>
      ) : null}
    </section>
  );
}
function Last({ K, X, client }: StepOf & { client: string }) {
  const needs = clientOf(X, client)?.needs ?? [];
  if (!needs.length) return null;
  return (
    <section>
      <Title>Last needs of {client}</Title>
      <List>
        {[...needs.filter(X.needOpen), ...needs.filter(n => !X.needOpen(n))].slice(0, 3).map(n => (
          <ListItem
            key={n.i}
            startContent={<Logo K={K} n={n} size="xs" />}
            label={n.need}
            description={`${n.found} found`}
            endContent={<NeedState n={n} />}
          />
        ))}
      </List>
    </section>
  );
}

export const Client = ({ K, X }: StepOf) => (
  <div className="nn-two">
    <div className="nn-col">
      <Clients K={K} X={X} />
      {S.pool ? (
        <p>The people found join the pool of consultants. No weights to take over: set them in Calibration.</p>
      ) : S.client ? (
        <Teams key={S.client} K={K} X={X} client={S.client} />
      ) : null}
    </div>
    <aside className="nn-col">
      <FromCrm K={K} X={X} />
      {S.client && !S.pool ? <Last K={K} X={X} client={S.client} /> : null}
    </aside>
  </div>
);
