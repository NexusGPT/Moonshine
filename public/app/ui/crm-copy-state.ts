/* The copy of the CRM, started and followed from any screen: POST /api/v3/crm-sync/start, then GET /api/v3/crm-sync each second
   until the run ends (server/app/routes/v3/crm-sync.ts). Used by the CRM's row on Connections. No screen is imported here: the page
   hands over how it is drawn again, how a message is said and whether it is still on screen. */
import { AppStore } from "./store.ts";

type Counted = { read?: number | string; written?: number | string; failed?: number | string };
type Per = { [object: string]: Counted | string | undefined };
type Progress = Per & { objects?: Per };
type Run = { progress?: Progress; state?: string; endedAt?: string; ended_at?: string };
type Answer = {
  available?: boolean;
  reason?: string;
  run?: Run | null;
  last?: Run;
  counts?: { [object: string]: number };
};
export type CopyState = {
  busy: boolean;
  line: string;
  rows: [string, number, number, number][] | null;
  counts?: [string, number][];
};
export type CopyPage = {
  redraw: () => void;
  say: (message: unknown, fallback: string) => string;
  when: (at: string | null | undefined) => string;
  /** false once the person is on another screen: nothing more is asked */
  here: () => boolean;
  /** what a start had to say before the page was read again */
  said?: CopyState | null;
};

const COPY_URL = "/api/v3/crm-sync";
/* the people first, then the clients and the needs, then any other object of the run */
const COUNTED: (keyof Counted)[] = ["read", "written", "failed"];
const COPY_ORDER = ["people", "clients", "needs", "candidate", "resource", "company", "contact", "opportunity"];

/** What the answer says of the copy: the running run per object, else the counts and the time of the last one. */
function copyOf(j: Answer, page: CopyPage): CopyState {
  if (j.available === false) return { busy: false, line: page.say(j.reason, "No CRM is connected."), rows: null };
  const run = j.run || j.last,
    p = run?.progress && typeof run.progress === "object" ? run.progress : {};
  const per = p.objects && typeof p.objects === "object" ? p.objects : p,
    rank = (o: string) => {
      const i = COPY_ORDER.indexOf(o);
      return i < 0 ? COPY_ORDER.length : i;
    };
  const rows: [string, number, number, number][] = [];
  for (const o of Object.keys(per).sort((a, b) => rank(a) - rank(b))) {
    const c = per[o];
    if (c && typeof c === "object" && COUNTED.some(x => Number.isFinite(Number(c[x]))))
      rows.push([o, Number(c.read) || 0, Number(c.written) || 0, Number(c.failed) || 0]);
  }
  if (j.run) return { busy: true, line: "Copying", rows };
  const counts = j.counts && typeof j.counts === "object" ? Object.entries(j.counts) : [];
  const end = run && (run.endedAt || run.ended_at),
    said: { [state: string]: string } = { done: "ended", failed: "failed", stopped: "was stopped" };
  const line = !run
    ? "No copy has run yet."
    : `The last copy ${said[run.state || ""] || "ended"}${end ? ` at ${page.when(end)}` : ""}${run.state === "failed" && p.reason ? `: ${page.say(p.reason, "no reason was given")}` : ""}`;
  return { busy: false, line, rows, counts };
}

/** One page's view of the copy. follow() when the page is opened, or drawn: it asks once, and again while a copy runs. */
export function copyFollower(page: CopyPage) {
  let copy = page.said ?? null,
    /* what a start had to say stays until the next one: the last copy does not take its place */
    following = !!copy,
    timer: ReturnType<typeof setTimeout> | undefined;
  const show = (c: CopyState) => {
    copy = c;
    page.redraw();
  };
  const leave = () => {
    following = false;
    clearTimeout(timer);
  };
  async function ask() {
    if (!page.here()) return leave();
    let j: Answer;
    try {
      const r = await fetch(COPY_URL);
      if (!r.ok) throw new Error(`${COPY_URL} answered ${r.status}`);
      j = await r.json();
    } catch {
      if (following) show({ busy: false, line: "The copy's progress could not be read.", rows: null });
      return;
    }
    if (!following) return;
    const c = copyOf(j, page);
    show(c);
    if (c.busy && following) timer = setTimeout(ask, 1000);
  }
  return {
    now: () => copy,
    /** Copies now. A start that was refused says so in words, never with the code of the refusal. */
    async start() {
      if (copy?.busy) return;
      show({ busy: true, line: "Starting the copy", rows: null });
      if (AppStore.off)
        return show({ busy: false, line: "Sample: no server is asked, nothing was copied.", rows: null });
      const j: { started?: boolean; reason?: string; error?: { message?: string } } | null = await fetch(
        `${COPY_URL}/start`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "manual" })
        }
      )
        .then(r => r.json())
        .catch(() => null);
      if (!j?.started && j?.reason !== "already-running")
        return show({
          busy: false,
          line:
            j?.started === false
              ? "The copy did not start."
              : page.say(j?.reason || j?.error?.message, "The copy did not start."),
          rows: null
        });
      leave();
      following = true;
      ask();
    },
    follow() {
      if (following) return;
      following = true;
      timer = setTimeout(ask, 0);
    },
    /** The screen was left: no more questions to the server. */
    leave
  };
}
