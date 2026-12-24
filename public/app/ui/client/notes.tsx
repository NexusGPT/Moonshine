/* The Notes tab: the notes of the CRM and those a person of the app writes; the app's own are never sent to the CRM. */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { AppStore } from "../store.ts";
import { APPBRAND } from "../words.ts";
import { signed, whenAt } from "./files.ts";
import { again, useKept } from "./page.ts";
import { Which } from "./parts.tsx";
import { docOf, saveDoc } from "./record.ts";
import type { ClientFound, Visit } from "./types.ts";

type Said = { id: string; own: boolean; at: string; who: string; title: string; text: string };
const crmNotes = (rec: ClientFound) => rec.activity.rows.filter(a => /^note$/i.test(a.type?.label ?? "") && a.text);
export const countNotes = (rec: ClientFound) => crmNotes(rec).length + docOf(rec.client.id).notes.length;
const notesOf = (rec: ClientFound): Said[] =>
  [
    ...crmNotes(rec).map(a => ({
      id: a.id,
      own: false,
      at: a.at ?? "",
      who: a.by?.name || "CRM",
      title: (a.about?.kind !== "company" && a.about?.name) || "About the client",
      text: a.text ?? ""
    })),
    ...docOf(rec.client.id).notes.map(n => ({
      id: n.id,
      own: true,
      at: n.at,
      who: n.who || "Someone",
      title: n.title ?? "",
      text: n.text
    }))
  ].sort((a, b) => b.at.localeCompare(a.at));

function Note({ n, remove }: { n: Said; remove: () => void }) {
  const [open, setOpen] = useState(false),
    long = n.text.length > 260;
  return (
    <article className="cl-note" data-cl2r-note={n.own ? "app" : "crm"}>
      {n.title ? <b>{n.title}</b> : null}
      <p className={long && !open ? "cut" : ""}>{n.text}</p>
      {long ? (
        <Button
          size="sm"
          variant="ghost"
          label={open ? "Show less" : "Show more"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
      ) : null}
      <footer>
        <Face who={{ n: n.who, i: "" }} size={20} />
        <small>
          {n.who} · {whenAt(n.at)} · {n.own ? `kept in ${APPBRAND.name}` : "from the CRM"}
        </small>
        {n.own ? (
          <Button
            className="ms-end"
            size="sm"
            variant="ghost"
            isIconOnly
            label="Remove this note"
            icon={<Icon name="trash-2" />}
            data-tip="Remove this note"
            data-cl2r-nrm=""
            onClick={remove}
          />
        ) : null}
      </footer>
    </article>
  );
}

function Write({ v, done }: { v: Visit; done: () => void }) {
  const [title, setTitle] = useKept("note-title"),
    [text, setText] = useKept("note-text"),
    { id } = v.rec.client,
    end = () => {
      setTitle("");
      setText("");
      done();
    },
    save = () => {
      if (!text.trim()) return;
      docOf(id).notes.push({
        ...signed(v.K),
        uid: AppStore.me()?.userId ?? null,
        title: title.trim(),
        text: text.trim().slice(0, 4000)
      });
      saveDoc(id);
      end();
      again();
    };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape leaves the note from either of its fields
    <div
      className="cl-write"
      onKeyDown={e => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        end();
      }}
    >
      <TextInput
        label="Title of the note"
        isLabelHidden
        placeholder="Title (optional)"
        value={title}
        onChange={t => setTitle(t.slice(0, 90))}
        data-cl2r-ntitle=""
      />
      <TextArea
        label="Text of the note"
        isLabelHidden
        placeholder="What did you learn about this client?"
        rows={4}
        maxLength={4000}
        hasAutoFocus
        value={text}
        onChange={setText}
        data-cl2r-ntext=""
        onKeyDown={e => {
          if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
          e.preventDefault();
          save();
        }}
      />
      <div className="cl-foot">
        <small>Kept in {APPBRAND.name} only, never sent to the CRM</small>
        <span className="ms-end">
          <Button size="sm" variant="ghost" label="Cancel" data-cl2r-ncancel="" onClick={end} />
          <Button
            size="sm"
            variant="primary"
            label="Save note"
            isDisabled={!text.trim()}
            data-tip="Save note  ⌘↵"
            data-cl2r-nsave=""
            onClick={save}
          />
        </span>
      </div>
    </div>
  );
}

export function Notes({ v }: { v: Visit }) {
  const [which, setWhich] = useKept("notes", "all"),
    [draft] = useKept("note-text"),
    [writing, setWriting] = useState(!!draft),
    { activity, client } = v.rec,
    all = notesOf(v.rec),
    own = all.filter(n => n.own).length,
    shown = all.filter(n => which === "all" || n.own === (which === "app")),
    add = (
      <Button
        size="sm"
        variant="secondary"
        label="New note"
        icon={<Icon name="plus" />}
        data-cl2r-newnote=""
        onClick={() => setWriting(true)}
      />
    ),
    remove = (id: string) => {
      const doc = docOf(client.id);
      doc.notes = doc.notes.filter(n => n.id !== id);
      saveDoc(client.id);
      again();
    };
  if (!all.length && !writing)
    return (
      <EmptyState
        icon={<Icon name="sticky-note" size={22} />}
        title="No note yet"
        description="The CRM holds no note for this client and nobody wrote one here."
        actions={add}
      />
    );
  return (
    <div className="cl-stack">
      {writing ? <Write v={v} done={() => setWriting(false)} /> : null}
      {all.length ? (
        <div className="cl-tools">
          <Which
            label="Which notes"
            value={which}
            onChange={setWhich}
            list={[
              { id: "all", label: "All", n: all.length },
              { id: "crm", label: "From the CRM", n: all.length - own },
              { id: "app", label: `Kept in ${APPBRAND.name}`, n: own }
            ]}
          />
          {writing ? null : <span className="ms-end">{add}</span>}
        </div>
      ) : null}
      <div className="cl-notes">
        {shown.map(n => (
          <Note key={n.id} n={n} remove={() => remove(n.id)} />
        ))}
      </div>
      {activity.total > activity.rows.length ? (
        <p className="cl-foot">
          <small>
            The notes of the CRM come from the latest {activity.rows.length} of {activity.total} lines of its activity
          </small>
        </p>
      ) : null}
    </div>
  );
}
