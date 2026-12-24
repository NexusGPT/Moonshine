/* The client of a need and what the request says: each value is edited where it stands, and kept in Moonshine only. */
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { Need } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Logo } from "../need-parts.tsx";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { APPBRAND } from "../words.ts";
import { FIELDS, type Fact, type Field, factOf, fromCrm, readCrm, saveFact, setClient } from "./facts.ts";
import { ClientLink, type PartOf, noClient } from "./parts.tsx";
import { clientNames } from "./requests.ts";

const nameOfField = (f: Field) => FIELDS.find(x => x.id === f)?.label ?? "";

function Edit({ f, fact, done }: { f: Field; fact: Fact; done: (typed: string | null) => boolean }) {
  const el = useRef<HTMLInputElement>(null),
    ended = useRef(false),
    day = FIELDS.some(x => x.id === f && x.day),
    end = (save: boolean) => {
      if (ended.current) return;
      ended.current = true;
      if (!done(save ? (el.current?.value ?? "") : null)) ended.current = false;
    };
  useEffect(() => {
    el.current?.focus();
    if (!day) el.current?.select();
  }, [day]);
  return (
    <input
      ref={el}
      className="nd-in"
      type={day ? "date" : "text"}
      autoComplete="off"
      spellCheck={false}
      defaultValue={fact.value}
      aria-label={nameOfField(f)}
      onBlur={() => end(true)}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === "Enter") end(true);
        if (e.key === "Escape") end(false);
      }}
    />
  );
}

function Facts({ K, n, bump }: PartOf) {
  const X = P.data(K),
    [on, setOn] = useState<Field | null>(null),
    own = (n.own || []).map(o => P.asMe(o)?.n).filter(Boolean),
    all = FIELDS.filter(x => x.id !== "reference" || fromCrm(n)).map(x => ({ ...x, fact: factOf(n, x.id) })),
    shown = all.filter(x => x.fact.said || x.fact.wait || on === x.id),
    reasons = [...new Set(all.filter(x => !shown.includes(x)).map(x => x.fact.none))];
  useEffect(() => {
    readCrm(X, n, bump);
  }, [X, n, bump]);
  return (
    <>
      <MetadataList columns="single" label={{ position: "start", width: 104 }} className="nd-meta">
        {shown.map(({ id, icon, label, fact }) => (
          <MetadataListItem key={id} label={label} icon={<Icon name={icon} />} data-s-cl={id}>
            {on === id ? (
              <Edit
                f={id}
                fact={fact}
                done={typed => {
                  if (typed != null && !saveFact(X, n, id, typed)) return false;
                  setOn(now => (now === id ? null : now));
                  P.again(K);
                  return true;
                }}
              />
            ) : fact.wait ? (
              <small>Reading the CRM</small>
            ) : id === "reference" ? (
              <span className="num">{fact.said}</span>
            ) : (
              <button
                type="button"
                className="nd-val"
                aria-label={`${label}: ${fact.said}. Edit`}
                title={fact.tip ?? fact.said}
                data-s-ced={id}
                onClick={() => setOn(id)}
              >
                <span>{fact.said}</span>
                {fact.more ? <small>{fact.more}</small> : null}
              </button>
            )}
            {fact.edited && on !== id ? (
              <small className="nd-edited" data-tip={fact.edited}>
                edited
              </small>
            ) : null}
          </MetadataListItem>
        ))}
        {own.length ? (
          <MetadataListItem label="Owner" icon={<Icon name="user-round" />} data-s-cl="owner">
            {own.join(", ")}
          </MetadataListItem>
        ) : null}
        <MetadataListItem label="CRM" icon={<Icon name="database" />} data-s-cl="crm">
          {fromCrm(n) ? "Synced" : `${APPBRAND.name} only`}
        </MetadataListItem>
      </MetadataList>
      {reasons.map(why => (
        <p key={why} className="nd-miss">
          <small>{why}: </small>
          {all
            .filter(x => !shown.includes(x) && x.fact.none === why)
            .map((x, i) => (
              <span key={x.id}>
                {i ? ", " : ""}
                {x.id === "reference" ? (
                  x.label
                ) : (
                  <button
                    type="button"
                    className="nd-lnk"
                    aria-label={`Add: ${x.label.toLowerCase()}`}
                    data-s-ced={x.id}
                    onClick={() => setOn(x.id)}
                  >
                    {x.label}
                  </button>
                )}
              </span>
            ))}
        </p>
      ))}
    </>
  );
}

