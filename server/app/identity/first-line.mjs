/* The first import of server/server.mjs: when the start listens on every interface (MOONSHINE_LISTEN=all), its first
   log line says so, before any other module (the test opening's own line included) prints anything.
   The port shown is PORT, else the default of server/env.mjs. */

import { listenPlan, wideLine } from "./listen.mjs";

export const DEFAULT_PORT = 4000;
const port = Number(String(process.env.PORT ?? "").trim()) || DEFAULT_PORT;
export const FIRST_PLAN = listenPlan(process.env, port);
if (FIRST_PLAN.wide) console.log(wideLine(FIRST_PLAN));
