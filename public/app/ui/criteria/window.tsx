/* The window of a criterion (window.ts holds what it does). */
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { List, ListItem } from "@astryxdesign/core/List";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { W, back, close, edit, find, pick, remove, save, saved, write, type Draft } from "./window.ts";
import "./window.css";

const Said = ({ line }: { line: string }) => (
  <p role="status" data-cr-wline="">
    {line}
  </p>
);

function Choose({ q, line }: { q: string; line: string }) {
  const list = saved(),
    words = q.trim();
  return (
    <Window
      title="Add criteria"
      sub="The AI reads each person on your words"
      width={620}
      onClose={close}
      footer={
        <>
          <Said line={line} />
          <span className="ms-end">
            <Button variant="secondary" label={line ? "Done" : "Cancel"} data-cr-close="" onClick={close} />
            <Button
              variant="primary"
              label="New criterion"
              icon={<Icon name="plus" />}
              data-owntop=""
              onClick={write}
            />
          </span>
        </>
      }
    >
      <div className="crw" data-cr-win="">
        <TextInput
          label="Find or name a criterion"
          isLabelHidden
          placeholder="Say what you look for, in your words"
          startIcon={<Icon name="search" />}
          hasAutoFocus
          hasClear
          value={q}
          onChange={find}
          onEnter={() => words && write()}
          data-fid="q"
        />
        <p className="crw-note" data-cr-plainkinds="">
          A must-have is a yes or a no. A scored criterion counts with its weight.
        </p>
        {list.length ? (
          <div>
            <Title>Saved criteria, ready to reuse</Title>
            <List>
              {list.map(c => (
                <ListItem
                  key={c.id}
                  startContent={<Icon name={c.must ? "shield-check" : "gauge"} size={16} />}
                  label={c.name}
                  description={c.def}
                  endContent={c.mine ? <Badge label="Yours" data-cr-yours="" /> : undefined}
                  onClick={() => pick(c)}
                  data-libadd={c.id}
                />
              ))}
            </List>
          </div>
        ) : null}
        {words ? (
          <List>
            <ListItem
              startContent={<Icon name="plus" size={16} />}
              label={`Write “${words}” as a new criterion`}
              description="You check its name, its words and its weight next"
              onClick={write}
              data-own=""
            />
          </List>
        ) : null}
      </div>
    </Window>
  );
}

function Write({ d, line, many, words }: { d: Draft; line: string; many?: boolean; words?: boolean }) {
  return (
    <Window
      title={d.id ? "Change the criterion" : "New criterion"}
      width={620}
      onClose={close}
      footer={
        <>
          {many ? <Button variant="ghost" label="Back" icon={<Icon name="arrow-left" />} onClick={back} /> : null}
          {d.id ? <Button variant="ghost" label="Remove from this need" data-cr-remove="" onClick={remove} /> : null}
          <Said line={line} />
          <span className="ms-end">
            <Button variant="secondary" label={d.id ? "Close" : "Cancel"} data-cr-close="" onClick={close} />
            {many ? (
              <Button
                variant="secondary"
                label="Add and choose another"
                data-cr-saveadd=""
                onClick={() => save(true)}
              />
            ) : null}
            <Button
              variant="primary"
              label={many ? "Add to the need" : d.id ? "Save" : "Add criterion"}
              data-cr-save=""
              onClick={() => save()}
            />
          </span>
        </>
      }
    >
      <div className="crw" data-cr-win="">
        <TextInput
          label="Name"
          placeholder="Name of the criterion"
          hasAutoFocus={!d.id && !words}
          value={d.name}
          onChange={name => edit({ name })}
          data-fid="name"
        />
        <TextArea
          label="What it means"
          description="The AI reads each person against these words, and quotes the line of the profile it relies on."
          placeholder="Example: has run a procurement team of three people or more. Internships do not count."
          rows={4}
          hasAutoFocus={words}
          value={d.desc}
          onChange={desc => edit({ desc })}
          data-fid="desc"
        />
        <div className="crw-kind">
          <SegmentedControl
            label="Kind"
            value={d.must ? "must" : "nice"}
            onChange={kind => edit({ must: kind === "must" })}
          >
            <SegmentedControlItem
              value="must"
              label="Must-have"
              icon={<Icon name="shield-check" />}
              data-cr-kind="must"
            />
            <SegmentedControlItem value="nice" label="Scored" icon={<Icon name="gauge" />} data-cr-kind="nice" />
          </SegmentedControl>
          {d.must ? null : (
            <NumberInput
              label="Weight, % of the match"
              min={5}
              max={80}
              step={5}
              width={150}
              value={d.w}
              onChange={w => edit({ w: w ?? 5 })}
              data-cr-w=""
            />
          )}
        </div>
        <p className="crw-note">
          {d.must
            ? "A yes or a no, no weight: it is a gate. A person who fails it is ranked below everyone who passes."
            : "The other weights share the rest."}
        </p>
        <CheckboxInput
          label="Save it for other needs"
          value={d.keep}
          onChange={keep => edit({ keep })}
          data-ch="keep"
        />
      </div>
    </Window>
  );
}

/** drawn by the screen that opened it */
export function CriterionWindow() {
  const on = W.on;
  if (!on) return null;
  return on.draft ? (
    <Write d={on.draft} line={on.line} many={on.host.many} words={on.words} />
  ) : (
    <Choose q={on.q} line={on.line} />
  );
}
