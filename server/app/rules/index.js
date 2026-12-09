/* The entry of `node --test server/app/rules`: Node takes a folder argument as a file and resolves it to this index.js.
   It runs every test file of the folder. Nothing else imports this file. */
import "./contact-rules.test.mjs";
import "./screen-team.test.mjs";
