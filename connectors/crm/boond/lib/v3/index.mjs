/* The v3 CRM reads (docs/CRM-MAP.md section 3). Each read takes deps { execute, now } and runs on ../call.mjs:
   the 50-row cap, the error mapping, log lines without a body. Reads only: nothing here writes to CRM. */

export { readNeeds } from "./needs.mjs";
export { readNeed } from "./need.mjs";
export { readPeople } from "./people.mjs";
export { readPerson } from "./person.mjs";
export { readHistory } from "./history.mjs";
export { readClients } from "./clients.mjs";
export { readTeam, TEAM_TYPES, TEAM_MAX_PAGES, TEAM_MAX_STEPS } from "./team.mjs";
export { detailCache, CACHE_MS, CACHE_MAX } from "./cache.mjs";
