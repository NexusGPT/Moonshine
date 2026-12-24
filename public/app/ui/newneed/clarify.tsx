/* "What matters for this hire?": each line of the brief and how it is assessed (clarify.ts), with the questions for the hiring team. */
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { List, ListItem } from "@astryxdesign/core/List";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { APP } from "../../_kit/app.ts";
import { usePhone } from "../table/table.tsx";
import { CHOICES, chosen, decide, held, question, rows, type Line } from "./clarify.ts";
import { S, again, set } from "./state.ts";
import { even } from "./weights.ts";

const choose = (line: Line, how: string) => {
  decide(S, line, how, even);
  again();
};
function How({ line, at }: { line: Line; at: number }) {
  const now = chosen(S, line),
    calls = now === "call" || now === "callMust";
  return (
    <Selector
      size="sm"
      width={usePhone() ? 140 : 190}
      label={`How to assess ${line.name}`}
      isLabelHidden
      placeholder={now === "scored" ? "Scored" : "Choose…"}
      value={now === "scored" ? "" : now}
      options={[...CHOICES, ...(calls ? [{ value: "remove", label: "Remove" }] : [])]}
      onChange={how => choose(line, how)}
      data-clarify={at}
    />
  );
}
const field = () => document.querySelector<HTMLElement>("#view [data-clarify-name]");

export function Matters() {
  if (S.reading || (!S.jd.trim() && !S.ac.length && !S.calls.length)) return null;
  const list = rows(S);
  return (
    <section>
      <Title said="Important starts at twice the weight of nice-to-have. A question for the call stays in the brief, outside the score.">
        What matters for this hire?
      </Title>
      {S.followUps.length ? (
        <div className="nn-ask">
          <b>Confirm with the hiring team</b>
          {S.followUps.map((q, i) => (
            <TextInput
              key={q.text}
              size="sm"
              label={q.text}
              placeholder="Optional answer for the brief"
              value={q.answer}
              onChange={answer => {
                q.answer = answer.slice(0, 500);
                again();
              }}
              data-brief-answer={i}
            />
          ))}
        </div>
      ) : null}
      <List className="nn-matters">
        {list.map((line, i) => (
          <ListItem
            key={line.name}
            data-clarify-row=""
            startContent={
              <Icon
                name={
                  chosen(S, line).startsWith("call")
                    ? "phone"
                    : "suggestion" in line
                      ? "file-text"
                      : line.must
                        ? "shield-check"
                        : "gauge"
                }
              />
            }
            label={line.name}
            description={question(S, line)}
            endContent={<How line={line} at={i} />}
          />
        ))}
      </List>
      <div className="nn-add">
        <TextInput
          size="sm"
          label="Add a requirement or question"
          isLabelHidden
          placeholder="Add a requirement or question"
          startIcon={<Icon name="plus" />}
          value={S.extra}
          onChange={extra => set({ extra: extra.slice(0, 120) })}
          data-clarify-name=""
        />
        <Selector
          size="sm"
          width={190}
          label="How to assess the new line"
          isLabelHidden
          placeholder="Choose…"
          value=""
          options={CHOICES}
          onChange={how => {
            const name = S.extra.trim();
            if (!name || held(S, name)) {
              APP.toast(name ? "Choose a priority on the existing line" : "Enter a requirement or question first");
              return field()?.focus();
            }
            S.extra = "";
            choose({ name, suggestion: true }, how);
            field()?.focus();
          }}
          data-clarify="new"
        />
      </div>
    </section>
  );
}
