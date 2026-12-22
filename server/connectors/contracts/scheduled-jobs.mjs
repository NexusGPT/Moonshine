/* The scheduled-jobs contract: start() and stop(). The job function signature (docs/CONTRACT.md "Job function"):
   run(name) -> Promise<{ ok: boolean, note?: string }>; the timer calls it for each job every everyMinutes.
   Guide: docs/connectors/scheduled-jobs.md. */

import { z } from "zod";
import { contract } from "./_shapes.mjs";

export const jobResult = z.object({ ok: z.boolean(), note: z.string().optional() }).strict();

/** @type {z.ZodType<(name: string) => Promise<z.infer<typeof jobResult>>>} */
const runJob = z.custom(f => typeof f === "function");

const spec = contract({
  kind: "scheduled-jobs",
  functions: {
    start: {
      required: true,
      input: z
        .object({
          jobs: z.array(
            z
              .object({ name: z.string().regex(/^[a-z0-9-]{1,40}$/), everyMinutes: z.number().int().min(1).max(1440) })
              .strict()
          ),
          run: runJob
        })
        .strict(),
      output: z.object({ running: z.array(z.string()) }).strict(),
      example: { jobs: [{ name: "contract-test", everyMinutes: 60 }], run: async () => ({ ok: true }) },
      words: "start the timer for these jobs; run(name) is called for each job when it is due"
    },
    stop: {
      required: true,
      input: z.object({}).strict(),
      output: z.object({ stopped: z.literal(true) }).strict(),
      example: {},
      words: "stop every timer this connector started"
    }
  }
});
export default spec;

/** @typedef {z.infer<typeof jobResult>} JobResult */

/** @typedef {import("./_shapes.mjs").ConnectorOf<typeof spec>} ScheduledJobsConnector */
