/* What the other screens read of the Inbox: the replies that wait for an answer, by need, and the messages with a person. */
import type { App } from "../../../src/screen-types.ts";
import type { Message } from "./last-contact.ts";
import { O01INBOX } from "./screen-inbox.ts";
import { AppStore } from "./store.ts";

const noInbox = (): { c?: { [id: string]: { need?: number | null } } } | null => null;

/** How many conversations wait on each need, by the need's place in the list; a conversation with no need is not in it. */
export function repliesByNeed(K: App): { [need: number]: number } {
  const o: { [need: number]: number } = {};
  try {
    const ids: string[] = O01INBOX ? O01INBOX.waitingIds(K) : [],
      D = ids.length && AppStore ? AppStore.get("x.inbox", noInbox, 1) : null;
    for (const id of ids) {
      const need = D?.c?.[id]?.need;
      if (need != null) o[need] = (o[need] || 0) + 1;
    }
  } catch {
    /* no inbox yet: nothing waits there */
  }
  return o;
}

type Said = Message & { channel: string; need: number | null };
let kept: Map<number, Said[]> | null = null;

/** The messages with the person at a place in K.P, in every conversation of the Inbox; read once per draw. */
export function messagesWith(K: App, place: number): Said[] {
  if (!kept) {
    const o = new Map<number, Said[]>();
    kept = o;
    Promise.resolve().then(() => {
      kept = null;
    });
    for (const l of O01INBOX?.threads?.(K) || [])
      o.set(l.p, [...(o.get(l.p) || []), ...l.messages.map(m => ({ ...m, channel: l.channel, need: l.need }))]);
  }
  return kept.get(place) || [];
}
