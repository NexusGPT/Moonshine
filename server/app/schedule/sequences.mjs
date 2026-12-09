/* The sequences job: the due steps of the Sequences screen's document x.sequences (screen-sequences.js:90-101) go
   through the messaging connector of the settings, inside the send window. The seed's sequence tick
   (routes/sequences/tick.mjs) reads the older tables sequence_* only; this job reads the screen's document.

   For each running sequence (state "active"), each person enrolled and not stopped, the step stepDue() names:
     1. the step is recorded first, as the screen records step 1 when people are added: runs[<seq>][<person>].steps[<i>]
        = { ch, at "HH:MM", on <ISO>, dry: true }, and the sequence's sent count grows: the person moves to the next step.
        Written only on the version read (docs.mjs), so two writers never send one step twice.
     2. then send({ channel, to: <person id>, text }) of the messaging connector. It answers "dry-run" while real sending
        is off (every send of v1). An answer "sent" marks the record dry: false; a send that throws takes its record
        back, so the next tick tries again, and is named in the note. */

import { stepDue, inWindow } from "./when.mjs";
import { readDoc, updateDoc } from "./docs.mjs";

export const KEY = "x.sequences";
/* The screen's channels (screen-sequences.js CH): an e-mail, or a message of the professional network. */
const CHANNEL_OF = { out: "email", inv: "network", msg: "network", inm: "network" };
const pad = (n) => String(n).padStart(2, "0");

/** The step's text with the variables the job cannot fill taken out ({first} and the others are the screen's). */
export function textOf(step) {
  const t = String(step?.b ?? "").replace(/\{\w+\}/g, "").replace(/[ \t]+([,.!?])/g, "$1").replace(/[ \t]{2,}/g, " ").replace(/^[ \t,]+/gm, "").trim();
  return t || String(step?.subj ?? "").trim() || "(no text)";
}

async function channelOf(messaging, ch) {
  const want = CHANNEL_OF[ch] ?? "email";
  if (typeof messaging.channels !== "function") return want;
  const list = await messaging.channels({});
  return list.some((c) => c.id === want) ? want : list[0]?.id ?? want;
}

/** [{ seq, person, i }] of the document now. */
export function dueSteps(D, now) {
  const out = [];
  if (!D || !Array.isArray(D.list)) return out;
  for (const s of D.list) {
    if (!s || s.state !== "active" || !Array.isArray(s.steps)) continue;
    const runs = (D.runs && D.runs[s.id]) || {};
    for (const person of (D.enrolled && D.enrolled[s.id]) || []) {
      const i = stepDue(s, runs[person], now);
      if (i != null) out.push({ seq: s.id, person: String(person), i });
    }
  }
  return out;
}

const recordOf = (D, d) => D?.runs?.[d.seq]?.[d.person]?.steps?.[d.i];
const sentOf = (D, seq) => Object.values((D.runs && D.runs[seq]) || {}).reduce((a, r) => a + Object.keys((r && r.steps) || {}).length, 0);

export async function runSequences({ db, messaging, now }) {
  if (!inWindow(now)) return { ok: true, note: "outside the send window (09:00 to 17:00): nothing sent" };
  const doc = await readDoc(db, KEY);
  if (!doc || !dueSteps(doc.value, now).length) return { ok: true, note: "0 steps due" };
  const on = now.toISOString(), at = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  let claimed = [];
  await updateDoc(db, KEY, (D) => {
    claimed = dueSteps(D, now);
    if (!claimed.length) return null;
    for (const d of claimed) {
      const s = D.list.find((x) => x.id === d.seq);
      const runs = (D.runs ||= {})[d.seq] ||= {};
      const r = runs[d.person] ||= { steps: {} };
      (r.steps ||= {})[d.i] = { ch: s.steps[d.i].ch, at, on, dry: true, by: "timer" };
    }
    for (const id of new Set(claimed.map((d) => d.seq))) { const s = D.list.find((x) => x.id === id); s.sent = sentOf(D, id); }
    return D;
  });
  const sent = [], failed = [];
  for (const d of claimed) {
    try {
      const D = (await readDoc(db, KEY)).value, s = D.list.find((x) => x.id === d.seq), step = s.steps[d.i];
      const answer = await messaging.send({ channel: await channelOf(messaging, step.ch), to: d.person, text: textOf(step) });
      if (answer.state === "sent") sent.push(d);
    } catch (e) {
      failed.push({ ...d, why: String(e?.message ?? e).split("\n")[0] });
    }
  }
  if (sent.length || failed.length) {
    await updateDoc(db, KEY, (D) => {
      for (const d of sent) { const r = recordOf(D, d); if (r && r.on === on) r.dry = false; }
      for (const d of failed) { const r = recordOf(D, d); if (r && r.on === on) delete D.runs[d.seq][d.person].steps[d.i]; }
      for (const id of new Set(failed.map((d) => d.seq))) { const s = D.list.find((x) => x.id === id); if (s) s.sent = sentOf(D, id); }
      return D;
    });
  }
  const dry = claimed.length - sent.length - failed.length;
  const note = `${claimed.length} step${claimed.length === 1 ? "" : "s"} due: ${dry} dry run, ${sent.length} sent` + (failed.length ? `; not sent: ${failed.map((d) => `${d.seq} step ${d.i + 1}: ${d.why}`).join("; ")}` : "");
  return { ok: failed.length === 0, note };
}
