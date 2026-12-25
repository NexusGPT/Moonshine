/* What the React screens draw of a need: its logo, its state and the ribbon of its steps. */
import { memo } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import type { App, Need } from "../../../src/screen-types.ts";
import { Html, Icon } from "../_kit/react/kit.tsx";
import { O01LOGO } from "./data.ts";
import { O01FLOW, type FlowLayer, type FlowOptions } from "./flow.ts";
import { O01NEED, O01NEEDCLOSE } from "./screen-need.ts";

export const Logo = ({
  K,
  n,
  size
}: {
  K: App;
  n: Pick<Need, "client" | "domain" | "tone" | "clientId">;
  size: string;
}) => <Html html={O01LOGO(K, n, size)} />;

/** @param quiet in a list of open needs "Open" goes without saying */
export function NeedState({ n, quiet }: { n: Need; quiet?: boolean }) {
  const closed = O01NEEDCLOSE.said(n);
  if (n.state === "filled")
    return <Badge className="ms-ink" label="Filled" icon={<Icon name="party-popper" size={12} />} />;
  if (closed) return <Badge className={closed.ours ? "ms-ink" : ""} label={closed.label} />;
  if (n.state === "paused") return <Badge label="Paused" icon={<Icon name="pause" size={12} />} />;
  if (O01NEED.running(n)) return <Badge variant="success" label="Searching" icon={<i className="live" />} />;
  if (quiet) return null;
  return <Badge variant="success" label="Open" icon={<Icon name="briefcase" size={12} />} />;
}

/* flow.ts gives its drawing a new id each time: it is drawn again only when a figure of it changes */
export const Ribbon = memo(
  ({ layers, look }: { layers: FlowLayer[]; look: FlowOptions }) => (
    <Html html={O01FLOW.svg(layers, { align: "left", ...look })} />
  ),
  (a, b) => JSON.stringify(a) === JSON.stringify(b)
);
