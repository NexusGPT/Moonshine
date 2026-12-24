/* "Copy now" on the card of a connected CRM: POST /api/v3/crm-sync/start, then GET /api/v3/crm-sync each second until the run
   ends: what it read, wrote and failed to write of each kind of record, and how many the copy holds. */
import { CONN } from "../screen-connections.ts";

const { OFFLINE, getJson, post, redraw, safeMsg, when, why } = CONN;
type Row = { of: string; held?: number; read?: number; written?: number; failed?: number };
export const COPY: { busy: boolean; line: string; rows: Row[] } = { busy: false, line: "", rows: [] };

/* the people first, then the clients and the needs, then any other object of the run */
const ORDER = ["people", "clients", "needs", "candidate", "resource", "company", "contact", "opportunity"];
const rank = (r: Row) => ORDER.indexOf(r.of) + 1 || ORDER.length + 1;
const say = (line: string, rows: Row[] = [], busy = false) => {
  Object.assign(COPY, { line, rows, busy });
  redraw();
};

export async function copyNow() {
  if (COPY.busy) return;
  say("Starting the copy", [], true);
  if (OFFLINE) return say("Sample: no server is asked, nothing was copied.");
  const { status, j } = await post("/api/v3/crm-sync/start", { kind: "manual" });
  if (status === 200 && (j?.started || j?.reason === "already-running")) return follow();
  say(
    j?.available === false ? safeMsg(j.reason, "No CRM is connected.") : why({ status, j }, "The copy did not start.")
  );
}

let asked = false;
/** The last copy, asked once when the card first shows. */
export function readCopy() {
  if (!asked && !OFFLINE) follow();
  asked = true;
}

const SAID: { [state: string]: string } = { done: "ended", failed: "failed", stopped: "was stopped" };
async function follow() {
  const j = await getJson("/api/v3/crm-sync").catch(() => null);
  if (!j) return say("The copy's progress could not be read.");
  if (j.available === false) return say(safeMsg(j.reason, "No CRM is connected."));
  const run = j.run || j.last,
    of = run?.progress?.objects || run?.progress || {},
    rows: Row[] = [];
  for (const [name, c] of Object.entries(of))
    if (c && typeof c === "object" && ("read" in c || "written" in c || "failed" in c))
      rows.push({
        of: name,
        read: Number(c.read) || 0,
        written: Number(c.written) || 0,
        failed: Number(c.failed) || 0
      });
  if (j.run) {
    say(
      "Copying",
      rows.toSorted((a, b) => rank(a) - rank(b)),
      true
    );
    return void setTimeout(follow, 1000);
  }
  for (const [name, held] of Object.entries(j.counts || {})) {
    const row = rows.find(r => r.of === name);
    if (row) row.held = held;
    else rows.push({ of: name, held });
  }
  const end = when(run?.endedAt || run?.ended_at),
    reason = run?.state === "failed" && run.progress?.reason;
  say(
    run
      ? `The last copy ${SAID[run.state || ""] || "ended"}${end ? ` at ${end}` : ""}${reason ? `: ${safeMsg(reason, "no reason was given")}` : ""}`
      : "No copy has run yet.",
    rows.toSorted((a, b) => rank(a) - rank(b))
  );
}
