/* The team's rules of contact: four sections, each changed in place with what the change will stop, and the panel of a person
   who is ruled out. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Html, Icon, Score } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Side } from "../../_kit/react/side.tsx";
import { O01CLOCK } from "../data.ts";
import { Logo } from "../need-parts.tsx";
import { CREW, type MemberRow } from "../screen-team.ts";
import { APPBRAND } from "../words.ts";

const { ui, set, startEdit } = CREW;
type Props = { K: App; ms: MemberRow[] };

const job = (p: Person) => p.positions?.[0]?.title || p.current || "";
/** the logo of a client: of its need when it has one, else its first letter */
const ClientLogo = ({ K, name, size }: { K: App; name: string; size: string }) => (
  <Logo
    K={K}
    n={CREW.data(K).needs.find(n => n.client === name) ?? { client: name, domain: "", tone: "soft" }}
    size={size}
  />
);

/** One rule: its name and what it does, and in place of "Change", while it is being changed, what that will stop. */
function Rule(props: Props & { id: "lim" | "wait" | "cli" | "who"; title: string; said: string; children: ReactNode }) {
  const { K, ms, id } = props,
    on = ui.edit === id,
    el = useRef<HTMLElement>(null);
  useEffect(() => {
    if (on) el.current?.scrollIntoView({ block: "nearest" });
  }, [on]);
  const next = on ? CREW.stops(K, ms) : null;
  return (
    <section className={`o01cw-rule ${on ? "on" : ""}`} data-rule={id} data-editing={on ? "" : undefined} ref={el}>
      <Title
        said={props.said}
        end={
          on ? null : (
            <Button
              size="sm"
              variant="secondary"
              label={`Change: ${props.title}`}
              onClick={() => startEdit(K, id)}
              data-s-edit={id}
            >
              Change
            </Button>
          )
        }
      >
        {props.title}
      </Title>
      {props.children}
      {next ? (
        <>
          {next.stops ? (
            <Banner
              status="warning"
              title="What it will stop"
              description={next.lines.map(l => (
                <span key={l} className="o01cw-stop">
                  {l}
                </span>
              ))}
              data-tm-stops=""
            />
          ) : (
            <p data-tm-stops="">{next.lines[0]}</p>
          )}
          <footer>
            <small>For every member, from the next send</small>
            <Button variant="secondary" label="Cancel" onClick={() => set({ edit: null })} data-s-cancel="" />
            <Button variant="primary" label="Save for the team" onClick={CREW.saveRule} data-s-save={id} />
          </footer>
        </>
      ) : null}
    </section>
  );
}

/** the sends of each member today, as a column under the line of the limit */
const Columns = ({ of }: { of: ReturnType<typeof CREW.limits>[number] }) => (
  <span className="o01cw-cols" data-tip="Sends of each member today against the limit">
    {of.who.map(m => (
      <span key={m.id} className={m.over ? "w" : ""} data-tip={`${m.name}: ${m.n} of ${of.max} today`}>
        <i style={{ "--v": Math.min(1, m.n / of.max) }} />
        <small>{m.i}</small>
      </span>
    ))}
  </span>
);

