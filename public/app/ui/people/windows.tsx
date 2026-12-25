/* The windows over the People page: into a need, a new person, who was removed, and the question before a person is removed. */
import type { ReactNode } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { List, ListItem } from "@astryxdesign/core/List";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { openImport } from "../import/open.ts";
import { Logo } from "../need-parts.tsx";
import { APPBRAND, APPSERVICE, plural } from "../words.ts";
import { SAMPLES, addPerson, addToNeed, inIt, remove, restore } from "./actions.ts";
import { Photo } from "./cells.tsx";
import { CP } from "./copy.ts";
import { Double } from "./double.tsx";
import { Q, again, here, isReal, mode, ms, newForm, openNeeds, steps } from "./members.ts";
import { leftSaid, many } from "./said.ts";
import { openSheet } from "./state.ts";
import type { NewPerson } from "./types.ts";
import "./people.css";

const people = (n: number) => plural(n, "person", "people");
const shut = () => openSheet(null);
export const Cancel = ({ label = "Cancel" }: { label?: string }) => (
  <Button variant="secondary" label={label} data-pp-shut="" onClick={shut} />
);
const End = ({ children }: { children: ReactNode }) => <span className="ms-end">{children}</span>;

export function AddToNeed({ K }: { K: App }) {
  const ps = Q.add.ids.map(i => K.P[i]).filter(Boolean),
    needs = openNeeds(K),
    to = needs.find(n => n.i === Q.add.to) ?? needs[0],
    go = to ? ps.length - inIt(K, to, ps) : 0;
  if (!to)
    return (
      <Window
        title="Add to a need"
        width={560}
        onClose={shut}
        footer={
          <End>
            <Cancel />
            <Button variant="primary" label="Create a need" data-go="o01-newneed" />
          </End>
        }
      >
        <EmptyState
          data-pp-noneed=""
          icon={<Icon name="briefcase" size={22} />}
          title="No open need yet"
          description="Create one, then add people to it."
        />
      </Window>
    );
  return (
    <Window
      title={`Add ${people(ps.length)} to a need`}
      sub={ps.map(p => p.short).join(", ")}
      width={560}
      onClose={shut}
      footer={
        <>
          <small>They keep their other needs</small>
          <End>
            <Cancel />
            <Button
              variant="primary"
              label={`Add ${go} to ${to.need}`}
              isDisabled={!go}
              data-pp-addok=""
              onClick={() => addToNeed(K)}
            />
          </End>
        </>
      }
    >
      <div className="pp-form">
        <RadioList
          label="Need"
          value={String(to.i)}
          onChange={v => {
            Q.add.to = Number(v);
            again();
          }}
        >
          {needs.map(n => {
            const there = inIt(K, n, ps),
              count = here(K).filter(p => ms(K, p).some(m => m.n === n.i)).length;
            return (
              <RadioListItem
                key={n.i}
                value={String(n.i)}
                label={n.need}
                description={[
                  n.client,
                  n.clientTeam,
                  people(count),
                  there ? (there === ps.length ? "all already in it" : `${there} already in it`) : ""
                ]
                  .filter(Boolean)
                  .join(" · ")}
                startContent={<Logo K={K} n={n} size="sm" />}
                isDisabled={there === ps.length}
                data-pp-to={n.i}
              />
            );
          })}
        </RadioList>
        <div className="pp-two">
          <span>Step in {to.need}</span>
          <SegmentedControl
            size="sm"
            label={`Step in ${to.need}`}
            value={String(Q.add.st)}
            onChange={v => {
              Q.add.st = Number(v);
              again();
            }}
          >
            {steps()
              .slice(0, 2)
              .map((name, i) => (
                <SegmentedControlItem key={name} value={String(i)} label={name} data-pp-ast={i} />
              ))}
          </SegmentedControl>
        </div>
      </div>
    </Window>
  );
}

