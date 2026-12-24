/* The Contacts tab: every contact of the client in the CRM, who decides, and the way to write to or call them. */
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Selector } from "@astryxdesign/core/Selector";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { plural } from "../words.ts";
import { short } from "./days.ts";
import { again, useKept } from "./page.ts";
import { ContactFace, Find, Which } from "./parts.tsx";
import { decide, docOf, flat, nameOf } from "./record.ts";
import type { Contact, Visit } from "./types.ts";
import { teamOf } from "./values.ts";

const Way = ({ c, to, icon, label }: { c: Contact; to: string; icon: string; label: string }) => (
  <Button
    size="sm"
    variant="ghost"
    isIconOnly
    href={to}
    label={`${label} ${nameOf(c)}`}
    icon={<Icon name={icon} />}
    data-tip={`${label} ${nameOf(c)}`}
  />
);

export function Contacts({ v }: { v: Visit }) {
  const [which, setWhich] = useKept("contacts", "all"),
    [team, setTeam] = useKept("contacts-team"),
    [word, setWord] = useKept("contacts-word"),
    { id } = v.rec.client,
    { decides } = docOf(id),
    all = v.rec.contacts.filter(c => !c.removedAt),
    gone = v.rec.contacts.length - all.length,
    teams = [...new Set(all.map(c => teamOf(c.department)))],
    shown = all.filter(
      c =>
        (which === "all" || decides[c.id]) &&
        (!teams.includes(team) || teamOf(c.department) === team) &&
        flat([c.name, c.role, c.department, c.email, c.town].join(" ")).includes(flat(word))
    ),
    foot = `From the CRM${gone ? `. ${plural(gone, "contact")} gone from the CRM ${gone === 1 ? "is" : "are"} left out` : ""}.`;
  if (!all.length)
    return (
      <EmptyState
        icon={<Icon name="contact" size={22} />}
        title="No contact in the CRM yet"
        description={gone ? foot : "The CRM lists no contact for this client."}
      />
    );
  return (
    <section data-cl2-card="contacts-tab">
      <Title said={all.length} end={<Find label="Find a contact" value={word} onChange={setWord} />}>
        Contacts
      </Title>
      <div className="cl-tools">
        <Which
          label="Which contacts"
          value={which}
          onChange={setWhich}
          list={[
            { id: "all", label: "All", n: all.length },
            { id: "decides", label: "Decides", n: all.filter(c => decides[c.id]).length }
          ]}
        />
        {teams.length > 1 ? (
          <Selector
            size="sm"
            variant="secondary"
            label="Team"
            isLabelHidden
            value={teams.includes(team) ? team : "all"}
            options={[{ value: "all", label: "All teams" }, ...teams.map(t => ({ value: t, label: t }))]}
            onChange={t => setTeam(t === "all" ? "" : t)}
          />
        ) : null}
      </div>
      <table className="ms-table cl-table" aria-label="Contacts">
        <thead>
          <tr>
            <th>Name</th>
            <th>Role</th>
            <th>Team</th>
            <th>Last contact</th>
            <th aria-label="What to do" />
          </tr>
        </thead>
        <tbody>
          {shown.map(c => (
            <tr key={c.id} data-cl-contact={c.id}>
              <td>
                <span className="ms-who">
                  <ContactFace of={c} />
                  <span>
                    <b>{nameOf(c)}</b>
                    {c.email ? <small title={c.email}>{c.email}</small> : null}
                  </span>
                </span>
              </td>
              <td>{c.role || <span className="z">Not stated</span>}</td>
              <td>{teamOf(c.department)}</td>
              <td className={c.lastContact ? "" : "z"}>{c.lastContact ? short(c.lastContact) : "Never"}</td>
              <td className="r cl-act">
                <ToggleButton
                  size="sm"
                  label="Decides"
                  icon={<Icon name="user-check" />}
                  isPressed={!!decides[c.id]}
                  data-tip={decides[c.id] ? "Remove the mark" : "Mark as the one who decides"}
                  data-cl2r-decide={c.id}
                  onPressedChange={() => {
                    decide(id, c.id);
                    again();
                  }}
                />
                {c.email ? <Way c={c} to={`mailto:${c.email}`} icon="mail" label="Write to" /> : null}
                {c.phone ? <Way c={c} to={`tel:${c.phone.replace(/[^+\d]/g, "")}`} icon="phone" label="Call" /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length ? null : <p className="z cl-foot">No contact matches.</p>}
      <p className="cl-foot">
        <small data-cl-from="">{foot}</small>
      </p>
    </section>
  );
}
