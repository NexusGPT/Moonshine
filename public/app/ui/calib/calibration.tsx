/* The calibration on a screen: one person at a time or two. calib.ts holds its state. */
import { EmptyState } from "@astryxdesign/core/EmptyState";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import type { Calibration as Held } from "./calib.ts";
import { Pairs } from "./pair.tsx";
import { One } from "./review.tsx";
import "./calib.css";

export function Calibration({ K, of }: { K: App; of: Held }) {
  const two = of.two();
  if (!of.cfg.people.length)
    return (
      <EmptyState
        data-cd-empty=""
        icon={<Icon name="users" size={22} />}
        title="No profiles to review"
        description="Run a search for this need or set the weights by hand."
      />
    );
  return two ? <Pairs K={K} of={of} two={two} /> : <One K={K} of={of} />;
}
