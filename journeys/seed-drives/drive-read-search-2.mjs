// drive-read-search-2.mjs: part 2 of drive-read-search.mjs (F1 to E5: the owner's sentence, one value per field, the criteria panel,
// current or past, a people search that did not run, a pasted job description, reason lines, the employer kind). The checks, the routes
// answered inside the test and APP_BASE are those of drive-read-search.mjs; this file runs its second part, so each file stays under the
// runner's 240 s.
process.env.DRIVE_READ_SEARCH_PART = "2";
await import("./drive-read-search.mjs");
