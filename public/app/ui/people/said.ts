/* How the People page says a day, a count and a state of the CRM. */
import type { CopyEvent } from "./types.ts";

export const many = (n: number) => n.toLocaleString("en-GB");
const day = (t: Date) => t.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const read = (iso: string | null | undefined) => {
  const t = new Date(iso ?? Number.NaN);
  return Number.isNaN(+t) ? null : t;
};
/** when a consultant is free: "Free on 14 Jan", "Free since 2 Dec", or the words of the CRM */
export const freeOn = (a: string | null | undefined) => {
  const t = /^\d{4}-\d\d-\d\d/.test(a ?? "") ? read(a) : null;
  return t ? `${+t > Date.now() ? "Free on" : "Free since"} ${day(t)}` : (a ?? "");
};
/** what becomes of someone the CRM no longer lists; `held`: a need or a conversation holds them, so they are not erased */
export const leftSaid = ({ daysLeft: days }: { daysLeft?: number | null }, held: boolean) => {
  if (held) return "In a need or a conversation";
  if (days == null) return "";
  return days ? `${days} ${days === 1 ? "day" : "days"} left` : "Erased today";
};
export const stateTone = (state: string) =>
  /hired|mission/i.test(state) ? "good" : /not retained|sourced|declined/i.test(state) ? "mute" : "info";
export const initials = (name: string | null | undefined) =>
  String(name ?? "")
    .trim()
    .split(/\s+/)
    .map(w => w[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** a text cut where the found words stand: [text, found] */
export function cuts(text: string, words: string[]): [string, boolean][] {
  /* one letter for each letter: an accent must not move the places */
  const flat = [...text].map(c => c.normalize("NFD")[0].toLowerCase()).join(""),
    letters = [...text],
    hit = letters.map(() => false);
  if (flat.length !== letters.length) return [[text, false]];
  for (const w of words)
    for (let i = w ? flat.indexOf(w) : -1; i > -1; i = flat.indexOf(w, i + 1)) hit.fill(true, i, i + w.length);
  const out: [string, boolean][] = [];
  letters.forEach((c, i) => {
    const last = out[out.length - 1];
    if (last && last[1] === hit[i]) last[0] += c;
    else out.push([c, hit[i]]);
  });
  return out;
}

/** an event of the CRM's history: what it was, and how it ended */
export function eventSaid(h: CopyEvent): [string, string] {
  if (h.kind === "entered") return ["Entered the CRM", ""];
  if (h.kind === "proposal")
    return [
      `Proposed to ${[h.need?.title || "a need", h.need?.client?.name].filter(Boolean).join(", ")}`,
      [h.outcome?.label?.toLowerCase(), h.reason].filter(Boolean).join(": ")
    ];
  return [`${h.type?.label || "Action"}${h.by?.name ? ` with ${h.by.name}` : ""}`, ""];
}
