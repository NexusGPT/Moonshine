/* The ids of the v3 lines: "opportunity:<id>", "candidate:<id>", "resource:<id>", "company:<id>". */

import { CrmAdapterError } from "../../../sample/lib/errors.mjs";

const RE = { need: /^opportunity:([A-Za-z0-9_-]{1,40})$/, person: /^(candidate|resource):([A-Za-z0-9_-]{1,40})$/ };

/** { crmId } of a NeedLine id, else `invalid` (field id). */
export function needKey(id) {
  const m = RE.need.exec(String(id ?? ""));
  if (!m) throw new CrmAdapterError("invalid", 'id is a need id of the form "opportunity:<number>"', { field: "id" });
  return { crmId: m[1] };
}

/** { kind, crmId } of a PersonLine id, else `invalid` (field id). */
export function personKey(id) {
  const m = RE.person.exec(String(id ?? ""));
  if (!m)
    throw new CrmAdapterError("invalid", 'id is a person id of the form "candidate:<number>" or "resource:<number>"', {
      field: "id"
    });
  return { kind: /** @type {'candidate'|'resource'} */ (m[1]), crmId: m[2] };
}
