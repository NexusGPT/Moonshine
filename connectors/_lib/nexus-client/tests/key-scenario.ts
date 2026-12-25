/* Child process of the key-leak test: runs the adapter's calls (success and refusal)
   against the mock whose port is in NEXUS_BASE_URL, and prints to stdout every value
   a route would send to a browser: each result, and each error as toApiError().
   The adapter's own log lines go to stderr. The parent reads both streams. */

import { executeTool } from "../execute-tool.ts";
import { NexusAdapterError } from "../errors.ts";

const out: { label: string; ok: boolean; value?: unknown; error?: unknown }[] = [];
const keep = async (label: string, fn: () => Promise<unknown>) => {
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

await keep("tool", () => executeTool("linkedin", "get-profile", { id: "p1" }));
await keep("tool-os-error", () => executeTool("linkedin", "mock-upstream-error", {}));
process.env.APP_LINKEDIN_TOOL_ID = "refuse-tool";
await keep("tool-refused", () => executeTool("linkedin", "get-profile", {}));
process.env.APP_LINKEDIN_TOOL_ID = "echo-key-tool";
await keep("tool-echoes-key", () => executeTool("linkedin", "get-profile", {}));
process.stdout.write(`${JSON.stringify(out)}\n`);
