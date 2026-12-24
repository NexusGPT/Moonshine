/* The other ways to a search: a prompt, a similar profile, a Boolean, each in its window; and the question before a hand-made search is
   replaced. */
import { useEffect, useState, type ReactNode } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Token } from "@astryxdesign/core/Token";
import type { NewNeedSearch } from "../../../../src/screen-types-answers.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { AiSampleLine } from "../ai-sample-line.ts";
import { APPBRAND } from "../words.ts";
import { asText, readSearch, takeSearch } from "./read.ts";
import { BriefFile } from "./parts.tsx";
import { booleanOf, readSearchForm, valuesSaid, yearsSaid, MORE } from "./search.ts";
import { S, set } from "./state.ts";

type Way = "jd" | "similar" | "boolean";
const WAYS = {
  jd: { label: "A prompt", icon: "sparkles", tip: "Your words, and a client brief: the filters are read from them" },
  similar: { label: "A similar profile or CV", icon: "users", tip: "The search grows round after round" },
  boolean: { label: "A Boolean", icon: "braces", tip: "Your expression, searched as written" }
};
const use = (label: string, ready: boolean, busy: boolean, onClick: () => void) => (
  <Button
    variant="primary"
    label={label}
    icon={<Icon name="check" />}
    isDisabled={!ready}
    isLoading={busy}
    data-s-puse=""
    onClick={onClick}
  />
);

const saidOf = (s: NewNeedSearch) => [
  ...valuesSaid(s),
  ...MORE.flatMap(f => s[f.id].map(x => x.value)),
  ...(s.years ? [`${yearsSaid(s.years)} years`] : [])
];
type Got = { for: string; search: NewNeedSearch | null; sample: boolean; failed?: boolean };
function Prompt({ close }: { close: () => void }) {
  const { pq: text, pbrief: file } = S,
    [got, setGot] = useState<Got | null>(null),
    all = asText(text, file);
  /* read 0.6 s after the last key; an answer for older words is dropped */
  useEffect(() => {
    if (!all) return;
    let on = true;
    const t = setTimeout(async () => {
      const r = await readSearch({ text: all }).catch(() => ({ search: null, sample: false, failed: true }));
      if (on) setGot({ for: all, ...r });
    }, 600);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [all]);
  const now = got?.for === all ? got : null,
    found = now?.search ? saidOf(now.search) : [];
  return (
    <Window
      title="A prompt"
      sub={`${APPBRAND.name} detects the filters. A client brief can be attached.`}
      width={620}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" label="Cancel" onClick={close} />
          {use("Use this search", !!now?.search, !!all && !now, () => {
            if (!now?.search) return;
            takeSearch(now.search, now.sample);
            Object.assign(S, { sv: "manual", pq: "", pbrief: null });
            close();
          })}
        </>
      }
    >
      <div className="nn-win" data-s-win="jd">
        <TextArea
          label="Who you are looking for"
          rows={3}
          hasAutoFocus
          placeholder="Describe who you are looking for: a place, languages, keywords…"
          value={text}
          onChange={pq => set({ pq })}
          data-s-npq=""
        />
        <BriefFile of={file} keep={pbrief => set({ pbrief })} hook="data-s-pbrief" />
        <div data-s-pdet="" role="status">
          <Title>The filters detected</Title>
          {!all ? (
            <p>Type a sentence or attach a brief: the filters show here.</p>
          ) : !now ? (
            <p>{APPBRAND.name} reads it…</p>
          ) : now.failed ? (
            <p className="w">{APPBRAND.name} is not reached. Try again, or start from a Boolean.</p>
          ) : found.length ? (
            <div className="nn-row">
              {found.map(v => (
                <Token key={v} size="sm" label={v} />
              ))}
            </div>
          ) : (
            <p>No filter detected in these words.</p>
          )}
          {now?.sample && found.length ? <Html html={AiSampleLine.html(true)} className="nn-sample" /> : null}
        </div>
      </div>
    </Window>
  );
}
function BooleanWindow({ close }: { close: () => void }) {
  const [text, setText] = useState(S.boolTxt ?? (S.srch ? booleanOf(S.srch) : ""));
  return (
    <Window
      title="A Boolean"
      sub="Your expression is searched as written, in place of the search that is there"
      width={620}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" label="Cancel" onClick={close} />
          {use("Use this search", !!text.trim(), false, () => {
            takeSearch(readSearchForm(), false, text.trim());
            S.sv = "bool";
            close();
          })}
        </>
      }
    >
      <div className="nn-win" data-s-win="boolean">
        <TextArea
          label="Your Boolean"
          rows={5}
          hasAutoFocus
          placeholder={'("store manager" OR "shop manager") AND retail'}
          value={text}
          onChange={setText}
          data-s-bool=""
        />
      </div>
    </Window>
  );
}
const Similar = ({ close }: { close: () => void }) => (
  <Window
    title="A similar profile or CV"
    width={480}
    onClose={close}
    footer={<Button variant="secondary" label="Close" onClick={close} />}
  >
    <p data-s-win="similar">
      Find similar starts from a person of the need. Create the need first, then open New search on it and pick “A
      similar profile or CV”.
    </p>
  </Window>
);

/** the ways as buttons on one line; each opens its window */
export function Ways({ said, list, children }: { said: string; list: Way[]; children?: ReactNode }) {
  const [open, setOpen] = useState<Way | null>(null),
    close = () => {
      setOpen(null);
      set({});
    };
  return (
    <div className="nn-row">
      <small>{said}</small>
      {list.map(id => (
        <Button
          key={id}
          size="sm"
          variant="secondary"
          label={WAYS[id].label}
          icon={<Icon name={WAYS[id].icon} />}
          data-s-pop={id}
          data-tip={WAYS[id].tip}
          onClick={() => setOpen(id)}
        />
      ))}
      {children}
      {open === "jd" ? <Prompt close={close} /> : null}
      {open === "boolean" ? <BooleanWindow close={close} /> : null}
      {open === "similar" ? <Similar close={close} /> : null}
    </div>
  );
}
export const AskAgain = ({ onKeep, onReplace }: { onKeep: () => void; onReplace: () => void }) => (
  <AlertDialog
    isOpen
    title="Read the text again?"
    description="This replaces your changes to the search."
    cancelLabel="Keep mine"
    actionLabel="Replace my changes"
    onOpenChange={onKeep}
    onAction={onReplace}
  />
);
