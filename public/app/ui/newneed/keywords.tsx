/* The keywords of a new need's search: one line for each group. A person needs one word of each required group; the optional ones wait
   under "Narrow with". */
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import type { NewNeedKeywordGroup, NewNeedSearch } from "../../../../src/screen-types-answers.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { notReady } from "../not-connected.ts";
import { Quotes } from "./parts.tsx";
import { edit } from "./read.ts";
import { MOST_GROUPS, addWords, changeWord, groupName, searchedIn, wordsOf } from "./search.ts";

/* a group keeps its line, and what is typed in it, when another one is removed */
const ids = new WeakMap<NewNeedKeywordGroup, number>();
let last = 0;
const idOf = (g: NewNeedKeywordGroup) => {
  if (!ids.has(g)) ids.set(g, ++last);
  return ids.get(g);
};
/** the words of one group before "more" */
const SHOWN = 8;

/** one word or name typed in place: Enter keeps it, Escape gives up, leaving it keeps it */
function Typed(props: { label: string; value?: string; keep: (v: string) => void; close: () => void; hook: string }) {
  const [v, setV] = useState(props.value ?? "");
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears the field inside it
    <span
      className="nn-typed"
      onKeyDown={e => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        props.close();
      }}
      onBlur={() => {
        if (v.trim()) props.keep(v);
        props.close();
      }}
    >
      <TextInput
        size="sm"
        label={props.label}
        isLabelHidden
        placeholder={props.label}
        hasAutoFocus
        value={v}
        onChange={setV}
        onEnter={() => {
          if (props.value == null && v.trim()) {
            /* several words, one after the other */
            props.keep(v);
            setV("");
          } else {
            props.keep(v);
            props.close();
          }
        }}
        {...{ [props.hook]: "" }}
      />
    </span>
  );
}

function Group({ g, first }: { g: NewNeedKeywordGroup; first: boolean }) {
  /* what is being typed: the name, a new word ("+"), or the word that is changed */
  const [typing, type] = useState<string | null>(wordsOf(g).length ? null : g.concept ? "+" : "name"),
    [whole, setWhole] = useState(false),
    words = wordsOf(g),
    name = groupName(g),
    close = () => type(null);
  return (
    <div className="nn-group" {...(g.offered ? { "data-kopen-row": "" } : { "data-s-kg": "" })}>
      {first ? null : <small>and</small>}
      {typing === "name" ? (
        <Typed
          label="Name of the group"
          value={g.concept}
          keep={v =>
            edit(() => {
              g.concept = v.trim();
            })
          }
          close={() => {
            type(words.length ? null : "+");
            /* neither a name nor a word was given */
            if (!g.concept && !words.length) edit(s => s.keywords.splice(s.keywords.indexOf(g), 1));
          }}
          hook="data-kname"
        />
      ) : (
        <Press
          label={`${name}: rename the group`}
          className="nn-gname"
          data-krn=""
          data-tip={g.from ? `From the job description: ${g.from}` : "Rename the group"}
          onClick={() => type("name")}
        >
          {name}
        </Press>
      )}
      {(whole ? words : words.slice(0, SHOWN)).map(({ word, langs }) =>
        typing === `=${word}` ? (
          <Typed
            key={word}
            label={`Change ${word}`}
            value={word}
            keep={v => edit(() => changeWord(g, word, v.trim()))}
            close={close}
            hook="data-kedit"
          />
        ) : (
          <Token
            key={word}
            size="sm"
            label={word}
            data-kw={word}
            data-tip={searchedIn(langs)}
            onClick={() => type(`=${word}`)}
            onRemove={() => edit(() => changeWord(g, word, ""))}
          />
        )
      )}
      {words.length > SHOWN ? (
        <Button
          size="sm"
          variant="ghost"
          label={whole ? "Show less" : `${words.length - SHOWN} more`}
          aria-expanded={whole}
          data-kmore=""
          onClick={() => setWhole(!whole)}
        />
      ) : null}
      {typing === "+" ? (
        <Typed
          label={`Add a word to ${name}`}
          keep={v =>
            edit(() => {
              addWords(g, v);
            })
          }
          close={close}
          hook="data-kin"
        />
      ) : (
        <Button
          size="sm"
          variant="ghost"
          label={`Add a word to ${name}`}
          icon={<Icon name="plus" />}
          isIconOnly
          data-kadd=""
          onClick={() => type("+")}
        />
      )}
    </div>
  );
}

export function Keywords({ s }: { s: NewNeedSearch }) {
  const [open, setOpen] = useState<NewNeedKeywordGroup | null>(null),
    [gone, setGone] = useState<{ g: NewNeedKeywordGroup; at: number } | null>(null),
    must = s.keywords.filter(g => !g.offered),
    more = s.keywords.filter(g => g.offered);
  const offer = (g: NewNeedKeywordGroup, offered: boolean) =>
    edit(() => {
      if (offered) g.offered = true;
      else delete g.offered;
      setOpen(null);
    });
  return (
    <div className="nn-groups">
      {must.length || notReady("ai-steps") ? null : <span className="z">Not in the job description</span>}
      {must.map((g, i) => (
        <div key={idOf(g)} className="nn-gline">
          <Group g={g} first={!i} />
          <span className="ms-end">
            <Button
              size="sm"
              variant="ghost"
              label="Make optional"
              data-kopt=""
              data-tip="Searched only when you pick it under Narrow with"
              onClick={() => offer(g, true)}
            />
            <Button
              size="sm"
              variant="ghost"
              label={`Remove ${groupName(g)}`}
              icon={<Icon name="x" />}
              isIconOnly
              data-kdel=""
              onClick={() => {
                const at = s.keywords.indexOf(g);
                setGone({ g, at });
                edit(() => s.keywords.splice(at, 1));
              }}
            />
          </span>
        </div>
      ))}
      {gone ? (
        <p className="nn-line" role="status">
          <span>“{groupName(gone.g)}” removed.</span>
          <Button
            size="sm"
            variant="ghost"
            label="Undo"
            data-kundo=""
            onClick={() => {
              edit(() => s.keywords.splice(gone.at, 0, gone.g));
              setGone(null);
            }}
          />
        </p>
      ) : null}
      <Quotes of={[...must, ...more].map(g => g.from)} />
      {s.keywords.length < MOST_GROUPS ? (
        <span>
          <Button
            size="sm"
            variant="ghost"
            label="New group"
            icon={<Icon name="plus" />}
            data-knew=""
            onClick={() =>
              edit(() => {
                s.keywords.push({ concept: "", fr: [], nl: [], en: [], from: "" });
              })
            }
          />
        </span>
      ) : null}
      {more.length ? (
        <div className="nn-row" data-knarrow="">
          <small>Narrow with</small>
          {more.map(g => (
            <Button
              key={idOf(g)}
              size="sm"
              variant="secondary"
              label={groupName(g)}
              aria-expanded={open === g}
              data-kopen=""
              data-tip={g.from ? `From the job description: ${g.from}` : "See its words"}
              onClick={() => setOpen(open === g ? null : g)}
            />
          ))}
        </div>
      ) : null}
      {open && more.includes(open) ? (
        <div className="nn-gline">
          <Group key={idOf(open)} g={open} first />
          <span className="ms-end">
            <Button size="sm" variant="secondary" label="Require it" data-kreq="" onClick={() => offer(open, false)} />
            <Button
              size="sm"
              variant="ghost"
              label="Close"
              icon={<Icon name="chevron-up" />}
              isIconOnly
              data-kclose=""
              onClick={() => setOpen(null)}
            />
          </span>
        </div>
      ) : null}
    </div>
  );
}
