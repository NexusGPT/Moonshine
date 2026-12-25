/* "Import people": drop a CSV file, check it, add them. One window, whose view changes: the file, the check, the result. What it
   holds and what each act does is in state.ts. It stands on the body, so it opens over any page. */
import "./import.css";
import { Button } from "@astryxdesign/core/Button";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Link } from "@astryxdesign/core/Link";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Selector } from "@astryxdesign/core/Selector";
import { VisuallyHidden } from "@astryxdesign/core/VisuallyHidden";
import { type ReactNode, useEffect, useRef } from "react";
import type { ImportColumn, ImportField, KnownBy, Unread } from "../../../../src/contracts/import.ts";
import { APP } from "../../_kit/app.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { openView } from "../../_kit/react/view.ts";
import { Window } from "../../_kit/react/window.tsx";
import { SaidLine } from "../missing.tsx";
import { focusIn } from "../not-connected.ts";
import { Q, sources } from "../people/members.ts";
import { plural } from "../words.ts";
import * as I from "./state.ts";
import { addedSaid, changed, people } from "./undo.ts";

const GUIDE = "https://github.com/NexusGPT/moonshine/blob/main/docs/guides/write-a-connector.md";
/* the kinds a browser offers in its file picker. Excel is among them: it is refused with words that say what to do */
const KINDS = ".csv,.txt,.tsv,.xls,.xlsx,text/csv";
const NOWHERE = "nowhere";
const PLACES: { [field in ImportField]: string } = {
  firstName: "First name",
  lastName: "Last name",
  name: "Full name",
  email: "E-mail",
  linkedin: "Profile link",
  title: "Job title",
  company: "Company",
  town: "Location",
  country: "Country",
  phone: "Phone",
  skills: "Skills",
  noEmail: "No e-mail"
};
const isField = (value: string): value is ImportField => Object.hasOwn(PLACES, value);
const OPTIONS = [
  { value: NOWHERE, label: "Not imported" },
  ...Object.entries(PLACES).map(([value, label]) => ({ value, label }))
];
const WHY: { [why in Unread]: string } = {
  "no-name": "no name",
  broken: "broken line",
  twice: "the same person twice in the file"
};
const BY: { [by in KnownBy]: string } = { email: "e-mail", linkedin: "profile link", name: "name and company" };

const number = (n: number) => n.toLocaleString("en");

/** A long name is cut in its middle, so its ending still shows. */
function FileName({ name }: { name: string }) {
  const end = name.length > 24 ? 12 : 0;
  return (
    <span className="im-name" title={name}>
      <span>{end ? name.slice(0, -end) : name}</span>
      {end ? <span>{name.slice(-end)}</span> : null}
    </span>
  );
}

function File({ developer }: { developer: boolean }) {
  const { S } = I;
  if (S.reading)
    return (
      <p className="im-file" data-im-reading="">
        <Icon name="loader" className="nc-spin" />
        <FileName name={S.name} />
      </p>
    );
  return (
    <>
      <FileInput
        label="A CSV file of people"
        isLabelHidden
        mode="dropzone"
        placeholder="Drop a CSV file here, or choose one"
        accept={KINDS}
        value={null}
        status={S.refused ? { type: "error", message: S.refused } : undefined}
        onChange={f => {
          if (f instanceof globalThis.File) I.take(f);
        }}
        data-im-drop=""
      />
      <small>Your CRM can export its people as CSV.</small>
      {developer ? (
        <small>
          Have a developer?{" "}
          <Link href={GUIDE} target="_blank" rel="noreferrer">
            Guide to connect any CRM ↗
          </Link>
        </small>
      ) : null}
    </>
  );
}

