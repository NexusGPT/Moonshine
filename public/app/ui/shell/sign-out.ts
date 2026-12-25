/* Sign out: the store's pending saves first (its own flush, at most 5 s), then POST /api/auth/sign-out; on success the app's
   first page, whose gate shows Welcome. */
import { AppStore } from "../store.ts";

/** "unsaved": a change is not saved yet, and nothing was sent. "failed": the server did not sign the person out. */
export async function signOut(force: boolean): Promise<"left" | "unsaved" | "failed"> {
  if (!force && AppStore) {
    const saved = await Promise.race([
      AppStore.flush().then(
        () => true,
        () => false
      ),
      new Promise(r => setTimeout(() => r(false), 5000))
    ]);
    if (!saved) return "unsaved";
  }
  const out = await fetch("/api/auth/sign-out", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: "{}"
  }).then(
    r => r.ok,
    () => false
  );
  if (!out) return "failed";
  AppStore?.clearOutbox(); /* the person's outbox entries leave with the person */
  location.replace("/app/ui/index.html");
  return "left";
}
