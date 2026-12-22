#!/usr/bin/env node
/* node scripts/setup-nexus-ai.mjs [--dry-run]: the set-up of the Nexus AI runner (the same as pnpm run setup:nexus-ai).
   The code lives in its connector folder: connectors/ai-steps/nexus/setup.ts. */

import { main } from "../connectors/ai-steps/nexus/setup.ts";

process.exitCode = await main();