function Limits({ K, ms }: Props) {
  const on = ui.edit === "lim",
    { lim } = ui.draft;
  return (
    <Rule
      K={K}
      ms={ms}
      id="lim"
      title="Daily limits per account"
      said="An account stops at its limit; the rest leaves the next working day."
    >
      <table className="ms-table o01cw-lims">
        <thead>
          <tr>
            <th>Sends</th>
            <th>Each member today</th>
            <th className="r">Most today</th>
            <th className="r">Limit a day</th>
          </tr>
        </thead>
        <tbody>
          {CREW.limits(K, ms).map(l => (
            <tr key={l.key} data-tm-limit={l.key}>
              <td>
                <span className="ms-who">
                  <Icon name={l.icon} size={16} />
                  <span>
                    <b>{l.name}</b>
                    {l.on ? <small>{l.on}</small> : null}
                  </span>
                </span>
              </td>
              <td>
                <Columns of={l} />
              </td>
              <td className={`r num ${l.most ? "" : "z"}`} data-of="most today">
                {l.most}
              </td>
              <td className="r" data-of="a day">
                {on ? (
                  <NumberInput
                    label={`${l.name} a day`}
                    isLabelHidden
                    size="sm"
                    width={92}
                    value={l.max}
                    min={5}
                    max={100}
                    step={5}
                    isIntegerOnly
                    hasNumberSteppers
                    onChange={n => startEdit(K, "lim", { lim: { ...lim, [l.key]: n } })}
                  />
                ) : (
                  <b className="num">{l.max}</b>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {on ? null : <small>Team default. A member can go lower.</small>}
    </Rule>
  );
}

function Wait({ K, ms }: Props) {
  const on = ui.edit === "wait",
    days = CREW.now(K, "wait").wait;
  return (
    <Rule K={K} ms={ms} id="wait" title="Wait before a second contact" said="Same person, any channel, any member.">
      <div className="o01cw-line">
        <span>
          <Icon name="send" size={16} />
          <small>First message</small>
        </span>{" "}
        <span>
          <b data-tm-wait="">{days} days</b>
          <i />
          <small>a reply stops it</small>
        </span>
        <span>
          <Icon name="repeat-2" size={16} />
          <small>Second message</small>
        </span>
      </div>
      {on ? (
        <div className="o01cw-pick">
          <span>Days to wait</span>
          <SegmentedControl
            label="Days to wait"
            value={String(days)}
            onChange={v => startEdit(K, "wait", { wait: +v })}
          >
            {CREW.waits().map(v => (
              <SegmentedControlItem key={v} value={String(v)} label={String(v)} data-s-wait={v} />
            ))}
          </SegmentedControl>
        </div>
      ) : (
        <small>Team default. A member can wait longer.</small>
      )}
    </Rule>
  );
}

function Clients({ K, ms }: Props) {
  const on = ui.edit === "cli",
    list = CREW.now(K, "cli").clients,
    hit = CREW.atClient(K, list),
    [adding, setAdding] = useState(""),
    /* the first few, and every client a person of the open needs works at */
    shown = on ? list : list.filter((n, i) => i < 6 || hit.some(x => x.c === n)),
    out = hit.filter(x => !CREW.isBack(K, x.i)).length,
    change = (clients: string[]) => startEdit(K, "cli", { clients });
  const add = () => {
    const name = adding.trim();
    if (!name) return;
    setAdding("");
    change([...list.filter(n => n.toLowerCase() !== name.toLowerCase()), name]);
  };
  return (
    <Rule
      K={K}
      ms={ms}
      id="cli"
      title="A person at a client is ruled out"
      said={`${APPBRAND.name} reads the current employer before any search result shows.`}
    >
      <div className="o01cw-tokens">
        {shown.map(n => (
          <Token
            key={n}
            label={n}
            icon={<ClientLogo K={K} name={n} size="xs" />}
            color={hit.some(x => x.c === n) ? "red" : "gray"}
            data-tip={hit.some(x => x.c === n) ? "A person of the open needs works here" : undefined}
            onRemove={on ? () => change(list.filter(x => x !== n)) : undefined}
          />
        ))}
        {shown.length < list.length ? (
          <Button
            size="sm"
            variant="ghost"
            label={`${list.length - shown.length} more clients`}
            onClick={() => startEdit(K, "cli")}
          />
        ) : null}
        {!list.length ? <small>No client in the list: nobody is ruled out.</small> : null}
      </div>
      {on ? (
        <div className="o01cw-new">
          <TextInput
            label="Add a client"
            isLabelHidden
            placeholder="Add a client from the CRM"
            value={adding}
            onChange={setAdding}
            onEnter={add}
            data-s-cadd=""
          />
          <Button variant="secondary" label="Add" isDisabled={!adding.trim()} onClick={add} />
        </div>
      ) : (
        <div>
          <b className="o01cw-sub">
            Ruled out now <span className="num">{out}</span>
          </b>
          <List density="compact" hasDividers>
            {hit.map(({ p, i, c }) => {
              const back = CREW.isBack(K, i);
              return (
                <ListItem
                  key={i}
                  data-tm-out={back ? "back" : "out"}
                  isSelected={ui.ro === i}
                  startContent={<Html html={K.av(p, 30)} />}
                  label={p.short || p.name || ""}
                  description={`${job(p)} at ${c}`}
                  endContent={
                    back ? (
                      <Badge variant="success" label="Brought back" />
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        label={`Bring back ${p.short}`}
                        onClick={e => {
                          e.stopPropagation();
                          CREW.openPerson(i);
                        }}
                      >
                        Bring back
                      </Button>
                    )
                  }
                  onClick={() => CREW.openPerson(ui.ro === i ? null : i)}
                />
              );
            })}
          </List>
        </div>
      )}
    </Rule>
  );
}

function Who({ K, ms }: Props) {
  const { who, free } = CREW.now(K, "who");
  return (
    <Rule
      K={K}
      ms={ms}
      id="who"
      title="A person a colleague already contacted"
      said="Who may write to the person next."
    >
      <RadioList
        label="Who may write next"
        isLabelHidden
        size="sm"
        value={String(who)}
        onChange={v => startEdit(K, "who", { who: +v })}
      >
        {CREW.WHO.map(([name, says], i) => (
          <RadioListItem key={name} value={String(i)} label={name} description={says} data-s-who={i} />
        ))}
      </RadioList>
      <div className="o01cw-pick o01cw-free">
        <span>The quiet time, in months</span>
        <SegmentedControl
          size="sm"
          label="The quiet time, in months"
          value={String(free)}
          onChange={v => startEdit(K, "who", { who: 2, free: +v })}
        >
          {["1", "2", "3"].map(v => (
            <SegmentedControlItem key={v} value={v} label={v} />
          ))}
        </SegmentedControl>
      </div>
    </Rule>
  );
}

export const Rules = (p: Props) => (
  <div className="o01cw-two" data-tm-rules="">
    <div>
      <Limits {...p} />
      <Wait {...p} />
    </div>
    <div>
      <Clients {...p} />
      <Who {...p} />
    </div>
  </div>
);

/** A person who works at a client: why they are ruled out, where they were found and the way back. */
export function RuledOut({ K, ms }: Props) {
  const x = CREW.ruledOut(K);
  if (!x) return null;
  const { p, i, c, back, why } = x,
    X = CREW.data(K),
    since = p.positions?.[0]?.from;
  return (
    <Side
      key={i}
      className="tm-ruled"
      label={p.short || p.name || ""}
      mark={<Html html={K.av(p, 36)} />}
      title={p.short || p.name || ""}
      sub={p.current}
      end={
        <>
          <Score of={p} />
          <IconButton
            variant="ghost"
            label="Open the full profile"
            tooltip="Open the full profile"
            icon={<Icon name="maximize-2" size={15} />}
            data-go="o01-person"
            data-arg={`p=${i}`}
          />
        </>
      }
      onClose={() => CREW.openPerson(null)}
      /* each button has a key: a click that brings the person back must not land on the button that takes its place */
      footer={
        back ? (
          <>
            <Button
              key="undo"
              variant="secondary"
              label="Rule out again"
              onClick={() => CREW.ruleOutAgain(K)}
              data-s-undo={i}
            />
            <Button key="need" variant="primary" label="Open the need" data-go="o01-need" />
          </>
        ) : (
          <>
            <Button key="keep" variant="secondary" label="Keep ruled out" onClick={() => CREW.openPerson(null)} />
            <Button
              key="back"
              variant="primary"
              label="Bring back"
              icon={<Icon name="undo-2" />}
              onClick={() => CREW.bringBack(K)}
              data-s-back={i}
            />
          </>
        )
      }
    >
      <Banner
        status={back ? "success" : "error"}
        title={back ? `Brought back for ${why?.scope ?? X.open.need}` : "Ruled out: works at a client of the agency"}
        description={
          back
            ? "Shown again among the people. The rule stays for everyone else."
            : `${c}${since ? `, since ${since}` : ""}. Read from the profile today at ${O01CLOCK.todayAt(240)}.`
        }
        data-tm-back={back ? "" : undefined}
      />
      {back && why?.reason ? (
        <section>
          <Title>Reason</Title>
          <p>{why.reason}</p>
        </section>
      ) : null}
      <section>
        <Title>Where {APPBRAND.name} found the person</Title>
        <List density="compact">
          <ListItem
            startContent={<Logo K={K} n={X.open} size="sm" />}
            label={X.open.need}
            description={[X.open.client, X.searches?.[0]?.name].filter(Boolean).join(" · ")}
            endContent={<Badge label={back ? "In the table" : "Hidden"} />}
          />
        </List>
      </section>
      <section>
        <Title>Client of the agency</Title>
        <List density="compact">
          <ListItem
            startContent={<ClientLogo K={K} name={c} size="sm" />}
            label={c}
            description={`Client of team ${CREW.head(K, ms).name}, in the CRM`}
          />
        </List>
      </section>
      {back ? null : (
        <section className="o01cw-edit">
          <div className="o01cw-field">
            <span>Bring back for</span>
            <SegmentedControl
              label="Bring back for"
              value={ui.everyNeed ? "every" : "this"}
              onChange={v => set({ everyNeed: v === "every" })}
            >
              <SegmentedControlItem value="this" label="This need only" />
              <SegmentedControlItem value="every" label="Every need" />
            </SegmentedControl>
          </div>
          <TextArea
            label="Reason, kept with the person"
            placeholder="Example: the client agreed to a move"
            rows={2}
            value={ui.reason}
            onChange={reason => set({ reason })}
            data-s-reason=""
          />
          <small>The rule stays for every other person at {c}. Any message still checks the other rules.</small>
        </section>
      )}
    </Side>
  );
}
