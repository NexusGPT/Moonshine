/* Where Prism is and the server's setting of its key, shared by the people search and the messaging connectors "prism":
   one key serves both. The key: the file named by APP_PRISM_KEY_FILE (default ~/.app-secrets/prism.key, the key alone),
   else APP_PRISM_API_KEY, else MOONSHINE_KEY_PEOPLE_SEARCH_PRISM. Never logged. APP_PRISM_BASE: the service's address
   (default BASE); the tests point it at a stand-in on 127.0.0.1. */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export const KEY_VAR = "APP_PRISM_API_KEY";
export const KEY_FILE_VAR = "APP_PRISM_KEY_FILE";
export const BASE_VAR = "APP_PRISM_BASE";
export const BASE = "https://tryprism.com/api/v1";
/** The service's mark, in the colour of the text. */
export const LOGO = {
  box: "0 0 2207 2075",
  paths: [
    [
      "currentColor",
      "M499.5 1139L0 2074.5L2206.5 2073.5C2142.5 1899.5 1979.5 1768 1906 1724C1599.67 1563.33 945.1 1219.9 777.5 1131.5C609.9 1043.1 522.333 1099.67 499.5 1139Z"
    ],
    [
      "currentColor",
      "M667.5 815L1102 0C1261.83 299.167 1593.8 921.8 1643 1019C1692.2 1116.2 1611.83 1116.17 1565.5 1104C1309.5 1042.67 776.34 932.243 717.5 904C667.5 880 667.5 845.5 667.5 815Z"
    ]
  ]
};
/** Why Prism is the service to start with, whichever part it is connected for; each connector adds its own. */
export const REASONS = [
  "Entirely managed: Prism hosts and runs it, so there is nothing to install or maintain.",
  "One key for both: it finds people and sends your LinkedIn messages. Connecting sets up both."
];
const ENV_KEY_VAR = "MOONSHINE_KEY_PEOPLE_SEARCH_PRISM";

/** The server's setting of the key: the file named by APP_PRISM_KEY_FILE, else APP_PRISM_API_KEY; "" when neither. Never logged. */
export function settingKey(env: Record<string, string | undefined>) {
  const named = String(env[KEY_FILE_VAR] ?? "").trim() || "~/.app-secrets/prism.key";
  const file = named.startsWith("~/") ? path.join(homedir(), named.slice(2)) : named;
  let key = "";
  try {
    key = readFileSync(file, "utf8").trim();
  } catch {
    key = "";
  }
  return key || String(env[KEY_VAR] ?? "").trim() || String(env[ENV_KEY_VAR] ?? "").trim();
}