function NewPersonForm({ K }: { K: App }) {
  const F = Q.np,
    fields: [id: Exclude<keyof NewPerson, "src">, label: string, hint: string][] = [
      ["name", "Full name", "First and last name"],
      ["title", "Job title", ""],
      ["company", "Company", ""],
      ["city", "Location", "City, country"],
      ["link", `${APPSERVICE.searchHead} link`, "https://"]
    ],
    from: [source: string, label: string][] = [
      ["linkedin", APPSERVICE.searchHead],
      ["search", "People search"],
      ["cv", "A CV"]
    ];
  return (
    <Window
      title="Add a person"
      sub="They join People; add them to a need from there"
      width={520}
      onClose={shut}
      footer={
        <>
          <Button
            variant="secondary"
            label="Import a file"
            icon={<Icon name="file-up" />}
            data-pp-import=""
            onClick={() => {
              shut();
              void openImport();
            }}
          />
          <End>
            <Cancel />
            <Button
              variant="primary"
              label="Add the person"
              isDisabled={!F.name.trim()}
              data-pp-newok=""
              onClick={() => addPerson(K)}
            />
          </End>
        </>
      }
    >
      <div className="pp-form">
        {isReal(K) ? null : (
          <div className="pp-two">
            <small>Fill with a sample person from</small>
            {from.map(([source, label]) => (
              <Button
                key={source}
                size="sm"
                variant="secondary"
                label={label}
                aria-pressed={F.src === source}
                data-pp-fill={source}
                onClick={() => {
                  newForm({ ...SAMPLES[source], src: source });
                  again();
                }}
              />
            ))}
          </div>
        )}
        {fields.map(([id, label, hint]) => (
          <TextInput
            key={id}
            label={label}
            placeholder={hint}
            value={F[id]}
            isRequired={id === "name"}
            hasAutoFocus={id === "name"}
            onChange={v => {
              F[id] = v;
              again();
            }}
            onEnter={() => addPerson(K)}
            data-pp-f={id}
          />
        ))}
      </div>
    </Window>
  );
}

/** who a person removed here (30 days to take back), and who the CRM no longer lists */
function Removed({ K }: { K: App }) {
  const mine = [...Q.removed].filter(([i]) => K.P[i]),
    gone = mode.copy ? (CP.gone?.people ?? []) : [],
    held = new Set(CP.st?.goneInUse),
    n = mine.length + (mode.copy ? (CP.gone?.total ?? CP.st?.counts?.removedPeople ?? 0) : 0);
  return (
    <Window
      title="Removed people"
      sub={n ? `${people(n)}. Removing leaves the CRM as it is` : undefined}
      width={620}
      onClose={shut}
      footer={
        <End>
          {mine.length ? (
            <Button
              variant="secondary"
              label={`Restore all ${mine.length}`}
              data-pp-restoreall=""
              onClick={() => restore()}
            />
          ) : null}
          <Button variant="primary" label="Done" data-pp-shut="" onClick={shut} />
        </End>
      }
    >
      {n ? (
        <List>
          {mine.map(([i, r]) => (
            <ListItem
              key={i}
              startContent={<Html html={K.av(K.P[i], 30)} />}
              label={K.P[i].short}
              description={`${r.why}${r.by ? `, by ${r.by}` : ""}, ${r.at}`}
              endContent={
                <span className="pp-two">
                  <small className="num">{r.left} days left</small>
                  <Button
                    size="sm"
                    variant="secondary"
                    label="Restore"
                    data-pp-restore={i}
                    onClick={() => restore(i)}
                  />
                </span>
              }
            />
          ))}
          {gone.map(l => (
            <ListItem
              key={l.id}
              startContent={<Photo K={K} r={{ id: l.id ?? "", line: l }} size={30} />}
              label={l.name ?? ""}
              description={l.title}
              endContent={<small className="num">{leftSaid(l, held.has(String(l.id)))}</small>}
            />
          ))}
          {gone.length && (CP.gone?.total ?? 0) > gone.length ? (
            <ListItem label={`${many((CP.gone?.total ?? 0) - gone.length)} more`} />
          ) : null}
        </List>
      ) : (
        <EmptyState
          icon={<Icon name="circle-check" size={22} />}
          title="No one removed"
          description={
            mode.copy
              ? "Someone the CRM no longer lists is shown here for 30 days, then erased."
              : "A removed person leaves every need, and stays here 30 days."
          }
        />
      )}
    </Window>
  );
}

const Remove = ({ K }: { K: App }) => (
  <AlertDialog
    isOpen
    onOpenChange={shut}
    title={`Remove ${people(Q.rm.length)} from ${APPBRAND.name}?`}
    description={`${Q.rm.map(i => K.P[i]?.short).join(", ")} ${Q.rm.length === 1 ? "leaves" : "leave"} every need and every search. The messages are kept and the CRM stays as it is. You can restore them for 30 days.`}
    actionLabel="Remove"
    actionVariant="destructive"
    onAction={() => remove(K)}
  />
);

export function Windows({ K }: { K: App }) {
  switch (Q.sheet) {
    case "add":
      return <AddToNeed K={K} />;
    case "new":
      return <NewPersonForm K={K} />;
    case "removed":
      return <Removed K={K} />;
    case "rm":
      return Q.rm.length ? <Remove K={K} /> : null;
    case "dup":
      return <Double K={K} />;
  }
  return null;
}
