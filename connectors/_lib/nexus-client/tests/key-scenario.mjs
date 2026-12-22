/* Child process of the key-leak test: runs every adapter call (success and refusal)
   against the mock whose port is in NEXUS_BASE_URL, and prints to stdout every value
   a route would send to a browser: each result, and each error as toApiError().
   The adapter's own log lines go to stderr. The parent reads both streams. */

import { executeTool, runTask } from "../index.mjs";
import { NexusAdapterError } from "../errors.mjs";

/** @type {{ label: string, ok: boolean, value?: unknown, error?: unknown }[]} */
const out = [];
const keep = async (/** @type {string} */ label, /** @type {() => Promise<unknown>} */ fn) => {
  try {
    out.push({ label, ok: true, value: await fn() });
  } catch (err) {
    out.push({
      label,
      ok: false,
      error:
        err instanceof NexusAdapterError
          ? err.toApiError()
          : { message: String(err instanceof Error ? err.message : err) }
    });
  }
};

await keep("read-need", () =>
  runTask("read-need", { needText: "We need a Contract & Claim Manager with five years.", today: "2026-12-03" })
);
await keep("judge-profile", () =>
  runTask("judge-profile", {
    asOf: "2026-12-03",
    needTitle: "x",
    criteria: [{ id: "c1", text: "5 years", priority: "must-have", factor: "experience" }],
    profileLines: ["experience: Contract Manager, Acme, 2015-01 to present: contracts"]
  })
);
await keep("tool", () => executeTool("linkedin", "get-profile", { id: "p1" }));
await keep("tool-os-error", () => executeTool("linkedin", "mock-upstream-error", {}));
process.env.APP_TASK_WRITE_MESSAGE_ID = "refuse-task";
await keep("task-refused", () => runTask("write-message", { text: "x" }));
process.env.APP_TASK_TRANSLATE_MESSAGE_ID = "echo-key-task";
await keep("task-echoes-key", () => runTask("translate-message", { text: "x" }));
process.stdout.write(`${JSON.stringify(out)}\n`);
