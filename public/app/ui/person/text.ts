/* How the facts of a person read: dates, lists, levels, sizes. No page and no request in here. */
import type { PcJob } from "./types.ts";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];
const LEVELS: { [level: string]: string } = {
  NATIVE_OR_BILINGUAL: "Native or bilingual",
  FULL_PROFESSIONAL: "Full professional",
  PROFESSIONAL_WORKING: "Professional working",
  LIMITED_WORKING: "Limited working",
  ELEMENTARY: "Elementary"
};

/** outside text, trimmed; anything that is not a text is "" */
export const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");
/** the sample's texts hold HTML entities */
export const decode = (s: unknown) =>
  String(s ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
/** a CRM text can hold HTML: its words with the lines kept. DOMParser runs no script and no handler. */
export function plainText(t: unknown) {
  if (t == null) return null;
  const x = String(t);
  if (!/[<&]/.test(x)) return x;
  const d = new DOMParser().parseFromString(
    x.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6])\s*>/gi, "\n"),
    "text/html"
  );
  return (d.body.textContent || "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const readDay = (v: unknown) => {
  const m = String(v ?? "").match(/^(\d{4})(?:-(\d{1,2}))?/),
    month = Number(m?.[2] ?? 0);
  return m ? { y: Number(m[1]), m: month <= 12 ? month : 0 } : null;
};
const sayDay = (d: { y: number; m: number }) => (d.m ? `${MONTHS[d.m - 1]} ${d.y}` : String(d.y));
/** "September 2015 to February 2022", "Since March 2022" */
export function between(from: unknown, to: unknown) {
  const a = readDay(from),
    b = readDay(to);
  if (a && b) return `${sayDay(a)} to ${sayDay(b)}`;
  return a ? `Since ${sayDay(a)}` : b ? `Until ${sayDay(b)}` : "";
}
/** the years of a job of the sample and of the search: "2015 to today · 11 years" */
export function span(from: number | string | null | undefined, to: number | string | null | undefined, now: number) {
  const a = Number(from) || 0,
    b = to === "now" ? now : Number(to) || 0;
  if (!a || !b) return String(a || b || "");
  const n = b - a;
  return `${a} to ${to === "now" ? "today" : b} · ${n < 1 ? "under 1 year" : `${n} ${n === 1 ? "year" : "years"}`}`;
}
/** the copy gives one value as itself, several as a list */
export const list = <T>(v: T | T[] | null | undefined): T[] => [v ?? []].flat().filter((x): x is T => !!x);
export function newest(jobs: PcJob[] | PcJob | null | undefined): PcJob[] {
  const rank = (x: PcJob) => {
    const d = readDay(x.from) || readDay(x.to);
    return d ? d.y * 100 + d.m : -1;
  };
  return list(jobs).sort((a, b) => rank(b) - rank(a));
}

export type Spoken = string | { name?: unknown; level?: unknown } | null;
/** "French · Native or bilingual" */
export const languages = (xs: Spoken[] | null | undefined) =>
  (xs ?? []).flatMap(x => {
    const l = typeof x === "string" ? { name: x, level: "" } : x,
      name = txt(l?.name),
      level = txt(l?.level);
    return name ? [[name, LEVELS[level] || level].filter(Boolean).join(" · ")] : [];
  });

export const size = (bytes: number | undefined) => {
  const n = Number(bytes) || 0;
  return n >= 1048576
    ? `${(Math.round(n / 104857.6) / 10).toLocaleString("en-GB")} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
};
export const shortDay = (d: unknown) => {
  const t = /^\d{4}-\d\d-\d\d/.test(String(d ?? "")) ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`) : null;
  return t && !Number.isNaN(+t)
    ? t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : "";
};
