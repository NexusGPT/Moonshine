/* The app's icons (_vendor/lucide.min.js; a build carries only the ones the screens name, vite.config.ts). */

/** "file-check-2" as the icon set names it: FileCheck2 */
const pascal = (name: string) => name.replace(/(?:^|-)(\w)/g, (_, c: string) => c.toUpperCase());

/** The shapes of an icon: [tag, attributes] each; none for a name the set does not have. */
export const partsOf = (name: string) => window.lucide?.icons?.[pascal(name)]?.[2] ?? [];

/** Each <i data-lucide="name"> that the HTML-string screens wrote becomes its drawing. */
export function drawIcons(root: ParentNode = document) {
  for (const i of root.querySelectorAll<HTMLElement>("i[data-lucide]")) {
    const name = i.dataset.lucide ?? "",
      parts = partsOf(name);
    if (!parts.length) continue;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const drawn = {
      width: "24",
      height: "24",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.75",
      "stroke-linecap": "round",
      "stroke-linejoin": "round"
    };
    for (const [k, v] of Object.entries(drawn)) svg.setAttribute(k, v);
    for (const { name: k, value } of i.attributes) svg.setAttribute(k, value);
    for (const [tag, attrs] of parts) {
      const part = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(attrs)) part.setAttribute(k, String(v));
      svg.append(part);
    }
    i.replaceWith(svg);
  }
}