/** A figure that opens on its list: the first 50, and how many more. */
function Fold({ words, n, children }: { words: string; n: number; children: ReactNode[] }) {
  if (!n) return null;
  return (
    <Collapsible trigger={words} defaultIsOpen={false} className="im-fold">
      <ul className="im-list">
        {children}
        {n > children.length ? <li>and {number(n - children.length)} more</li> : null}
      </ul>
    </Collapsible>
  );
}
/** The one thing the file changes about people already here. */
const optOutSaid = (n: number) => `${number(n)} already here opted out of e-mail`;
/** Who is not added, and why; nothing for a figure at 0. */
function LeftOut({ first }: { first?: ReactNode }) {
  const { check, asking } = I.S;
  if (!check) return null;
  const { here, unread } = check,
    optOuts = I.S.view === "done" ? I.S.optOuts : check.optOuts;
  return (
    <div className="im-figures" aria-busy={asking}>
      {first}
      <Fold words={`${number(here.n)} already here`} n={here.n}>
        {here.first.map(({ name, by }, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two people can have one name, and the list is drawn whole
          <li key={i}>
            <span className="im-cut">{name}</span> <small>{BY[by]}</small>
          </li>
        ))}
      </Fold>
      {optOuts ? <span data-im-outs="">{optOutSaid(optOuts)}</span> : null}
      <Fold words={`${number(unread.n)} can't be read`} n={unread.n}>
        {unread.first.map(({ line, why }) => (
          <li key={line}>
            Line {number(line)}: {WHY[why]}
          </li>
        ))}
      </Fold>
    </div>
  );
}

/** One column of the file: its name, a value of it, and where it goes. A long one is cut, and read whole with the focus on it. */
function Column({ c }: { c: ImportColumn }) {
  const heading = c.heading || `Column ${c.at + 1}`,
    long = (text: string) => (text.length > 24 ? { tabIndex: 0, title: text } : {});
  return (
    <li className="im-col" data-im-col={c.at}>
      <span className="im-cut" {...long(heading)}>
        {heading}
      </span>
      <small className="im-cut" {...long(c.sample)}>
        {c.sample}
      </small>
      {c.protected ? (
        <small>Never imported</small>
      ) : (
        <Selector
          size="sm"
          width="100%"
          label={`Where ${heading} goes`}
          isLabelHidden
          options={OPTIONS}
          value={I.S.to[c.at] ?? NOWHERE}
          isDisabled={I.S.adding}
          onChange={to => I.send(c.at, isField(to) ? to : null)}
        />
      )}
    </li>
  );
}
function Columns() {
  const { check, folded, to } = I.S,
    all = check?.columns ?? [],
    away = all.filter(c => folded.has(c.at)),
    left = away.filter(c => !to[c.at]).length,
    rows = (list: ImportColumn[]) => (
      <ul className="im-cols">
        {list.map(c => (
          <Column key={c.at} c={c} />
        ))}
      </ul>
    );
  return (
    <div>
      <p className="im-head" aria-hidden="true">
        <span>Column in your file</span>
        <span>Goes to</span>
      </p>
      {rows(all.filter(c => !folded.has(c.at)))}
      {away.length ? (
        <Collapsible
          trigger={left ? `${plural(left, "column", "columns")} not imported` : "Other columns"}
          defaultIsOpen={!I.named() || I.unsure()}
          onOpenChange={open => open || I.folded()}
          className="im-away"
        >
          {rows(away)}
        </Collapsible>
      ) : null}
    </div>
  );
}

function Check() {
  const { S } = I;
  if (I.allHere())
    return (
      <>
        <SaidLine said={{ icon: "check", words: "Everyone in this file is already here." }} />
        {S.check?.unread.n || S.check?.optOuts ? <LeftOut /> : null}
      </>
    );
  return (
    <>
      <div className="im-file">
        <Icon name="file-text" />
        <FileName name={S.name} />
        <Button size="sm" variant="ghost" label="Another file" isDisabled={S.adding} onClick={I.another} />
      </div>
      {I.named() ? (
        <LeftOut first={S.check?.add ? <b data-im-add="">{number(S.check.add)} to add</b> : null} />
      ) : (
        <SaidLine said={{ icon: "triangle-alert", tone: "warn", words: "Choose the column that holds the name." }} />
      )}
      {S.slow ? (
        <ProgressBar label={S.check?.add ? `Adding ${people(S.check.add)}` : "Saving"} isIndeterminate />
      ) : (
        <Columns />
      )}
    </>
  );
}

const Done = () => (
  <>
    {I.S.undone ? (
      <SaidLine said={{ icon: "check", words: I.S.undone }} />
    ) : (
      <>
        <SaidLine said={{ icon: "check", tone: "good", words: addedSaid(I.S) }} />
        <LeftOut />
      </>
    )}
  </>
);

