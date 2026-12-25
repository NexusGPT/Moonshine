/* The panel "Add to the CRM" as it is drawn: the person, a line per field with its two actions, what is not sent, and the
   answer of the CRM. What it holds and sends is in ../crm-write.ts. */
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Icon } from "../../_kit/react/kit.tsx";
import { openView } from "../../_kit/react/view.ts";
import { Window } from "../../_kit/react/window.tsx";
import { APP } from "../../_kit/app.ts";
import * as W from "../crm-write.ts";
import type { Fld } from "../crm-write.ts";
import { one } from "../dom.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import "./panel.css";

const { S } = W;
const TITLE: { [kind: string]: string } = {
  candidate: "Add to the CRM",
  note: "Add a note in the CRM",
  state: "Change the state in the CRM"
};

/** a value; a list as one word after the other, a changed state with the one before it */
function Value({ f }: { f: Fld }) {
  if (!W.has(f.v)) return <span className="bwp-ns">{W.NS}</span>;
  if (f.role) return null;
  if (f.chips)
    return (
      <span className="bwp-chips">
        {f.v.map(x => {
          const [name, level] = Array.isArray(x) ? x : [x];
          return (
            <span key={name}>
              {name}
              {level ? <small> {level}</small> : null}
            </span>
          );
        })}
      </span>
    );
  if (f.was !== undefined)
    return (
      <>
        <small>{W.said(f, f.was)}</small> <Icon name="arrow-right" size={13} /> <b>{W.said(f, f.v)}</b>
      </>
    );
  return f.wrap ? f.v : <span className="bwp-cut">{W.said(f, f.v)}</span>;
}

/** the field while it is changed: Enter keeps it, Escape leaves it as it was */
function Editor({ f }: { f: Fld }) {
  const box = useRef<HTMLSpanElement>(null),
    hook = { "data-bw-input": f.k },
    /* the field is read again, and the focus is on its button */
    leave = (how: () => void) => {
      how();
      document.querySelector<HTMLElement>(`[data-bw-change="${f.k}"]`)?.focus();
    },
    done = () => leave(W.save),
    typed = {
      ...hook,
      label: f.l,
      isLabelHidden: true,
      value: S.text,
      onChange: (v: string) => {
        S.text = v;
        W.draw();
      }
    };
  /* ready to type after the value that is there */
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("input, textarea, button");
    el?.focus();
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
      el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears the field inside it
    <span
      ref={box}
      className="bwp-ed"
      onKeyDown={e => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        /* the dialog would close */
        e.preventDefault();
        leave(W.drop);
      }}
    >
      {f.pick ? (
        <Selector
          {...hook}
          size="sm"
          label={f.l}
          isLabelHidden
          value={W.vtext(f)}
          options={f.pick.map(value => ({ value, label: W.said(f, value) }))}
          onChange={v => {
            S.text = v;
            done();
          }}
        />
      ) : f.wrap ? (
        <TextArea {...typed} size="sm" rows={3} />
      ) : (
        <TextInput {...typed} size="sm" onEnter={done} />
      )}
      <Button size="sm" variant="ghost" label="Done" data-bw-save={f.k} onClick={done} />
    </span>
  );
}

/** the box that sends a field or leaves it out, in place of its icon while the fields are chosen */
const Tick = ({ f, icon }: { f: Fld; icon?: string }) =>
  S.choose ? (
    <CheckboxInput
      size="sm"
      label={`Send ${f.l.toLowerCase()}`}
      isLabelHidden
      value={f.on}
      isDisabled={W.locked() || f.need || !W.has(f.v)}
      onChange={on => W.send(f, on)}
      data-bw-tick={f.k}
    />
  ) : icon ? (
    <Icon name={icon} />
  ) : null;
