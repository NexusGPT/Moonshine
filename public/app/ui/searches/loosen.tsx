/* A search that found nobody: what to loosen, how many people each change brings back, and one button that runs it with them. */
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { timeWords } from "../need-dates.ts";
import { APPSERVICE } from "../words.ts";
import { R, again } from "./base.ts";
import { lzTotal } from "./loosen.ts";
import { loosenRun } from "./moves.ts";

export function Loosen({ K, S }: { K: App; S: SearchRec }) {
  const z = S.lz,
    sample = S.k === "e",
    list = sample
      ? (S.loosen || []).map(([, icon, name, from, to, n]) => ({ icon, name, from, to, n }))
      : (z?.list ?? []).map(l => ({ icon: l.ic, name: l.l, from: l.from, to: l.to, n: l.n ?? null })),
    tick = sample ? R.loosen : (z?.tick ?? new Set<number>()),
    total = sample ? list.reduce((a, l, i) => a + (tick.has(i) ? (l.n ?? 0) : 0), 0) : z?.tot,
    most = Math.max(1, ...list.map(l => l.n ?? 0)),
    counted = list.some(l => l.n != null),
    busy = !sample && (z?.busy ?? true),
    turn = (i: number) => {
      if (!tick.delete(i)) tick.add(i);
      if (sample) again(K);
      else lzTotal(K, S);
    };
  return (
    <section className="srs-empty">
      <h2>No one matches these {S.crit.length} search criteria</h2>
      <p>
        Last run {timeWords(S.last || "").toLowerCase()} in {APPSERVICE.search}
        {sample ? ` · ${S.near} people pass 5 of the 6` : ""}
      </p>
      <Title
        said={
          counted || !list.length
            ? `People each change brings back, counted in ${APPSERVICE.search} without running the search`
            : "How many people a change brings back shows when the search runs"
        }
      >
        What to loosen
      </Title>
      {list.length ? (
        <>
          <ul className="srs-loose">
            {list.map((l, i) => (
              <li key={l.name + l.to}>
                <CheckboxInput
                  size="sm"
                  label={l.name}
                  value={tick.has(i)}
                  onChange={() => turn(i)}
                  {...{ [sample ? "data-sr-lo" : "data-sr-lz"]: i }}
                />
                <span>
                  <s>{l.from}</s> <Icon name="arrow-right" size={12} /> <b>{l.to}</b>
                </span>
                {counted ? (
                  <>
                    <ProgressBar
                      label={`People from ${l.name}`}
                      isLabelHidden
                      value={Math.round(((l.n ?? 0) / most) * 100)}
                    />
                    <b className="num">{l.n == null ? "?" : `+${l.n}`}</b>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="srs-acts">
            <small>Too few people: turn a narrow search criterion into an assessment criterion</small>
            {counted ? (
              <span className="ms-end">
                About{" "}
                <b className="num" data-sr-tot="">
                  {total ?? "?"}
                </b>{" "}
                people
              </span>
            ) : null}
            <Button
              variant="primary"
              label={`Loosen ${tick.size} and run`}
              icon={<Icon name="play" />}
              isDisabled={!tick.size || busy}
              data-sr-loosego=""
              onClick={() => loosenRun(K, S)}
            />
          </div>
        </>
      ) : (
        <p className="z" role="status">
          {busy
            ? "Counting the people each change brings back"
            : "No search criterion to loosen: change the criteria of the search"}
        </p>
      )}
    </section>
  );
}