/** What came of the last act, for a screen reader: the window changes without moving the focus. */
function told() {
  const { S } = I;
  if (S.refused) return S.refused;
  if (S.problem) return S.problem.words;
  if (S.view === "done") return S.undoing ? "" : S.undone || addedSaid(S);
  if (S.view !== "check" || S.asking || S.adding || !S.check) return "";
  if (!I.named()) return "Choose the column that holds the name.";
  if (I.allHere())
    return `Everyone in this file is already here.${S.check.optOuts ? ` ${optOutSaid(S.check.optOuts)}.` : ""}`;
  const { add, here, optOuts, unread } = S.check,
    outs = optOuts ? `, ${optOutSaid(optOuts)}` : "";
  return `${number(add)} to add, ${number(here.n)} already here${outs}, ${number(unread.n)} can't be read`;
}

const Undo = () => (
  <Button variant="secondary" label="Undo" isLoading={I.S.undoing} data-im-undo="" onClick={() => void I.undo()} />
);
function Foot({ close }: { close: () => void }) {
  const { S } = I;
  if (S.view === "done" && (S.undone || !S.added))
    return (
      <>
        {S.undone || !S.id ? null : <Undo />}
        <Button variant="primary" label="Done" data-im-main="" onClick={close} />
      </>
    );
  if (S.view === "done")
    return (
      <>
        {S.id ? <Undo /> : null}
        <Button
          variant="primary"
          label="See them"
          isDisabled={S.undoing}
          data-im-main=""
          onClick={() => {
            close();
            Q.show = sources().file.label;
            APP.go("o01-people");
          }}
        />
      </>
    );
  if (I.allHere() && !S.check?.optOuts)
    return <Button variant="primary" label="Done" data-im-main="" onClick={close} />;
  const n = S.check?.add ?? 0,
    outs = S.check?.optOuts ?? 0;
  return (
    <>
      <Button variant="secondary" label="Cancel" isDisabled={S.adding} onClick={close} />
      {S.view === "check" ? (
        <Button
          variant="primary"
          label={n ? `Add ${people(n)}` : outs ? `Mark ${people(outs)} No e-mail` : "Nobody to add"}
          isLoading={S.adding}
          isDisabled={!I.canAdd() && !S.adding}
          data-im-main=""
          onClick={() => void I.add()}
        />
      ) : null}
    </>
  );
}

function Import({ developer, close }: { developer: boolean; close: () => void }) {
  const { S } = I,
    body = useRef<HTMLDivElement>(null);
  /* what had the focus went with the view before: it goes to the next thing to press, so a keyboard takes no more presses than a hand */
  // biome-ignore lint/correctness/useExhaustiveDependencies: the view is what starts it
  useEffect(() => {
    const dialog = body.current?.closest("dialog"),
      next =
        dialog?.querySelector("[data-im-main]:not([disabled], [aria-disabled=true])") ??
        body.current?.querySelector("[data-mode=dropzone] button") ??
        body.current;
    if (next) focusIn(next);
  }, [S.view, S.reading, S.undone]);
  return (
    <Window
      title="Import people"
      width={640}
      purpose={S.adding ? "required" : "form"}
      className="im"
      onClose={() => S.adding || close()}
      footer={
        <>
          {S.problem ? (
            <span className="w">
              {S.problem.words}{" "}
              {S.problem.retry ? <Button size="sm" variant="secondary" label="Try again" onClick={I.retry} /> : null}
            </span>
          ) : null}
          <span className="ms-end">
            <Foot close={close} />
          </span>
        </>
      }
      data-im={S.view}
    >
      <div ref={body} key={S.view} className="im-view">
        {S.view === "file" ? <File developer={developer} /> : S.view === "check" ? <Check /> : <Done />}
      </div>
      <VisuallyHidden>
        <span role="status">{told()}</span>
      </VisuallyHidden>
    </Window>
  );
}

let open = false;
export function show(developer: boolean) {
  if (open) return;
  open = true;
  const from = document.activeElement,
    box = document.body.appendChild(document.createElement("div")),
    view = openView(box, () => <Import developer={developer} close={close} />),
    draw = () => view.draw(APP, "");
  function close() {
    open = false;
    I.end();
    view.close();
    box.remove();
    if (from instanceof HTMLElement && from.isConnected) from.focus();
  }
  I.start({
    draw,
    added: changed
  });
  draw();
}