/** "Change" and "Leave out": seen on the line under the pointer or with the focus */
function Acts({ f }: { f: Fld }) {
  if (!f.on && W.has(f.v))
    return (
      <span className="bwp-left">
        <small>Left out</small>
        <Button
          size="sm"
          variant="ghost"
          label={`Send ${f.l.toLowerCase()}`}
          data-bw-send={f.k}
          onClick={() => W.send(f, true)}
        >
          Send
        </Button>
      </span>
    );
  if (W.locked() || f.fixed) return null;
  const leave = f.need ? null : (
      <Button
        size="sm"
        variant="ghost"
        label={`Leave out ${f.l.toLowerCase()}`}
        data-bw-leave={f.k}
        onClick={() => W.send(f, false)}
      >
        Leave out
      </Button>
    ),
    /* an email address is the one value that is asked about without the pointer on it */
    asked = f.k === "email" && S.kind === "candidate" && W.has(f.v);
  return (
    <>
      <span className="bwp-acts">
        <Button
          size="sm"
          variant="ghost"
          label={`Change ${f.l.toLowerCase()}`}
          data-bw-change={f.k}
          onClick={() => W.change(f)}
        >
          Change
        </Button>
        {asked ? null : leave}
      </span>
      {asked ? leave : null}
    </>
  );
}

function Line({ f }: { f: Fld }) {
  const out = !f.on && W.has(f.v) ? "out" : "",
    bad = S.phase === "refused" && S.field === f.k ? "bad" : "";
  if (S.edit === f.k)
    return (
      <div className="bwp-r" data-f={f.k}>
        <Icon name={f.i} />
        <span className="bwp-l">{f.l}</span>
        <Editor f={f} />
      </div>
    );
  return (
    <div className={`bwp-r ${out} ${bad}`} data-f={f.k}>
      <Tick f={f} icon={f.i} />
      {f.role ? (
        <>
          <span className="bwp-v bwp-cut">
            {f.v.title} <small>· {[f.v.company, f.v.town].filter(Boolean).join(", ")}</small>
          </span>
          <small className="num">
            {f.v.from} to {f.v.to}
          </small>
        </>
      ) : (
        <>
          <span className="bwp-l">{f.l}</span>
          <span className="bwp-v">
            <Value f={f} />
          </span>
        </>
      )}
      <Acts f={f} />
    </div>
  );
}

const WHO = ["first", "last", "title", "town", "country"];
function Who() {
  const fs = WHO.map(W.must);
  if (fs.some(f => f.k === S.edit)) return fs.map(f => <Line key={f.k} f={f} />);
  const [first, last, title, town, country] = fs.map(f => (
    <span key={f.k} data-f={f.k}>
      <Tick f={f} />
      <span className={f.on ? "" : "out"}>{W.vtext(f) || W.NS}</span>
    </span>
  ));
  return (
    <div className="bwp-r bwp-who">
      <span>
        <b>
          {first} {last}
        </b>
        <br />
        {title} · {town}, {country}
      </span>
      {W.locked() ? null : (
        <span className="bwp-acts">
          <Button
            size="sm"
            variant="ghost"
            label="Change the name, the title and the place"
            data-bw-change="first"
            onClick={() => W.change(W.must("first"))}
          >
            Change
          </Button>
        </span>
      )}
    </div>
  );
}

/** what the write is about, under the title */
function Target() {
  const p = W.who();
  if (S.kind === "candidate")
    return (
      <span className="bwp-tg" data-bw-target="">
        <Icon name="user-plus" size={13} />
        <span>
          A new candidate in the CRM · <b data-bw-count="">{W.sends().length} fields</b> will be written
        </span>
        {W.locked() ? null : (
          <span className="ms-end">
            <Switch size="sm" label="Choose fields" value={S.choose} onChange={W.choose} data-bw-choose="" />
          </span>
        )}
      </span>
    );
  const no = W.crmNo(p);
  return (
    <span className="bwp-tg" data-bw-target="">
      <Icon name="database" size={13} />
      <span>
        Writes to{" "}
        <b>
          {p.name}
          {no ? `, candidate ${no}` : ""}
        </b>{" "}
        in the CRM
      </span>
      {W.dnc(p) ? (
        <span className="ms-end bwp-dnc" data-bw-dnc="">
          <Icon name="ban" size={12} /> Do not contact
        </span>
      ) : W.crmState(p) ? (
        <span className="ms-end">{W.crmState(p)}</span>
      ) : null}
    </span>
  );
}

