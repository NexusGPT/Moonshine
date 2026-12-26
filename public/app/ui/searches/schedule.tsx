/* The window of a schedule: how often the search runs, on which days and at what time, and when that is next. */
import { Button } from "@astryxdesign/core/Button";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import type { ReactNode } from "react";
import type { App, Sched, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { dayNth, nextDay, timeWords } from "../need-dates.ts";
import { APPSENDING } from "../words.ts";
import { R, again, nameOf } from "./base.ts";
import { saveSchedule } from "./moves.ts";
import { DAY, DAYL, PRESETS, UNIT, isPreset, nextRuns, onClock, schedText, wd, withRep } from "./schedule.ts";

const REPEATS = [
  ["once", "Once"],
  ["hour", "Hourly"],
  ["day", "Daily"],
  ["week", "Weekly"],
  ["month", "Monthly"]
];
const TIMES = ["06:00", "07:00", "08:00", "12:00", "18:00"];

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="srs-row">
    <span>{label}</span>
    <div>{children}</div>
  </div>
);
const Pick = (p: { label: string; on: boolean; hook: object; run: () => void }) => (
  <ToggleButton size="sm" label={p.label} isPressed={p.on} onPressedChange={p.run} {...p.hook} />
);

export function ScheduleWindow({ K, S }: { K: App; S: SearchRec }) {
  const f = R.draft;
  if (!f) return null;
  const set = (g: Sched) => {
      R.draft = g;
      again(K);
    },
    close = () => {
      R.sched = null;
      again(K);
    },
    next = f.rep === "week" && !f.days?.length ? [] : nextRuns(f, S.created || 0),
    days = f.days || [];
  return (
    <Window
      className="srs-win srs-sched"
      title="Schedule"
      sub={nameOf(S)}
      width={620}
      onClose={close}
      footer={
        <>
          <small>Now: {S.sched}</small>
          <span className="ms-end">
            <Button label="Cancel" variant="ghost" onClick={close} />
            <Button
              label="Save the schedule"
              variant="primary"
              isDisabled={!next.length}
              data-sr-save=""
              onClick={() => saveSchedule(K)}
            />
          </span>
        </>
      }
    >
      <div className="srs-form">
        <SegmentedControl size="sm" label="Repeats" value={f.rep} onChange={rep => set(withRep(f, { rep }))}>
          {REPEATS.map(([id, l]) => (
            <SegmentedControlItem key={id} value={id} label={l} data-sr-rep={id} />
          ))}
        </SegmentedControl>
        {f.rep === "once" ? (
          <Row label="On">
            {[0, 1, 5].map(k => {
              const d = k ? nextDay(k, onClock()) : onClock(),
                date = d.toLocaleDateString("en-CA");
              return (
                <Pick
                  key={k}
                  label={k ? `${DAYL[wd(d)]} ${timeWords(date)}` : "Today"}
                  on={f.date === date}
                  hook={{ "data-sr-date": date }}
                  run={() => set({ ...f, date })}
                />
              );
            })}
          </Row>
        ) : (
          <>
            <Row label="Every">
              {[-1, 1].map(d => (
                <Button
                  key={d}
                  className={d < 0 ? "" : "srs-more"}
                  size="sm"
                  variant="secondary"
                  isIconOnly
                  label={d < 0 ? "Fewer" : "More"}
                  icon={<Icon name={d < 0 ? "minus" : "plus"} />}
                  isDisabled={d < 0 ? f.n <= 1 : f.n >= 12}
                  data-sr-n={d}
                  onClick={() => set({ ...f, n: f.n + d })}
                />
              ))}
              <b className="num srs-n1">{f.n}</b>
              <span>{UNIT[f.rep][f.n > 1 ? 1 : 0]}</span>
            </Row>
            <Row label="Or">
              {PRESETS.map(p => (
                <Pick
                  key={p.id}
                  label={p.l}
                  on={isPreset(f, p)}
                  hook={{ "data-sr-pre": p.id }}
                  run={() => set(withRep(f, { ...p.set, ...(p.set.days ? { days: [...p.set.days] } : {}) }))}
                />
              ))}
            </Row>
          </>
        )}
        {f.rep === "week" ? (
          <Row label="On">
            {DAY.map((d, i) => (
              <Pick
                key={d}
                label={d}
                on={days.includes(i)}
                hook={{ "data-sr-day": i }}
                run={() => set({ ...f, days: days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort() })}
              />
            ))}
          </Row>
        ) : null}
        {f.rep === "month" ? (
          <Row label="On the">
            {[1, 5, 15, 28].map(d => (
              <Pick
                key={d}
                label={dayNth(d)}
                on={f.dom === d}
                hook={{ "data-sr-dom": d }}
                run={() => set({ ...f, dom: d })}
              />
            ))}
          </Row>
        ) : null}
        <Row label={f.rep === "hour" ? "From" : "At"}>
          {TIMES.map(t => (
            <Pick key={t} label={t} on={f.at === t} hook={{ "data-sr-at": t }} run={() => set({ ...f, at: t })} />
          ))}
        </Row>
        <div className="srs-next">
          <b>{schedText(f)}</b>
          {next.length ? (
            <ul data-sr-next="">
              {next.map(t => (
                <li key={t}>
                  <Icon name="calendar" size={12} />
                  {t}
                </li>
              ))}
            </ul>
          ) : (
            <span className="w">Pick at least one day</span>
          )}
          <small>
            Times are {APPSENDING.place} time. Each run reads the new profiles only. The new people get a blue dot here
            and on the need, and a line in your Inbox.
          </small>
        </div>
      </div>
    </Window>
  );
}
