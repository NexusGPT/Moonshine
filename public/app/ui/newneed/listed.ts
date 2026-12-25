/* The open requests of the CRM as New need lists them. */
import type { Needs } from "../../../../src/screen-types.ts";
import { requests } from "./copy.ts";
import { S } from "./state.ts";
import type { Request } from "./types.ts";

export type Listed = Request & { at: number };
const myId = (X: Needs) => String(X.teamMe?.()?.id ?? "nobody known yet");
/** the requests that are no need yet, the picked one among them */
export function listed(X: Needs): Listed[] {
  if (!X.real)
    return X.crm.flatMap((r, at) =>
      r.on ? [] : [{ id: null, t: r.t, c: r.c, d: r.d, place: null, team: "", noText: false, at }]
    );
  const held = new Set(X.needs.map(n => n.boId).filter(Boolean)),
    list = requests.list
      .map((r, at) => ({ ...r, at }))
      .filter(r => !held.has(r.id) && (!requests.mine || r.manager === myId(X)));
  return S.reqObj && !requests.q && !list.some(r => r.id === S.reqObj?.id) ? [{ ...S.reqObj, at: -1 }, ...list] : list;
}
/** how many there are, less those that are needs already */
export const waiting = (X: Needs) =>
  X.real && !requests.mine
    ? Math.max(0, requests.total - (requests.list.length - listed(X).filter(r => r.at >= 0).length))
    : listed(X).length;