function Note({ icon, bad, children, ...hook }: { icon: string; bad?: boolean; children: ReactNode }) {
  return (
    <p className={`bwp-note ${bad ? "bad" : ""}`} role={bad ? "alert" : "status"} {...hook}>
      <Icon name={icon} size={15} />
      <span>{children}</span>
    </p>
  );
}
/** what the person must know before the fields: the mark of the CRM, writing switched off, what came of the last write */
function Notes() {
  const f = W.get(S.field),
    kept = "Nothing was written; your changes are kept.";
  return (
    <>
      {W.dnc(S.person) ? (
        <Note icon="ban" data-bw-dnc="">
          The CRM marks {W.who().name} "Do not contact". A note only: the note does not change the mark, and{" "}
          {APPBRAND.name} writes no message to this person.
        </Note>
      ) : null}
      {S.server && !W.enabled() && S.phase !== "off" ? (
        <Note icon="cloud-off" data-bw-off="">
          <b>{S.server.reason || "Writing to the CRM is switched off on this server"}.</b> You can read and change the
          fields; nothing can be written yet.
        </Note>
      ) : null}
      {S.phase === "refused" ? (
        <Note icon="circle-alert" bad data-bw-err="">
          <b>The CRM refused the write.</b> The CRM's reason: "{S.reason}"{" "}
          {f ? `Change the ${f.l.toLowerCase()} or leave it out` : "Change the fields"}, then try again. {kept}
        </Note>
      ) : S.phase === "off" ? (
        <Note icon="cloud-off" bad data-bw-err="">
          <b>Not written.</b> The server answered: "{S.reason}". {kept}
        </Note>
      ) : S.phase === "failed" ? (
        <Note icon="circle-alert" bad data-bw-err="">
          <b>{APPBRAND.name} could not send the write.</b> {S.reason}. {kept}
        </Note>
      ) : S.phase === "writing" ? (
        <Note icon="loader-circle" data-bw-wk="">
          {APPBRAND.name} is writing to the CRM. The fields are locked until the CRM answers.
        </Note>
      ) : null}
    </>
  );
}

const lines = (keys: string[]) => keys.map(k => <Line key={k} f={W.must(k)} />);
function Fields() {
  if (S.kind !== "candidate")
    return (
      <>
        {S.F.map(f => (
          <Line key={f.k} f={f} />
        ))}
        {S.kind === "state" ? (
          <p>Only the state changes. The other fields of the record stay as they are in the CRM.</p>
        ) : null}
      </>
    );
  const roles = S.F.filter(f => f.role);
  return (
    <>
      <Who />
      {lines(["email", "source", "state", "avail", "mob", "comment"])}
      <h3>Skills and background</h3>
      {lines(["skills", "band", "training", "langs", "diplomas", "expert", "activity", "tools"])}
      {roles.length ? <h3>Past roles</h3> : null}
      {lines(roles.map(f => f.k))}
    </>
  );
}

/** who writes, and what stays out of the CRM */
function Meta() {
  const name = W.me(),
    you = <b data-bw-owner="">{name ? `you (${name})` : "you"}</b>;
  return (
    <small data-bw-meta="">
      {S.kind === "candidate" ? (
        <>
          {W.sample() ? `No match in the CRM by ${APPSERVICE.search} link or name. ` : ""}Owner in the CRM: {you}. Not
          sent: score, needs, notes, messages, photo.
        </>
      ) : S.kind === "note" ? (
        <>Written in the CRM by: {you}. Not sent: score, needs, other notes, messages, photo.</>
      ) : (
        <>Changed in the CRM by: {you}. Not sent: status in other needs, score, notes.</>
      )}
    </small>
  );
}
function Foot() {
  const n = W.sends().length,
    writing = W.locked(),
    again = S.phase === "refused" || S.phase === "failed",
    can = W.enabled() && n > 0 && !W.missingNeed();
  return (
    <>
      <Meta />
      <hr />
      <small data-bw-nothing="">
        {writing
          ? `Writing ${n} fields. Keep this page open.`
          : !S.server
            ? "Reading the server"
            : !W.enabled()
              ? "Writing is switched off"
              : W.missingNeed()
                ? "Write the text of the note first"
                : "Nothing is written before you click."}
      </small>
      <span className="ms-end">
        <Button variant="secondary" label="Cancel" isDisabled={writing} data-bw-close="" onClick={W.close} />
        <Button
          variant="primary"
          label={writing ? "Writing to the CRM" : again ? "Try again" : "Write to the CRM"}
          icon={<Icon name={again ? "rotate-cw" : "database"} />}
          isLoading={writing}
          isDisabled={!writing && !can}
          data-bw-write=""
          onClick={() => W.write()}
        />
      </span>
    </>
  );
}

