/* Who the CRM no longer lists although a need, a conversation or a sequence holds them (GET /api/v3/copy, goneInUse): the pages mark
   them "No longer in the CRM". Asked once a mark is on screen; the answer is kept a minute by copy.ts, or until a copy ends. */
import { useSyncExternalStore } from "react";
import { O01COPY } from "./copy.ts";

let gone = new Set<string>();
let asking = false;
const heard = new Set<() => void>();
async function ask() {
  if (asking || O01COPY?.mode !== "real") return;
  asking = true;
  const a: { available?: boolean; goneInUse?: string[] } | null = await O01COPY.status();
  asking = false;
  if (!a?.goneInUse) return;
  const now = new Set(a.goneInUse);
  if (now.size === gone.size && [...now].every(id => gone.has(id))) return;
  gone = now;
  for (const tell of heard) tell();
}
function listen(tell: () => void) {
  heard.add(tell);
  void ask();
  return () => {
    heard.delete(tell);
  };
}
/** the person with this key of the copy is one of them */
export const useGone = (id: string | number | null | undefined) => {
  const is = () => id != null && gone.has(String(id));
  return useSyncExternalStore(listen, is, is);
};
