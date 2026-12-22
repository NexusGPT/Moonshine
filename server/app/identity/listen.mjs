/* Where a started server listens (server/server.mjs).
   Default: this machine only (127.0.0.1) and one port (PORT, else the settings' default of server/env.mjs).
   MOONSHINE_LISTEN=all: every interface and the three ports a host probes (PORT, 3000, 8080): the setting of a copy
   hosted on Nexus. The start then prints WIDE_LINE as its first line. */

export const LISTEN_VAR = "MOONSHINE_LISTEN";
export const LOOPBACK = "127.0.0.1";

/** @param {NodeJS.ProcessEnv} [env] @param {number} [port] */
export function listenPlan(env = process.env, port) {
  const wide =
    String(env[LISTEN_VAR] ?? "")
      .trim()
      .toLowerCase() === "all";
  if (wide) return { wide: true, host: undefined, ports: [...new Set([Number(port), 3000, 8080])] };
  return { wide: false, host: LOOPBACK, ports: [Number(port)] };
}

export const wideLine = (/** @type {{ ports: number[] }} */ plan) =>
  `[server] LISTENING ON EVERY INTERFACE (${LISTEN_VAR}=all), ports ${plan.ports.join(", ")}: anyone who reaches this machine reaches this app. Unset ${LISTEN_VAR} to listen on ${LOOPBACK} only.`;
export const narrowLine = (/** @type {{ ports: number[] }} */ plan) =>
  `[server] listening on ${LOOPBACK}:${plan.ports[0]} only (set ${LISTEN_VAR}=all for every interface)`;
