/* The logo a service brings with its connector, drawn where the service is named. */
import type { Logo } from "./connector-row.ts";

export const ServiceMark = ({ box, paths = [] }: Logo) => (
  <svg className="o01cx-logo" height={16} viewBox={box} aria-hidden="true">
    {paths.map(([fill, d]) => (
      <path key={d} fill={fill} d={d} />
    ))}
  </svg>
);
