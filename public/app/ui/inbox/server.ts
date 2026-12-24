/* What the Inbox asks the app's server: the signed-in member's conversations, and a real answer. */
import type { ServerThread } from "./types.ts";

type Read = { items?: ServerThread[]; accounts?: ({ connectionId?: string } | null)[] };

/** the conversations of the app's database (GET /api/screens/inbox); only one on the reader's own accounts can be answered from here */
export async function readThreads(): Promise<ServerThread[]> {
  const r = await fetch("/api/screens/inbox");
  if (!r.ok) throw new Error(`the server answered ${r.status}`);
  const j: { data?: Read } | null = await r.json(),
    { items = [], accounts = [] } = j?.data ?? {},
    own = new Set((Array.isArray(accounts) ? accounts : []).map(a => a?.connectionId));
  return (Array.isArray(items) ? items : [])
    .filter(x => x && x.kind === "thread" && !x.sample && x.person && x.threadId)
    .map(x => ({ ...x, mine: own.has(x.connectionId) }));
}

/* one key per text: a press again after an answer that was lost asks the same send, and the server writes it once */
const KEYS = new Map<string, { v: string; key: string }>();
/** posts a real answer. "dry": the server kept it as a dry run (real sending turned off meanwhile). A refusal comes back in the server's words */
export async function postReply(threadId: string, v: string): Promise<{ went: "live" | "dry" } | { refused: string }> {
  const was = KEYS.get(threadId),
    key = was?.v === v ? was.key : `rp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  KEYS.set(threadId, { v, key });
  try {
    const r = await fetch("/api/actions/reply-message", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId, text: v, key })
      }),
      j: { ok?: boolean; error?: { message?: string }; changes?: ({ after?: string } | null)[] } | null = await r
        .json()
        .catch(() => null);
    if (!r.ok || j?.ok !== true)
      return { refused: j?.error?.message || "Not sent: the server could not answer. Try again." };
    KEYS.delete(threadId);
    return { went: j.changes?.some(c => c?.after === "live") ? "live" : "dry" };
  } catch {
    return { refused: "Not sent: the server could not be reached. Try again." };
  }
}
