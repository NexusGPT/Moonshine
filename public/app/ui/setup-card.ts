/* The first steps on Home, for the administrator: a real people search, real messaging, a first need of their own; and the way
   to clear the sample agency. Read before the page is drawn (main.ts, GET /api/v3/setup), so Home never moves under a click.
   Gone once every step is done and the sample is cleared. home/setup.tsx draws it. */
import { AppStore } from "./store.ts";
import { answerOf } from "./read-ahead.ts";

export type Setup = {
  admin: boolean;
  steps?: { search: boolean; messaging: boolean; need: boolean };
  sample?: boolean;
};

export const SETUP_URL = "/api/v3/setup";

/** The question before the sample goes, the wait for the server, and that it refused. */
export const SETUP = { sure: false, busy: false, failed: false };
export function change(K: { redraw(): void }, v: Partial<typeof SETUP>) {
  if (SETUP.busy && !("busy" in v)) return;
  Object.assign(SETUP, v);
  K.redraw();
}

function read(): Setup {
  const a = answerOf(SETUP_URL);
  return a.status === 200 ? JSON.parse(a.responseText) : { admin: false };
}

/**
 * The steps, and whether the sample is still there; null when there is nothing left to set up or the person is not the administrator.
 * @param o need false: the page has its own way to a first need (Home with none)
 */
export function setup({ need = true }: { need?: boolean } = {}, { admin, steps, sample }: Setup = read()) {
  if (!admin || !steps) return null;
  const rows = [
    {
      done: steps.search,
      title: "Connect a people search",
      until: "Until then, searches find invented people.",
      go: "o01-connections",
      act: "Connect"
    },
    {
      done: steps.messaging,
      title: "Connect messaging",
      until: "Until then, messages are written down and not sent.",
      go: "o01-connections",
      act: "Connect"
    },
    ...(need
      ? [
          {
            done: steps.need,
            title: "Create your first need",
            until: "Paste a job description, or start from a CRM request.",
            go: "o01-newneed",
            act: "Create"
          }
        ]
      : [])
  ];
  const done = rows.filter(r => r.done).length;
  if (done === rows.length && !sample) return null;
  return { rows: done === rows.length ? [] : rows, done, sample: !!sample };
}

export async function clearSample(K: { redraw(): void }) {
  change(K, { busy: true, failed: false });
  try {
    await AppStore?.flush();
    const r = await fetch(`${SETUP_URL}/clear-sample`, { method: "POST" });
    if (r.ok) return location.reload();
    console.info(`[app setup] clear: ${r.status}`);
  } catch (err) {
    console.info(`[app setup] clear: ${err}`);
  }
  change(K, { busy: false, failed: true, sure: false });
}
