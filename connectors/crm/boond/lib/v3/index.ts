/* The v3 CRM reads (docs/CRM-MAP.md section 3). Each read takes deps { execute, now } and runs on ../call.ts:
   the 50-row cap, the error mapping, log lines without a body. Reads only: nothing here writes to CRM. */

export { readNeeds } from "./needs.ts";
export { readNeed } from "./need.ts";
export { readPeople } from "./people.ts";
export { readPerson } from "./person.ts";
export { readHistory } from "./history.ts";
export { readClients } from "./clients.ts";
export { readTeam, TEAM_TYPES, TEAM_MAX_PAGES, TEAM_MAX_STEPS } from "./team.ts";
export { detailCache, CACHE_MS, CACHE_MAX } from "./cache.ts";
