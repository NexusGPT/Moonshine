/* The tasks of the person: a box to tick each off, and where to do it. */
import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { List, ListItem } from "@astryxdesign/core/List";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { dueOf } from "../need-dates.ts";
import * as home from "../screen-home.ts";

const SHOWN = 6;
const TONE = new Map<string, "warning" | "error" | "info">([
  ["warn", "warning"],
  ["bad", "error"],
  ["info", "info"]
]);

function Due({ of }: { of: Needs["tasks"][number] }) {
  const { said, tone } = dueOf(of);
  return <Badge variant={TONE.get(tone) ?? "neutral"} label={said} />;
}

export function Tasks({ K, X }: { K: App; X: Needs }) {
  const [all, setAll] = useState(false),
    /* a hidden sample task leaves a hole in the list: flatMap skips it, and each task keeps its place */
    about = X.open || X.needs.find(Boolean),
    tasks = X.tasks.flatMap((t, i) => ({ t, i }));
  return (
    <section className="o01hm-tasks">
      <Title
        said={tasks.length || null}
        end={
          about ? (
            <Button
              size="sm"
              variant="ghost"
              label="Remind me tomorrow"
              tooltip={`Follow up on ${about.need}`}
              icon={<Icon name="plus" />}
              data-s-rem=""
              onClick={() => home.addReminder(K, about)}
            />
          ) : null
        }
      >
        Tasks
      </Title>
      {tasks.length ? (
        <List hasDividers>
          {(all ? tasks : tasks.slice(0, SHOWN)).map(({ t, i }) => (
            <ListItem
              key={i}
              className={t.done ? "done" : ""}
              label={t.t}
              description={t.s}
              onClick={() => K.go(t.go)}
              startContent={
                <CheckboxInput
                  label={`Mark “${t.t}” as done`}
                  isLabelHidden
                  value={!!t.done}
                  onChange={() => home.tick(K, i)}
                  data-s-done=""
                />
              }
              endContent={<Due of={t} />}
            />
          ))}
        </List>
      ) : (
        <p className="o01hm-none">No task yet. A reminder you add shows here.</p>
      )}
      {tasks.length > SHOWN && !all ? (
        <Button size="sm" variant="ghost" label={`Show all ${tasks.length}`} onClick={() => setAll(true)} />
      ) : null}
    </section>
  );
}
