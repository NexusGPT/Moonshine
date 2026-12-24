/* Who owns a need: the person who made it. */
import type { Member, Need, Needs } from "../../../src/screen-types.ts";
import { O01ME } from "./data.ts";
import { ownsNeed } from "./screen-team.ts";
import { APP } from "../_kit/app.ts";

/** The owner of a need being made. It is stored by name: "me" is whoever looks. */
export function newOwner(X: Needs): Member[] {
  if (!X.real) return (X.needs.find(Boolean)?.own ?? []).filter(o => o?.me).slice(0, 1);
  const me = APP?.T.members.find(m => m.me);
  return me ? [{ n: me.n, i: me.i, ind: [] }] : [];
}

/** Whether the need is the signed-in person's. */
export const isMine = (X: Needs, n: Need) => (X.real ? ownsNeed(n, O01ME?.name ?? "", false) : !!n.mine);