function NewClient({ K, n, close }: { K: PartOf["K"]; n: Need; close: () => void }) {
  const X = P.data(K),
    [v, setV] = useState({ name: "", team: "", contact: "", place: "" }),
    name = v.name.trim(),
    known =
      name.length >= 3 &&
      [...X.needs.map(x => x.client), ...clientNames(X)].some(c => c?.toLowerCase() === name.toLowerCase()),
    create = () => {
      if (!name) return;
      setClient(X, n, name, v.team.trim());
      if (v.contact.trim()) saveFact(X, n, "contact", v.contact);
      if (v.place.trim()) saveFact(X, n, "place", v.place);
      close();
      P.again(K);
    },
    field = (id: keyof typeof v, label: string, placeholder?: string) => (
      <TextInput
        label={label}
        placeholder={placeholder}
        value={v[id]}
        onChange={x => setV({ ...v, [id]: x })}
        onEnter={create}
        hasAutoFocus={id === "name"}
        {...{ [`data-s-ncl-${id}`]: "" }}
      />
    );
  return (
    <Dialog isOpen onOpenChange={close} width={440} purpose="form" data-s-clpop="">
      <Layout
        header={<DialogHeader title="New client" subtitle={`Saved in ${APPBRAND.name} only`} onOpenChange={close} />}
        content={
          <LayoutContent>
            <div className="nd-form">
              {field("name", "Client name")}
              {known ? (
                <small data-s-nclbo="">A client with this name exists already. {APPBRAND.name} links the two.</small>
              ) : null}
              {field("team", "Team of the client", "Team or department")}
              {field("contact", "Contact person", "Name or role")}
              {field("place", "Place", "City")}
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <div className="nd-foot">
              <Button variant="secondary" label="Cancel" onClick={close} />
              <Button
                variant="primary"
                label="Create the client"
                isDisabled={!name}
                data-s-ncl-ok=""
                onClick={create}
              />
            </div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

/** no client yet: one of the clients of the other needs, by name */
function Find({ K, n }: PartOf) {
  const X = P.data(K),
    [q, setQ] = useState(""),
    find = q.trim().toLowerCase(),
    names = [...new Set(X.needs.filter(x => !noClient(x)).map(x => x.client))].filter(c =>
      c.toLowerCase().includes(find)
    );
  return (
    <>
      <TextInput
        label="Find a client"
        isLabelHidden
        placeholder="Find a client"
        startIcon={<Icon name="search" />}
        value={q}
        onChange={setQ}
        data-s-cfind=""
      />
      {find ? (
        <div className="nd-found">
          {names.slice(0, 4).map(c => (
            <Button
              key={c}
              size="sm"
              variant="ghost"
              label={c}
              icon={<Icon name="building-2" />}
              data-s-cpick={c}
              onClick={() => {
                setClient(X, n, c);
                P.again(K);
              }}
            />
          ))}
          {names.length ? null : <small>No client of this name yet. Create it with New client.</small>}
        </div>
      ) : null}
    </>
  );
}

export function Client(part: PartOf) {
  const { K, n } = part,
    [making, setMaking] = useState(false),
    none = noClient(n);
  return (
    <section data-s-client="">
      <Title
        end={
          <Button
            size="sm"
            variant="ghost"
            label="New client"
            icon={<Icon name="plus" />}
            data-s-newclient=""
            onClick={() => setMaking(true)}
          />
        }
      >
        Client
      </Title>
      {none ? (
        <Find {...part} />
      ) : (
        <div className="ms-who nd-client">
          <Logo K={K} n={n} size="sm" />
          <b>
            <ClientLink n={n} />
          </b>
        </div>
      )}
      <Facts {...part} />
      {making ? <NewClient K={K} n={n} close={() => setMaking(false)} /> : null}
    </section>
  );
}
