/* crmWord(repo): the word of the CRM product one connector of this repository reaches, found at run time so that no
   test writes it: the name of the one folder under connectors/crm/ that is neither an invented CRM (sample, folio)
   nor a public product the README names on purpose (hubspot, salesforce).
   The environment name CRM_WORD overrides it. A test uses it to check that a core screen says "CRM", never the product. */
import { readdirSync, lstatSync } from "node:fs";
import { join } from "node:path";

const INVENTED = ["sample", "folio", "hubspot", "salesforce"];

export function crmWord(repo) {
  if (process.env.CRM_WORD) return process.env.CRM_WORD.toLowerCase();
  const dir = join(repo, "connectors", "crm");
  const names = readdirSync(dir).filter(
    n => !INVENTED.includes(n) && !n.startsWith(".") && lstatSync(join(dir, n)).isDirectory()
  );
  if (names.length !== 1)
    throw new Error(
      `crmWord: expected one CRM connector folder beside the invented and the named ones, found ${names.length}`
    );
  return names[0];
}
