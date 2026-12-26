/* The CRM record of the person on the page, read from the app's copy of the CRM: the profile, the email, the phone and the
   history stay in the memory of the page. The history alone may come after it, from the CRM itself (historyIn "crm"). And "Sync now", which starts the same read of the CRM as a client's page. */
import { APP } from "../../_kit/app.ts";
import type { App, Person } from "../../../../src/screen-types.ts";
import { O01COPY } from "../copy.ts";
import { data, isReal } from "../people/members.ts";
import { eventSaid } from "../people/said.ts";
import { changed } from "./live.ts";
import { plainText } from "./text.ts";
import type { CrmCopy, CrmEvent } from "./types.ts";

export type Id = string | number | null | undefined;
export type CrmRecord = {
  st: "loading" | "done" | "off";
  why: string;
  copy: CrmCopy;
  history: CrmEvent[];
  past: "loading" | "done" | "off";
};
const records = new Map<string, CrmRecord>();
export const recordOf = (id: Id) => (id ? (records.get(String(id)) ?? null) : null);
export const copyOf = (id: Id) => recordOf(id)?.copy.person ?? null;
/** a page of a person is on screen: what came is drawn there */
const here = () => /^o01-(person|profile)$/.test(document.body.dataset.cur ?? "");
export const redraw = () => {
  if (here()) APP.redraw();
};

const KIND: { [kind: string]: string } = { proposal: "Proposal", entered: "Entered the CRM" };
/** one event as the page lists it: its kind, its day, and its text without HTML (a proposal says to whom and how it ended) */
const historyLine = (h: CrmEvent) => ({
  type: { label: KIND[h.kind ?? ""] ?? h.type?.label ?? "Action" },
  date: h.at || h.date || null,
  text:
    h.kind === "proposal"
      ? eventSaid({ ...h, text: undefined })
          .filter(Boolean)
          .join(": ")
      : plainText(h.text)
});
/** reads the record of a person of the CRM, once per visit */
export async function readRecord(K: App, p: Person) {
  const id = p.bo?.id;
  if (!isReal(K) || !id || records.has(String(id))) return;
  /* a record made here a moment ago is not in the copy before the next read of the CRM */
  if (Date.now() - Date.parse(p.bo?.since ?? "") < 3600000) return;
  const r: CrmRecord = { st: "loading", why: "", copy: {}, history: [], past: "loading" };
  records.set(String(id), r);
  const a = await O01COPY.person(String(id)).catch(() => null);
  if (a?.available !== false && a?.person) {
    r.st = "done";
    r.copy = a;
    r.history = (Array.isArray(a.history) ? a.history : []).map(historyLine);
    if (a.historyIn === "crm") void readHistory(r, String(id));
    else r.past = "done";
    data(K).crm?.add?.(a.person);
  } else {
    r.st = "off";
    r.past = "off";
    r.why = a?.reason || "no answer";
  }
  changed();
  redraw();
}
async function readHistory(r: CrmRecord, id: string) {
  const a = await O01COPY.history(id);
  r.past = a.available === false ? "off" : "done";
  if (r.past === "off") r.why = a.reason || "The CRM did not answer";
  r.history = (Array.isArray(a.history) ? a.history : []).map(historyLine);
  changed();
  redraw();
}
export function readAgain(K: App, p: Person) {
  records.delete(String(p.bo?.id));
  void readRecord(K, p);
  redraw();
}

/* ---- when the copy last read the CRM ---- */

export const sync: { on: boolean; failed: boolean; at: string | null; status: CrmCopy | null; asked: boolean } = {
  on: false,
  failed: false,
  at: null,
  status: null,
  asked: false
};
/** the copy's last read of this person when it says so, else its last finished run; null while it is not known */
export function syncedAt(id: Id): string | null {
  const copy = recordOf(id)?.copy;
  if (sync.at) return sync.at;
  if (copy?.detailSyncedAt || copy?.syncedAt) return copy.detailSyncedAt || copy.syncedAt || null;
  if (!sync.status && !sync.asked) {
    sync.asked = true;
    void O01COPY.status().then((s: CrmCopy | null) => {
      if (s?.available === false) return;
      sync.status = s;
      redraw();
    });
  }
  return sync.status?.syncedAt ?? null;
}
function done(K: App, p: Person, ok: boolean) {
  sync.on = false;
  sync.failed = !ok;
  if (ok && O01COPY.mode === "real") {
    sync.at = null;
    sync.status = null;
    sync.asked = false;
    O01COPY.forget();
    readAgain(K, p);
  } else if (ok) sync.at = new Date().toISOString();
  redraw();
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** starts the read of the CRM and waits for its end, ten minutes at most; the sample makes no call */
export async function syncNow(K: App, p: Person) {
  if (sync.on) return;
  sync.on = true;
  sync.failed = false;
  redraw();
  if (O01COPY.mode !== "real") {
    await wait(1400);
    return done(K, p, true);
  }
  const r = await O01COPY.sync.start("manual").catch(() => null);
  let ok = !!r && r.available !== false && (r.started !== false || r.reason === "already-running");
  for (let n = 0; ok && n < 150; n++) {
    await wait(4000);
    if (!here()) {
      sync.on = false;
      return;
    }
    O01COPY.forget();
    const st = await O01COPY.status().catch(() => ({ available: false }));
    ok = st?.available !== false;
    if (!st?.run) break;
  }
  done(K, p, ok);
}
