/* The window that asks why people are selected or skipped: a line for each, and one that answers for all who have none of their own. */
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import type { App, Need, Person } from "../../../../src/screen-types.ts";
import { Html } from "../../_kit/react/kit.tsx";
import { openView } from "../../_kit/react/view.ts";
import { Window } from "../../_kit/react/window.tsx";
import { blank, O01REASON, type Pick, type Reason, type Said } from "../reason.ts";
import { APPBRAND, APPWORDS, plural } from "../words.ts";
import { Line } from "./line.tsx";
import "./ask.css";

export type Question = {
  kind: "yes" | "no";
  /** one reason for all, as past 50 people */
  one?: boolean;
  /** asks for which of these needs, by its place here */
  needs?: Pick[];
  round: (at: number) => { need: Need; people: Person[]; sub?: string };
};
type Answer = { at: number; said: Said[] } | null;

function Ask({ K, q, onDone }: { K: App; q: Question; onDone: (a: Answer) => void }) {
  const body = useRef<HTMLDivElement>(null),
    [at, setAt] = useState(0),
    [all, setAll] = useState(blank),
    [own, setOwn] = useState(new Map<Person, Reason>()),
    { need, people, sub } = q.round(at),
    n = people.length,
    one = n > 1 && (n > 50 || !!q.one),
    to = q.kind === "yes" ? APPWORDS.stage(1) : "Skipped",
    reasonOf = (p: Person) => own.get(p) ?? all,
    without = people.findIndex(p => !O01REASON.valid(reasonOf(p))),
    done = people.filter(p => O01REASON.valid(reasonOf(p))).length,
    save = () => onDone({ at, said: people.map(person => ({ person, reason: reasonOf(person) })) }),
    focus = (hook: string) => body.current?.querySelector<HTMLInputElement>(`${hook} input`)?.focus(),
    /* on to the next person without a reason, from the top again after the last */
    next = (i: number) => {
      const j = people.findIndex((p, k) => k > i && !O01REASON.valid(reasonOf(p)));
      if (without < 0) save();
      else focus(`[data-rs-ln="${j < 0 ? without : j}"]`);
    },
    /* another need has other criteria: only the words stay */
    words = (r: Reason): Reason => ({ ...blank(), new: r.new, text: r.text });
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the window opens
  useEffect(() => focus(n > 1 ? "[data-rs-all]" : "[data-rs-ln]"), []);
  return (
    <Window
      title={`Why ${to}?`}
      sub={sub ?? `${plural(n, "person", "people")}, for the need ${need.need}`}
      width={680}
      purpose="form"
      data-rs-pop=""
      onClose={() => onDone(null)}
      footer={
        <>
          <small className="rs-note">
            {APPBRAND.name} may then propose changes to the criteria. Nothing changes before you accept.
          </small>
          <span className="ms-end">
            <Button variant="secondary" label="Cancel" data-rs-x="" onClick={() => onDone(null)} />
            <Button
              variant="primary"
              label={done < n && !one ? `${done} of ${n} reasons` : "Save"}
              isDisabled={done < n}
              data-rs-ok=""
              onClick={save}
            />
          </span>
        </>
      }
    >
      <div className="rs-rows" ref={body}>
        {q.needs ? (
          <div className="rs-row">
            <b>For the need</b>
            <Selector
              label="For the need"
              isLabelHidden
              hasSearch={q.needs.length > 10}
              options={q.needs.map((x, i) => ({
                value: String(i),
                label: `${x.n.need}, ${x.n.client}${x.in ? " (already in it)" : ""}`
              }))}
              value={String(at)}
              onChange={v => {
                setAt(Number(v));
                setAll(words);
                setOwn(new Map([...own].map(([p, r]) => [p, words(r)])));
              }}
              data-rs-need=""
            />
          </div>
        ) : null}
        {n > 1 ? (
          <div className="rs-row all" data-rs-all="">
            <b>Same reason for all</b>
            <Line
              need={need}
              person={null}
              kind={q.kind}
              label="Why, the same reason for all?"
              value={all}
              onChange={setAll}
              onSave={() => next(-1)}
            />
          </div>
        ) : null}
        {one
          ? null
          : people.map((p, i) => (
              <div className="rs-row" key={K.idx(p)} data-rs-ln={i}>
                <span className="rs-who">
                  <Html html={K.av(p, 28)} />
                  <span>
                    <b>{p.short}</b>
                    <small>
                      {[K.city(p), p.years_total != null && plural(p.years_total, "year")].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                </span>
                <Line
                  need={need}
                  person={p}
                  kind={q.kind}
                  label={`Why ${p.short}?`}
                  value={reasonOf(p)}
                  onChange={r => setOwn(new Map(own).set(p, r))}
                  onSave={() => next(i)}
                />
              </div>
            ))}
      </div>
    </Window>
  );
}

/** Opens the window over whatever is on screen. It stands on the body: a redraw of the page does not touch it. */
export function openAsk(K: App, q: Question) {
  return new Promise<Answer>(resolve => {
    const from = document.activeElement,
      box = document.body.appendChild(document.createElement("div")),
      finish = (a: Answer) => {
        view.close();
        box.remove();
        if (from instanceof HTMLElement) from.focus();
        resolve(a);
      },
      view = openView(box, () => <Ask K={K} q={q} onDone={finish} />);
    /* its link to the connections leaves the page, and the question with it */
    box.addEventListener("click", e => {
      if (e.target instanceof Element && e.target.closest("[data-go]")) finish(null);
    });
    view.draw(K, "");
  });
}
