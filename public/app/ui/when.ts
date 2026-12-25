/* An hour the way a person says it: "06:10" today, "yesterday 06:10", then the day alone. */
const DAY = { day: "numeric", month: "long" } as const;
/** "" for no hour, or one that cannot be read. */
export function when(v: string | null | undefined, now = new Date()): string {
  const d = new Date(v ?? Number.NaN);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
    yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return time;
  if (d.toDateString() === yesterday.toDateString()) return `yesterday ${time}`;
  return d.toLocaleDateString("en-GB", d.getFullYear() === now.getFullYear() ? DAY : { ...DAY, year: "numeric" });
}
