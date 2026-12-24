/* The four windows that start a search from something else than a sentence. The New search page opens them over itself, the page of a need over
   the need. */
import { Button } from "@astryxdesign/core/Button";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { Manual } from "./manual.tsx";
import { keepPreset, manualCount } from "./manual.ts";
import { canRun, run } from "./run.ts";
import { Similar, SimilarFoot } from "./similar.tsx";
import { SaidLine } from "../missing.tsx";
import { missing } from "../search-asked.ts";
import { COUNT, WAYS, asked, data, fmt, sources, srcLabel, srcShare, way } from "./state.ts";
import { BooleanText, JobDescription } from "./texts.tsx";
import { closeWay } from "./visit.ts";
import "./search.css";

const BODY = { similar: Similar, jd: JobDescription, boolean: BooleanText, manual: Manual };
const isBody = (id: string): id is keyof typeof BODY => id in BODY;

export function WayWindow({ K, state }: { K: App; state: string }) {
  const X = data(K),
    id = way(state),
    named = WAYS.find(w => w[0] === id);
  if (!named || !isBody(id)) return null;
  const Body = BODY[id],
    close = () => closeWay(K),
    count = id === "manual" ? manualCount(X) : COUNT[id];
  return (
    <Window
      title={named[1]}
      sub={named[3]}
      width={id === "manual" ? 1060 : 680}
      className={`sch-win ${id === "manual" ? "sch-wide" : ""}`}
      onClose={close}
      footer={
        <>
          {id === "similar" ? (
            <SimilarFoot K={K} />
          ) : !asked() ? (
            <SaidLine said={missing(sources())} />
          ) : (
            <small>
              {X.real ? (
                `People are counted when the search runs in ${srcLabel()}`
              ) : (
                <>
                  <b className="num" data-s-count="">
                    {fmt(Math.round(count * srcShare()))}
                  </b>{" "}
                  people match in {srcLabel()}
                </>
              )}
            </small>
          )}
          <span className="ms-end">
            {id === "manual" ? (
              <Button
                variant="ghost"
                label="Keep as preset"
                icon={<Icon name="bookmark" />}
                data-s-preset=""
                onClick={() => keepPreset(K)}
              />
            ) : null}
            <Button variant="secondary" label="Cancel" data-s-close="" onClick={close} />
            <Button
              variant="primary"
              label={id === "similar" ? "Use this search" : "Run search"}
              icon={<Icon name="play" />}
              isDisabled={!canRun(K, state) || (id !== "similar" && !asked())}
              data-tip="⌘↵"
              data-s-run=""
              onClick={() => run(K)}
            />
          </span>
        </>
      }
    >
      <div data-s-sheet={id}>
        <Body K={K} />
      </div>
    </Window>
  );
}
