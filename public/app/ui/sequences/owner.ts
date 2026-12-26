/* Who a sequence sends as: whoever last changed what it sends (the server keeps their account as its owner). */
import type { Member } from "../../../../src/screen-types.ts";
import { initials } from "./said.ts";
import type { Seq } from "./types.ts";

/** `me` when the sequence is theirs or was not saved yet; a colleague by the name the team has for them */
export function ownerIn(
  { owner }: Pick<Seq, "owner">,
  me: Member,
  myId: string | undefined,
  ofUser: (userId: string) => { n: string } | undefined
): Member {
  if (!owner || owner === myId) return me;
  const n = ofUser(owner)?.n ?? "A colleague";
  return { n, i: initials(n), ind: [] };
}
