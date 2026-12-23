/* The Nexus adapter: the one server module through which Moonshine talks to Nexus.
   Server-side only; the key lives in client.ts and never leaves it. */

export { runTask } from "./run-task.ts";
export { executeTool, SEND_ACTION_RE } from "./execute-tool.ts";
export { NexusAdapterError } from "./errors.ts";
export { ALL_VARS, TASK_ENV, TOOL_ENV, KEY_VAR, BASE_URL_VAR, configReport } from "./config.ts";
