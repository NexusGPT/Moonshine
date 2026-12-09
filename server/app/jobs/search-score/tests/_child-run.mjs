/* A child process for the resume test: it runs ONE open search job against the scratch database (argv[2] =
   job id) with the real steps and the invented judge of _fixture-judge.mjs, until the parent kills it. */

import { createDatabase } from "../../../db/index.mjs";
import { readJob } from "../job-store.mjs";
import { launchJob } from "../run-job.mjs";
import { createSteps } from "../steps.mjs";
import { judgeStep } from "./_fixture-judge.mjs";

const db = createDatabase({ connectionString: process.env.DATABASE_URL, applicationName: "app-search-job-child" });
const job = await readJob(db, process.argv[2]);
launchJob({ db, job, publish: () => {}, steps: createSteps({ runStep: judgeStep({ delayMs: 150 }) }), limit: 1 });
console.log("child: job launched");
