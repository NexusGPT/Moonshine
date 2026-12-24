/* Paid services once called nothing until a setting of the server was 1. A key is enough now, and the old setting keeps its
   meaning where a server still has it: any value but 1 lets nothing be spent. */
import { ConnectorError } from "../../server/connectors/errors.ts";

/** The old setting of each people search that costs money. */
export const PAID_SWITCH: { [name: string]: string } = {
  prism: "APP_PRISM_LIVE",
  renidly: "APP_RENIDLY_LIVE",
  pdl: "APP_PDL_LIVE"
};
const settingOf = (env: NodeJS.Dict<string>, name: string) => (env[name] ?? "").trim();

/** True when the server was told to let this service spend, before a key was enough. */
export const switchedOn = (env: NodeJS.Dict<string>, name: string) => settingOf(env, name) === "1";

/** Throws when the server still says that nothing may be spent. */
export function refuseWhenOff(env: NodeJS.Dict<string>, name: string) {
  if (settingOf(env, name) && !switchedOn(env, name))
    throw new ConnectorError(
      "refused",
      `paid calls are switched off on this server: set ${name} to 1, or remove it, to let this service spend`
    );
}
