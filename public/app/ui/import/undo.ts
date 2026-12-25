/* The undo of an import, for its window and for the line above People: the press, what came of it in words, and the people this page
   held of it. The server decides who goes (server/app/usecases/import/undo.ts). */
import type { ImportUndone, LastImport } from "../../../../src/contracts/import.ts";
import { APP } from "../../_kit/app.ts";
import { O01COPY } from "../copy.ts";
import { letGo } from "../people/copy.ts";
import { AppStore } from "../store.ts";
import { plural } from "../words.ts";

/** What is typed here and not saved yet is waited for this long: somebody may just have been put in a need. */
const SAVED = 8000;
export const people = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "person" : "people"}`;

/** "240 people added", or what a file that adds nobody did. */
export const addedSaid = ({ added, optOuts }: Pick<LastImport, "added" | "optOuts">) =>
  added || !optOuts ? `${people(added)} added` : `${people(optOuts)} marked No e-mail`;
export function undoneSaid({ removed, stay }: Pick<ImportUndone, "removed" | "stay">) {
  if (!removed && !stay) return "The import was undone.";
  const gone = removed ? `${people(removed)} removed.` : "Nobody was removed.";
  return stay ? `${gone} ${plural(stay, "stays", "stay")}: they are in a need or a conversation.` : gone;
}

const saved = () =>
  new Promise<boolean>(end => {
    const late = setTimeout(end, SAVED, false);
    void AppStore.flush().then(() => {
      clearTimeout(late);
      end(true);
    });
  });

/** Undoes it. `failed` is what stopped it, in words; `over`: it cannot be undone any more, so nothing is to press again. */
export async function undoImport(id: string): Promise<{ said: string } | { failed: string; over: boolean }> {
  let undone: ImportUndone;
  const NOT = { failed: "The import was not undone. Try again.", over: false };
  try {
    if (!(await saved())) return NOT;
    const r = await fetch("/api/v3/import/undo", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id })
    });
    if (r.status === 404 || r.status === 403) return { failed: "This import can no longer be undone.", over: true };
    if (!r.ok) return NOT;
    undone = await r.json();
  } catch {
    return NOT;
  }
  letGo(APP, new Set(undone.left));
  changed();
  return { said: undoneSaid(undone) };
}
/** People came or went: the figures and the table of People were read before. */
export function changed() {
  O01COPY.forget();
  document.dispatchEvent(new CustomEvent("app:imported"));
}
