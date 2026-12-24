/* The files a table makes: a CSV that is downloaded, and a PDF through the print view of the browser. */
import type { App } from "../../../../src/screen-types.ts";
import type { Model } from "./model.ts";
import { csvOf } from "./rules.ts";

const day = () => {
  const d = new Date();
  return {
    file: [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"),
    words: d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
  };
};
const people = <R>(T: Model<R>, n: number) => `${n} ${T.spec.noun[n === 1 ? 0 : 1]}`;

export async function saveCsv<R>(K: App, T: Model<R>, which: "view" | "ticked") {
  const { head, lines } = await T.sheet(which),
    name = `${T.spec.file}-${day().file}.csv`,
    a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csvOf([head, ...lines])], { type: "text/csv" }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  K.toast(`${name}: ${people(T, lines.length)}, ${head.length} columns`);
}

const PRINT = `body{font:11px Inter,system-ui,sans-serif;margin:24px;color:#111827}h1{font-size:16px;margin:0 0 4px}small{color:#6b7280}table{border-collapse:collapse;width:100%;margin-top:12px}th,td{border-bottom:1px solid #e5e7eb;padding:4px 6px;text-align:left;vertical-align:top}th{font-weight:600;background:#f9fafb}`;

export async function printPdf<R>(K: App, T: Model<R>) {
  const { head, lines } = await T.sheet("view"),
    cells = (tag: string, vs: unknown[]) =>
      `<tr>${vs.map(v => `<${tag}>${K.esc(Array.isArray(v) ? v.join(", ") : String(v ?? ""))}</${tag}>`).join("")}</tr>`,
    f = document.createElement("iframe");
  f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${K.esc(T.spec.title)}</title><style>${PRINT}</style></head><body><h1>${K.esc(T.spec.title)}</h1><small>${people(T, lines.length)}, ${day().words}</small><table>${cells("th", head)}${lines.map(l => cells("td", l)).join("")}</table></body></html>`;
  f.onload = () => {
    f.contentWindow?.focus();
    f.contentWindow?.print();
    setTimeout(() => f.remove(), 60000);
  };
  document.body.appendChild(f);
  K.toast(`PDF of ${people(T, lines.length)}: choose Save as PDF in the print view`);
}
