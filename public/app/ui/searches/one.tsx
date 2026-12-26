/* One search: its head, its criteria on a line, the ways to widen it, and its people in the table with a panel beside them. */
import { Button } from "@astryxdesign/core/Button";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { blocked } from "../search-asked.ts";
import { R } from "./base.ts";
import { Criteria } from "./criteria.tsx";
import { FieldsWindow } from "./fields.tsx";
import { State } from "./list.tsx";
import { Loosen } from "./loosen.tsx";
import { lzEmpty } from "./loosen.ts";
import { archive, duplicate, openSchedule, pause, runNow, stop } from "./moves.ts";
import { isRunning } from "./people-table.ts";
import { Results } from "./results.tsx";
import { Strip } from "./strip.tsx";
import { Top, startRename } from "./top.tsx";
import { Widen } from "./widen.tsx";
import { isWd } from "./widen.ts";

function Moves({ K, S, i }: { K: App; S: SearchRec; i: number }) {
  const running = isRunning(),
    icon = (hook: string, label: string, name: string, run: () => void) => (
      <Button
        size="sm"
        variant="secondary"
        isIconOnly
        label={label}
        data-tip={label}
        icon={<Icon name={name} />}
        onClick={run}
        {...{ [hook]: i }}
      />
    );
  return (
    <>
      <State S={S} i={i} />
      <span className="ms-end srs-moves">
        {S.at == null ? null : (
          <>
            {icon("data-sr-ren", "Rename", "pencil", () => startRename(K))}
            {icon("data-sr-dup", "Duplicate", "copy", () => duplicate(K, S))}
            {icon("data-sr-arch", "Archive", "archive", () => archive(K, S))}
          </>
        )}
        {S.draft ? (
          <span data-tip="Possible once it finds people">
            <Button size="sm" variant="secondary" label="Save to the need" icon={<Icon name="bookmark" />} isDisabled />
          </span>
        ) : (
          <>
            <Button
              size="sm"
              variant="secondary"
              label="Schedule"
              icon={<Icon name="calendar-clock" />}
              data-sr-sched={i}
              onClick={() => openSchedule(K, i)}
            />
            {S.f.rep === "once"
              ? null
              : icon("data-sr-pause", S.paused ? "Resume" : "Pause", S.paused ? "rotate-cw" : "pause", () =>
                  pause(K, S)
                )}
          </>
        )}
        {running || S.o01skGo ? (
          <Button
            size="sm"
            variant="secondary"
            label="Stop"
            icon={<Icon name="square" />}
            {...{ [running ? "data-sr-stop" : "data-run-stop"]: "" }}
            onClick={e => stop(K, e.detail)}
          />
        ) : (
          <Button
            size="sm"
            variant="primary"
            label="Run now"
            icon={<Icon name="play" />}
            data-sr-runnow={i}
            {...blocked(S)}
            onClick={() => runNow(K, i)}
          />
        )}
      </span>
    </>
  );
}

export function One({ K, S, i, hosted }: { K: App; S: SearchRec; i: number; hosted: boolean }) {
  const running = isRunning(),
    nobody = (S.k === "e" && !S.people.length) || lzEmpty(S, running);
  return (
    <>
      <Top K={K} S={S} hosted={hosted} planned>
        <Moves K={K} S={S} i={i} />
      </Top>
      <div className="ms-page">
        <Criteria K={K} S={S} />
        {nobody ? (
          <>
            {S.k === "e" ? null : <Strip K={K} S={S} />}
            <Loosen K={K} S={S} />
          </>
        ) : (
          <>
            {!running && isWd(S) && S.at != null ? <Widen K={K} S={S} /> : null}
            <Strip K={K} S={S} />
            <Results K={K} S={S} />
          </>
        )}
      </div>
      {R.fd ? <FieldsWindow K={K} S={S} /> : null}
    </>
  );
}
