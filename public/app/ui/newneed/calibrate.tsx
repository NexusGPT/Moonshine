/* Step 4 of a new need: the weights, from the person's own reviews of real people (calibrate.ts). */
import { useEffect } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { Calibration } from "../calib/calibration.tsx";
import { calibration, later } from "./calibrate.ts";
import { M, finding, findPeople } from "./matches.ts";
import type { StepOf } from "./newneed.tsx";
import { Again, Loading } from "./parts.tsx";
import { S, go } from "./state.ts";
import { source, total } from "./weights.ts";

/** the weights as they are, for the times there is nobody to review */
function Weights() {
  const scored = S.ac.filter(c => !c.must);
  if (!scored.length) return null;
  return (
    <section data-cal-weights="">
      <Title said={<span data-cal-wsrc="">{source().title}</span>} end={<small>Total {total()}%</small>}>
        Weights
      </Title>
      <ul className="nn-weights">
        {scored.map(c => (
          <li key={c.id}>
            <span>{c.name}</span>
            <b className="num">{S.w[c.id] || 0}%</b>
            <i style={{ "--v": (S.w[c.id] || 0) / 100 }} />
          </li>
        ))}
      </ul>
    </section>
  );
}
const Later = () => <Button size="sm" variant="ghost" label="Calibrate later" data-cal-later="" onClick={later} />;
const ByHand = () => (
  <Button
    size="sm"
    variant="secondary"
    label="Set the weights by hand"
    icon={<Icon name="sliders-horizontal" />}
    data-cal-hand=""
    onClick={() => go("criteria")}
  />
);

export function Calibrate({ K }: StepOf) {
  useEffect(() => {
    if (!S.ac.length) return;
    const t = setTimeout(findPeople);
    return () => clearTimeout(t);
  });
  const skipped = S.pick?.skipped ? (
    <small data-cal-skipped="">Calibration skipped for now. The weights stay as set by hand.</small>
  ) : null;
  if (S.ac.length && finding())
    return (
      <div className="nn-two" data-cal-wait="">
        <div className="nn-col">
          <Title said="Finding people in your database" end={<Later />}>
            People to review
          </Title>
          <Loading label="Finding people in your database" />
        </div>
        <Weights />
      </div>
    );
  const of = calibration(K),
    none = !S.ac.length
      ? { title: "No criterion yet", said: "Add a criterion before reviewing people.", icon: "scale" }
      : M.err
        ? { title: "Your database did not answer", said: M.err, icon: "cloud-off" }
        : of.cfg.people.length
          ? null
          : {
              title: "Nobody to review yet",
              said: "No person in your database matches this need. Set the weights by hand, or calibrate after the first search.",
              icon: "users"
            };
  if (none)
    return (
      <div className="nn-two" data-cal-state="">
        <div className="nn-col">
          {skipped}
          <EmptyState
            headingLevel={2}
            icon={<Icon name={none.icon} size={22} />}
            title={none.title}
            description={none.said}
            actions={
              <>
                {M.err && S.ac.length ? <Again onClick={() => findPeople(true)} /> : null}
                <ByHand />
                <Later />
              </>
            }
          />
        </div>
        <Weights />
      </div>
    );
  return (
    <>
      {skipped}
      <small data-cal-intro="">
        {plus(of.cfg.people.length, "person", "people")} to choose from. Your weights stay the same until you approve a
        change.
        {M.noCv ? " No matching CVs found: these are profiles without a CV." : ""}
      </small>
      <Calibration K={K} of={of} />
    </>
  );
}
