/* The searches of a need, and one of them open (view o01-searches; a need draws an open one in its own page with `hosted`). The state and
   the rules are in the .ts files beside this one. */
import { useEffect, useLayoutEffect, useState } from "react";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { Beside } from "../../_kit/react/side.tsx";
import { HERE, R, data, personOf } from "./base.ts";
import { Confirm } from "./confirm.tsx";
import { RN } from "./contact.ts";
import { decideAll, savePdl } from "./keep.ts";
import { SearchList } from "./list.tsx";
import { lzEmpty, lzStart } from "./loosen.ts";
import { model } from "./model.ts";
import { One } from "./one.tsx";
import { isRunning } from "./people-table.ts";
import { PersonPanel } from "./person.tsx";
import { FullProfile } from "./profile.tsx";
import { fillRn } from "./reads.ts";
import { ScheduleWindow } from "./schedule.tsx";
import { ScorePanel } from "./score.tsx";
import { enter, isConfirm, openOne, settle } from "./visit.ts";
import "../need/need.css";
import "../search/search.css";
import "./searches.css";

/** what arrives while the page is open: contact details, and a reading of the AI on a person of the open search */
function useAnswers(K: App) {
  useEffect(() => {
    let wait: ReturnType<typeof setTimeout> | undefined;
    const draw = () => K.redraw(),
      read = (e: Event) => {
        const S = openOne(K),
          id: unknown = e instanceof CustomEvent ? e.detail?.id : null,
          p = S?.people.find(x => x.id === id);
        if (!S || !p) return;
        if (p.pdl) {
          decideAll(K, [p]);
          if (S.at != null) savePdl(K, S);
        }
        /* several readings in a row give one drawing */
        clearTimeout(wait);
        wait = setTimeout(draw, 60);
      };
    RN.fill = (p, x) => fillRn(K, p, x);
    RN.hooks.push(draw);
    window.addEventListener("app:readings", read);
    return () => {
      RN.fill = undefined;
      RN.hooks.splice(RN.hooks.indexOf(draw), 1);
      window.removeEventListener("app:readings", read);
      clearTimeout(wait);
    };
  }, [K]);
}

export function SearchPage({ K, state, hosted = false }: { K: App; state: string; hosted?: boolean }) {
  useState(() => {
    /* a search opened in its need starts from the address, whatever the page of the searches held */
    if (hosted) R.last = "";
  });
  enter(K, state);
  useAnswers(K);
  useLayoutEffect(() => {
    HERE.on = true;
    return () => {
      HERE.on = false;
    };
  }, []);
  useLayoutEffect(() => settle(K, hosted));
  const S = openOne(K),
    i = R.sel,
    plan = R.sched == null ? null : <ScheduleWindow K={K} S={model(K).L[R.sched]} />;
  if (!S || i == null)
    return (
      <Beside className="srs" side={null}>
        <SearchList K={K} />
        {plan}
      </Beside>
    );
  const confirm = isConfirm(K, S),
    p = confirm ? null : personOf(K);
  if (!confirm && !S.lz && lzEmpty(S, isRunning())) lzStart(K, data(K), S);
  return (
    <Beside
      className="srs"
      side={p ? <PersonPanel K={K} S={S} p={p} /> : R.critPan && !confirm ? <ScorePanel K={K} S={S} /> : null}
    >
      {confirm ? <Confirm K={K} S={S} i={i} hosted={hosted} /> : <One K={K} S={S} i={i} hosted={hosted} />}
      {p && R.full ? <FullProfile K={K} S={S} p={p} /> : null}
      {plan}
    </Beside>
  );
}

const Page: ScreenView = ({ K, state }) => <SearchPage K={K} state={state} />;
export default Page;
