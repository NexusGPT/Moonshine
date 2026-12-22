/** The port a listening server holds, 0 when it holds none. Tests and stand-ins start their servers on port 0 and ask here.
    @param {{ address(): import("node:net").AddressInfo | string | null }} server */
export function portOf(server) {
  const a = server.address();
  return typeof a === "object" && a ? a.port : 0;
}
