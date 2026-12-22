/** The port a listening server holds, 0 when it holds none. Tests and stand-ins start their servers on port 0 and ask here. */
export function portOf(server: { address(): import("node:net").AddressInfo | string | null }) {
  const a = server.address();
  return typeof a === "object" && a ? a.port : 0;
}
