/* GET /api/v3/copy/person/history?id=: the history of one person, asked of the CRM itself when the page opens them. The copy of a CRM
   connector holds lists, and no CRM gives a person's notes in its list: reading them for everyone would take a call a person. */

import { person as personShape } from "../../../connectors/contracts/crm.ts";
import { ConnectorError } from "../../../connectors/errors.ts";
import type { Rows } from "../../db/database.ts";
import { crmInUse } from "../engine.ts";
import type { Queryable } from "../schema.ts";
import { MAX_HISTORY, plainText } from "./person.ts";

/** The longest wait for the CRM's answer. */
export const HISTORY_TIMEOUT_MS = 15_000;
const NO_ANSWER = "The CRM did not give this person's history";
/** "site_visit" as a page writes it: "Site visit". */
const labelOf = (kind: string) => {
  const words = kind.replaceAll("_", " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Action";
};

/** { history } newest first, or { reason } in plain words; null when no CRM connector copied this person. */
export async function readLiveHistory(db: Queryable, id: string, timeout = HISTORY_TIMEOUT_MS) {
  const {
    rows: [r]
  }: Rows<{ crmId: string; connector: string | null }> = await db.query(
    "select coalesce(p.raw_list ->> 'id', p.crm_id) as crm_id, p.raw_list ->> 'connector' as connector from crm_person p where p.id = $1",
    [id]
  );
  if (!r?.connector) return null;
  let timer: NodeJS.Timeout | undefined;
  try {
    const crm = await crmInUse();
    if (crm?.name !== r.connector) return { reason: "This person came from a CRM that is no longer connected" };
    const refused = await crm.refused?.();
    if (refused) throw refused;
    const late = new Promise<never>((_, no) => {
      timer = setTimeout(() => no(new ConnectorError("unavailable", "no answer in time")), timeout);
    });
    const person = personShape
      .strip()
      .parse(await Promise.race([(await crm.connector()).getPerson({ id: r.crmId }), late]));
    const history = person.history
      .map(h => ({
        kind: "action",
        at: h.at,
        type: { code: null, label: labelOf(h.kind) },
        text: plainText(h.text),
        by: null,
        need: null,
        outcome: null,
        reason: null
      }))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, MAX_HISTORY);
    return { history };
  } catch (e) {
    return { reason: e instanceof ConnectorError ? `${NO_ANSWER}: ${e.message}` : NO_ANSWER };
  } finally {
    clearTimeout(timer);
  }
}
