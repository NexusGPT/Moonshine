/* What is done to a person of a need on their page: a step, a yes or a no with its reason, a sequence, a record in the CRM. What is kept
   for this page alone (its activity, a draft, what was written in a dry run) lives on the person, under the place of the need. */
import type { App, Person, PersonNeedRecord } from "../../../../src/screen-types.ts";
import { data, idx, isReal, steps } from "../people/members.ts";
import { decode } from "../person/text.ts";
import { blank, O01REASON } from "../reason.ts";
import { O01NEEDPAGE as P, O01NEEDPPL } from "../screen-need.ts";
import { O01SEQ } from "../screen-sequences.ts";
import { AppStore } from "../store.ts";
import { APPWORDS } from "../words.ts";
import { S, around, show } from "./state.ts";

const none = (): PersonNeedRecord => ({
  st: null,
  out: false,
  seq: null,
  bo: false,
  draft: null,
  notes: [],
  sent: [],
  act: []
});
const placeOfNeed = (K: App) => String(data(K).ui.open ?? 0);
export const kept = (K: App, p: Person) => p.pf?.[placeOfNeed(K)] ?? none();
/** changes what is kept, and saves it */
export function keep(K: App, p: Person, change: (r: PersonNeedRecord) => void) {
  p.pf ??= {};
  const at = placeOfNeed(K);
  p.pf[at] ??= none();
  change(p.pf[at]);
  data(K).save("data");
}
export const now = () => new Date().toISOString();
export const log = (K: App, p: Person, icon: string, what: string, how: string) =>
  keep(K, p, r => {
    r.act.unshift([icon, "", what, how, now()]);
  });

/* ---- the step, and the reason behind a yes or a no ---- */

function setStep(K: App, p: Person, to: number) {
  const was = P.skipped(p) ? "" : steps()[P.stepOf(p)];
  O01NEEDPPL.set(p, to, S.ask?.reason);
  keep(K, p, r => {
    r.out = false;
    r.st = null;
  });
  /* the person's own mark, which the other screens read */
  p.skipped = to < 0;
  if (to >= 1 && !p.kept) {
    p.kept = true;
    p.stage ||= APPWORDS.KEY.sourced;
  }
  if (to < 0) log(K, p, "minus", "Skipped", "By you");
  else
    log(K, p, P.SIC[to], `Status changed to ${steps()[to]}`, was ? `By you, was ${was}` : "By you, back in the need");
}
export const closed = (K: App) => !!data(K).needClosed(data(K).open);
export function ask(K: App, kind: "yes" | "no" | null) {
  S.ask = kind && { kind, reason: blank() };
  K.redraw();
}
/** Selected and Skipped ask why first, as on the page of the need */
export function changeStep(K: App, p: Person, to: number) {
  if (to < 0) return ask(K, "no");
  if (to === 1 && P.stepOf(p) < 1) return ask(K, "yes");
  setStep(K, p, to);
  K.toast(`Status: ${steps()[to]}`);
  K.redraw();
}
export function saveReason(K: App, p: Person) {
  const { ask: asked } = S;
  if (!asked || !O01REASON.valid(asked.reason)) return;
  const { after, before } = around(K, p),
    next = after ?? before;
  O01REASON.save(data(K).open, p, asked.kind, asked.reason);
  setStep(K, p, asked.kind === "yes" ? 1 : -1);
  S.ask = null;
  if (asked.kind === "yes") {
    K.toast(`${K.first(p)} selected for this need, with your reason`);
    return K.redraw();
  }
  K.toast(`${K.first(p)} skipped, with your reason${next ? ". Next person" : ""}`);
  if (!show(K, next)) K.redraw();
}

/* ---- a sequence ---- */

/** the sequence they are in, by name; "" for none */
export const sequenceOf = (p: Person) => P.seqOf(p);
export function openSequences(K: App, on: boolean) {
  S.sheet = on;
  K.redraw();
}
export async function addTo(K: App, p: Person, sequence: { id: string; name: string }) {
  openSequences(K, false);
  await P.addToSequence([idx(K, p)], sequence);
  /* the question of the reason can be cancelled: then nothing changed */
  if (!O01SEQ.of(p.id).some(s => s.id === sequence.id)) return;
  log(K, p, "workflow", `Added to the sequence ${sequence.name}`, "By you");
  S.tab = "messages";
  K.redraw();
}

/* ---- the CRM ---- */

const WRITE = "/api/v3/crm/write";
const OFF = "Writing to the CRM is not on yet";
/** whether the CRM connector takes a new record: asked once per page load */
const writer: { on: boolean; why: string; asked: boolean; busy: boolean } = {
  on: false,
  why: OFF,
  asked: false,
  busy: false
};
type Written = { written?: boolean; exists?: boolean; crmId?: string | number; available?: boolean; reason?: string };
const drawn = () => document.body.dataset.cur === "o01-profile";
async function askWriter(K: App) {
  writer.asked = true;
  try {
    const r = await fetch(WRITE, { headers: { accept: "application/json" } }),
      a: { enabled?: boolean; reason?: string } = await r.json();
    writer.on = r.ok && a.enabled === true;
    writer.why = a.reason || OFF;
  } catch {
    /* no answer: it stays off */
  }
  if (writer.on && drawn()) K.redraw();
}
export function crmWriter(K: App) {
  if (isReal(K) && !writer.asked) void askWriter(K);
  return isReal(K) ? writer : { on: true, why: "", busy: false };
}
export const inCrm = (K: App, p: Person) =>
  isReal(K) ? !!p.bo?.id : kept(K, p).bo || P.addedToCrm(p) || P.inCrm(p) || P.stepOf(p) >= 5;
/** what a new record of the CRM holds */
export function crmFields(p: Person) {
  const [job] = p.positions ?? [];
  return {
    name: decode(p.name).trim(),
    title: decode(job?.title || p.headline).trim(),
    company: decode(job?.company).trim(),
    place: decode(p.location).trim()
  };
}
async function write(K: App, p: Person) {
  const fields = Object.entries({ ...crmFields(p), linkedin: p.linkedin }).filter(([, v]) => String(v ?? "").trim()),
    r = await fetch(WRITE, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        kind: "candidate",
        person: {
          id: String(p.id ?? idx(K, p)),
          name: decode(p.name) || null,
          linkedin: p.linkedin || null,
          crmId: null
        },
        fields: Object.fromEntries(fields),
        leftOut: []
      })
    }),
    a: Written = await r.json().catch(() => ({}));
  if (a.crmId != null && ((r.status === 200 && a.written) || (r.status === 409 && a.exists))) {
    p.bo = { id: String(a.crmId), kind: "candidate", since: now(), state: { label: "Candidate" } };
    log(K, p, "database", "Added to the CRM", a.exists ? "By you, the record was there" : "By you, record created");
    AppStore.flush();
    S.tab = "crm";
    return `${K.first(p)} added to the CRM`;
  }
  return a.available === false ? a.reason || OFF : `The CRM did not take the record (${r.status})`;
}
export async function addToCrm(K: App, p: Person) {
  if (!isReal(K)) {
    S.tab = "crm";
    log(K, p, "database", "Added to the CRM", "By you, record created. Sample: the CRM is not connected");
    return P.addToCrm([idx(K, p)]);
  }
  if (!writer.on || writer.busy) return;
  writer.busy = true;
  K.redraw();
  K.toast(await write(K, p).catch(() => "The server did not answer"));
  writer.busy = false;
  if (drawn()) K.redraw();
}
