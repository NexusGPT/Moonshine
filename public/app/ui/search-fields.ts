/* The fields of "Select manually" are written in data.ts with the values and suggestions of the sample agency's first search.
   Every installation starts them empty: a value left there would be sent to the people search, which can cost money. The
   suggestions stay with the sample agency, whose need they are about. */
import type { SearchField } from "../../../src/screen-types.ts";
import { APPBOOT } from "./store.ts";

/** The invented people search is the one in use: this is the sample agency. */
const searchesSample = () => {
  const search = APPBOOT?.app?.connectors?.["people-search"];
  return search?.sample === true && search.state === "ready";
};
export const emptyFields = (fields: SearchField[], sample = searchesSample()): SearchField[] =>
  fields.map(({ expr, pin, sug, ...field }) => ({
    ...field,
    inc: [],
    exc: [],
    range: null,
    ...(sample && sug ? { sug } : {})
  }));

/** Above a range, how many people each part of it holds. The shares are invented (data.ts), so only the pages' own sample mode
    draws them. */
export function rangeBars({ min = 0, max = 0, hist = [], unit, range }: SearchField, people: number): string {
  const step = (max - min) / hist.length,
    most = Math.max(...hist),
    all = hist.reduce((x, y) => x + y, 0),
    u = unit ? ` ${unit}` : "";
  const bar = (h: number, i: number) => {
    const from = min + i * step,
      on = range && from + step > range[0] && from < range[1];
    return `<i class="${on ? "on" : ""}" style="height:${Math.max(6, Math.round((h / most) * 100))}%" data-tip="${Math.round(from)} to ${Math.round(from + step)}${u}: ${Math.round((people * h) / all).toLocaleString("en-US")} people"></i>`;
  };
  return `<div class="o01rgh">${hist.map(bar).join("")}</div>`;
}