function Result() {
  const { name } = W.who(),
    no = <span className="num">{S.crmId}</span>,
    there = S.phase === "exists";
  return (
    <div className="bwp-ok" role="status" {...(there ? { "data-bw-exists": "" } : { "data-bw-ok": "" })}>
      <Icon name={there ? "database" : "check"} size={18} />
      <h3>{there ? "Already in the CRM" : "Written to the CRM"}</h3>
      <p>
        {there ? (
          <>
            The CRM already holds {name} as candidate {no}. Nothing was written.
          </>
        ) : S.kind === "candidate" ? (
          <>
            {name} is in the CRM as candidate {no}. {S.sent} fields written, with you as owner.
          </>
        ) : S.kind === "note" ? (
          <>The note is in the CRM as action {no}.</>
        ) : (
          <>
            {name} is now "{W.vtext(W.must("state"))}" in the CRM.
          </>
        )}
      </p>
    </div>
  );
}

function Panel() {
  const body = useRef<HTMLDivElement>(null),
    done = S.phase === "written" || S.phase === "exists",
    /* under the page's top bar, which stays in sight, 8 px from the edges */
    bar = one(document, ".main > .top")?.getBoundingClientRect().bottom ?? 0;
  /* what came of a write is read first, and the focus stays in the panel when the pressed button goes */
  // biome-ignore lint/correctness/useExhaustiveDependencies: `phase` is what starts it
  useEffect(() => {
    if (S.phase === "review") return;
    body.current?.scrollIntoView({ block: "start" });
    const dialog = body.current?.closest("dialog");
    if (!dialog?.contains(document.activeElement)) dialog?.querySelector<HTMLElement>("[data-bw-close]")?.focus();
  }, [S.phase, S.kind]);
  return (
    <Window
      title={
        <>
          {TITLE[S.kind]}
          {W.sample() ? (
            <em className="bwp-smp" data-bw-smp="">
              sample
            </em>
          ) : null}
        </>
      }
      sub={done ? undefined : <Target />}
      width={560}
      position={{ top: Math.round(bar) + 8, end: 8 }}
      purpose={W.locked() ? "required" : "form"}
      className="bwp"
      onClose={W.close}
      footer={
        done ? (
          <>
            {S.phase === "exists" ? (
              <Button
                variant="primary"
                label="Add a note instead"
                icon={<Icon name="sticky-note" />}
                data-bw-asnote=""
                onClick={W.asNote}
              />
            ) : null}
            <Button variant="secondary" label="Close" data-bw-close="" onClick={W.close} />
          </>
        ) : (
          <Foot />
        )
      }
      data-bw-panel=""
      data-bw-kind={S.kind}
      data-bw-phase={S.phase}
    >
      <div ref={body}>
        {done ? (
          <Result />
        ) : (
          <>
            <Notes />
            <Fields />
          </>
        )}
      </div>
    </Window>
  );
}

/** Draws the panel over the page. It stands on the body: a redraw of the page does not touch it. */
export function openPanel() {
  const from = document.activeElement,
    box = document.body.appendChild(document.createElement("div")),
    view = openView(box, Panel),
    draw = () => view.draw(APP, "");
  draw();
  return {
    draw,
    close() {
      view.close();
      box.remove();
      if (from instanceof HTMLElement) from.focus();
    }
  };
}
