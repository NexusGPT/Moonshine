/* How old the CRM copy is and the import that runs, for the list of clients and the page of one. */
import { O01COPY } from "../copy.ts";
import type { CopyStatus } from "../people/types.ts";

export type Status = CopyStatus & { logos?: { found: number; none: number; unknown: number } };
export const copy: { st: Status | null; asking: boolean; failed: boolean } = { st: null, asking: false, failed: false };
/** the page that follows it: `ended` when an import is over */
export type On = { shown: () => boolean; redraw: () => void; ended: () => void };

export async function read() {
  const s: Status | null = await O01COPY.status();
  if (s && (s.available !== false || !copy.st)) copy.st = s;
}
let timer: ReturnType<typeof setTimeout> | undefined;
/** a running import is read every four seconds until it ends */
export function follow(on: On) {
  clearTimeout(timer);
  if (!copy.st?.run) return;
  timer = setTimeout(async () => {
    if (!on.shown()) return;
    O01COPY.forget();
    await read();
    if (copy.st?.run) {
      on.redraw();
      follow(on);
    } else on.ended();
  }, 4000);
}
export async function start(kind: "manual" | "first", on: On) {
  if (copy.asking) return;
  Object.assign(copy, { asking: true, failed: false });
  on.redraw();
  /* the sample has no CRM to read again: "Sync now" ends at once */
  if (O01COPY.mode !== "real" && kind === "manual") await new Promise(done => setTimeout(done, 900));
  else {
    const r: { available?: boolean; started?: boolean; reason?: string } | null = await O01COPY.sync.start(kind);
    copy.failed = !r || r.available === false || (r.started === false && r.reason !== "already-running");
    O01COPY.forget();
    await read();
  }
  copy.asking = false;
  if (copy.failed) return on.redraw();
  if (!copy.st?.run) return on.ended();
  on.redraw();
  follow(on);
}
export async function stop(on: On) {
  await O01COPY.sync.stop();
  O01COPY.forget();
  await read();
  clearTimeout(timer);
  on.ended();
}
/** how far the import is, in percent; null before it says */
export function percent() {
  const all = Object.values(copy.st?.run?.progress?.objects ?? {}),
    total = all.reduce((a, o) => a + (o?.total ?? 0), 0);
  return total ? Math.round((100 * all.reduce((a, o) => a + (o?.read ?? 0), 0)) / total) : null;
}
