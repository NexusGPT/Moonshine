/* The logo a service brings with its connector, drawn where the service is named. */
import type { Logo } from "./connector-row.ts";

export const ServiceMark = ({ box, paths = [], size = 16 }: Logo & { size?: number }) => (
  <svg className="o01cx-logo" width={size} height={size} viewBox={box} aria-hidden="true">
    {paths.map(([fill, d]) => (
      <path key={d} fill={fill} d={d} />
    ))}
  </svg>
);
