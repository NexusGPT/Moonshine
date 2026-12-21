// A store scope (?store=<scope>, public/app/ui/store.js) starts empty: no need, so the screens that belong to a need draw "No need yet".
// sampleScope(page, scope) copies the documents the app holds (the sample of the run: the need, its criteria, the people) into the scope
// once, from inside the page (its session), before the script opens the scope; the sample's searches and their found people (x.searches,
// x.found.*) stay out, so the scope's searches are the script's own. The normal documents are only read.
// A PUT without base is the store's last-writer-wins write (server/app/routes/v3/state.mjs).
import { APP_PAGE } from "./env.mjs";

const done = new Set();
export async function sampleScope(page, scope) {
  if (done.has(scope)) return;
  if (!page.url().startsWith(new URL(APP_PAGE).origin))
    await page.goto(APP_PAGE + "?view=o01-home&nopdl=1", { waitUntil: "load" });
  const bad = await page.evaluate(async sc => {
    const j = await (await fetch("/api/v3/state")).json(),
      out = [];
    for (const [k, v] of Object.entries(j.docs || {})) {
      if (k === "x.searches" || k.startsWith("x.found.")) continue;
      const r = await fetch("/api/v3/state/" + encodeURIComponent(k) + "?scope=" + encodeURIComponent(sc), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ value: v })
      });
      if (!r.ok) out.push(k + " " + r.status);
    }
    return out;
  }, scope);
  if (bad.length)
    throw new Error("the sample's documents could not be copied into the scope " + scope + ": " + bad.join(", "));
  done.add(scope);
}
