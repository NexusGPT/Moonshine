/* The lists of the screens (public/app/ui/lists.ts), read once: { ind: [{ v, g, path }], loc: [{ v, g, k }], ... }. */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { SECTIONS } from "../../../../server/connectors/contracts/people-search.ts";

const LISTS_FILE = fileURLToPath(new URL("../../../../public/app/ui/lists.ts", import.meta.url));
export type Entry = { v: string; g?: string; k?: string; path?: string };
let lists: Record<string, Entry[]> | null = null;
export function listsOf() {
  if (!lists) {
    const ctx: { window: { O01LISTS?: Record<string, { values?: Entry[] }> } } = { window: {} };
    vm.runInNewContext(readFileSync(LISTS_FILE, "utf8"), ctx, { filename: LISTS_FILE });
    lists = Object.fromEntries(SECTIONS.map(s => [s, ctx.window.O01LISTS?.[s]?.values ?? []]));
  }
  return lists;
}
