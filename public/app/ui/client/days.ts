/* The days of the CRM, read as written ("2026-12-02" is 2 December everywhere) and said against today. */
const read = (v: unknown) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ""));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
const today = () => new Date(new Date().setHours(0, 0, 0, 0));
/** how many days from today to a day; before today is below zero */
export const daysTo = (v: unknown) => {
  const d = read(v);
  return d ? Math.round((+d - +today()) / 864e5) : null;
};
/** "2 Dec", with the year when it is another one */
export const short = (v: unknown) => {
  const d = read(v);
  if (!d) return "";
  const year = d.getFullYear() === today().getFullYear() ? undefined : "numeric";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year });
};
/** "Mon 7 Dec, in 3 days" */
export const due = (v: unknown) => {
  const d = read(v),
    n = daysTo(v);
  if (!d || n == null) return "";
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  return `${day}, ${n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`}`;
};
/** "December 2026" of "2026-12" */
export const month = (v: string) =>
  read(`${v}-01`)?.toLocaleDateString("en-GB", { month: "long", year: "numeric" }) ?? v;
/** how long ago, by the number of days since */
export const agoDays = (n: number | null) =>
  n == null
    ? "Never"
    : n <= 0
      ? "Today"
      : n === 1
        ? "Yesterday"
        : n < 14
          ? `${n} days ago`
          : n < 70
            ? `${Math.floor(n / 7)} weeks ago`
            : `${Math.floor(n / 30)} months ago`;
