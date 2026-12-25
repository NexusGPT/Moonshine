/* What stands for a company with no logo and a person with no photo: always the same for the same name, on every page.
   The colours are --hue of base.css, [data-hue]: eight taken from the paintings. */

/** the shapes, each in a 24 by 24 box and bold enough to read at 18 pixels */
export const SHAPES = [
  "M4 16a8 8 0 0 1 16 0z",
  "M5 19v-7a7 7 0 0 1 14 0v7h-4.5v-7a2.5 2.5 0 0 0-5 0v7z",
  "M5 19v-5h4.7V9.5h4.6V5H19v14z",
  "M15.5 4.2a8 8 0 1 0 4.3 11.6A7 7 0 0 1 15.5 4.2z",
  "M12 3.8 20.2 12 12 20.2 3.8 12z",
  "M3 18.5 9.5 6l4 7.2 2-3.2 5.5 8.5z",
  "M5 5h7v7a7 7 0 0 1-7-7zM19 19h-7v-7a7 7 0 0 1 7 7z",
  "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 4.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z",
  "M5 5h3.6v14H5zM10.2 9.5h3.6V19h-3.6zM15.4 13H19v6h-3.6z",
  "M5 19v-7a7 7 0 0 1 7-7h7v7a7 7 0 0 1-7 7z",
  "M5 5h14l-7 7 7 7H5l7-7z",
  "M3.5 19 9 5h4.2L7.7 19zM10.8 19l5.5-14h4.2L15 19z"
];
export const HUES = 8;
/** a shape stands in any of four ways: an arch on its side is another mark */
export const TURNS = 4;

/** FNV-1a over the name as a person reads it: capitals, accents and spaces around it change nothing */
function hash(name: string) {
  let h = 0x811c9dc5;
  for (const c of name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim())
    h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 0x01000193) >>> 0;
  /* short names differ in few letters: their bits are mixed once more, so that the marks do */
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  return (h ^ (h >>> 16)) >>> 0;
}
export const hueOf = (name: string | null | undefined) => hash(name ?? "") % HUES;
export const shapeOf = (name: string | null | undefined) => Math.floor(hash(name ?? "") / HUES) % SHAPES.length;

export const turnOf = (name: string | null | undefined) =>
  Math.floor(hash(name ?? "") / (HUES * SHAPES.length)) % TURNS;

/** the drawing of a company, for its tile */
export const markOf = (name: string | null | undefined) =>
  `<svg class="mk" viewBox="1 1 22 22" aria-hidden="true"><path fill="currentColor" transform="rotate(${turnOf(name) * 90} 12 12)" d="${SHAPES[shapeOf(name)]}"/></svg>`;
