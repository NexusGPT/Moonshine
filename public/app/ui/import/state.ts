/* The import of people from a file, as the window holds it: the file, what the server says it would add, where its columns go, and
   what came of the add and of its undo. Nothing is added before add() is pressed, and add() sends the number its button says: when it is not that
   number any more the server adds nobody and answers the new figures. window.tsx draws it. */
import type { ImportCheck, ImportColumn, ImportDone, ImportField } from "../../../../src/contracts/import.ts";
import { undoImport } from "./undo.ts";
import { decode, MAX_BYTES, TOO_BIG } from "./decode.ts";

const API = "/api/v3/import";
/** An add that takes longer shows its progress. */
const SLOW = 1000;

export type ImportState = {
  /** "file": the drop area; "check": the figures and the columns; "done": what was added */
  view: "file" | "check" | "done";
  /** the file's name, from the moment it is dropped */
  name: string;
  /** the file is read, before its first figures */
  reading: boolean;
  /** why the file was refused, in words */
  refused: string;
  check: ImportCheck | null;
  /** where each column goes, by its place in the file */
  to: (ImportField | null)[];
  /** the places drawn under "not imported": those that go nowhere when the file arrives, or when the list is folded */
  folded: Set<number>;
  /** the figures on screen are those of the columns as they were */
  asking: boolean;
  adding: boolean;
  slow: boolean;
  /** what stopped the last check or the last add, in words; retry: the check is asked again */
  problem: { words: string; retry: boolean } | null;
  /** what the import did, and its id for the undo */
  id: string;
  added: number;
  optOuts: number;
  undoing: boolean;
  /** what came of the undo, in words */
  undone: string;
};
const fresh = (): ImportState => ({
  view: "file",
  name: "",
  reading: false,
  refused: "",
  check: null,
  to: [],
  folded: new Set(),
  asking: false,
  adding: false,
  slow: false,
  problem: null,
  id: "",
  added: 0,
  optOuts: 0,
  undoing: false,
  undone: ""
});
export let S = fresh();
let text = "",
  draw = () => {},
  added = () => {};
/** the number of the last question: an answer to an earlier one, or of another file, is not listened to */
let asks = 0;

export function start(on: { draw: () => void; added: () => void }) {
  asks++;
  S = fresh();
  text = "";
  ({ draw, added } = on);
}
/** Closed: the text of the file is kept no longer. */
export const end = () => start({ draw: () => {}, added: () => {} });

const NAMES: ImportField[] = ["name", "firstName", "lastName"];
/** Whether a column holds the name: nobody can be added without one. */
export const named = () => S.to.some(field => field !== null && NAMES.includes(field));
/** A column that goes nowhere may be an opt-out: the person has to see it, or it is lost without a word. */
export const unsure = () => (S.check?.columns ?? []).some(c => c.aboutMail && !S.to[c.at]);
/** Everybody the file names is known: there is nothing to add. */
export const allHere = () => !!S.check && named() && !S.check.add && S.check.here.n > 0 && !unsure();
export const canAdd = () =>
  S.view === "check" && !!(S.check?.add || S.check?.optOuts) && named() && !S.asking && !S.adding && !S.problem?.retry;

type Answer<T> = { status: number; body: T | null; refused: string };
async function post<T>(path: string, body: object): Promise<Answer<T>> {
  try {
    const r = await fetch(`${API}${path}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      }),
      said = await r.json();
    /* only a refusal of the file itself has words made for the person */
    return { status: r.status, body: said, refused: said?.error?.field === "text" ? String(said.error.message) : "" };
  } catch {
    return { status: 0, body: null, refused: "" };
  }
}

const placesOf = (columns: ImportColumn[]) => {
  const to: (ImportField | null)[] = [];
  for (const c of columns) to[c.at] = c.to;
  return Array.from(to, field => field ?? null);
};
const outside = () => new Set((S.check?.columns ?? []).filter(c => !S.to[c.at]).map(c => c.at));

function refuse(words: string) {
  text = "";
  Object.assign(S, fresh(), { refused: words });
}
async function ask() {
  const mine = ++asks,
    first = !S.check;
  S.asking = true;
  S.problem = null;
  draw();
  const said = await post<ImportCheck>("/check", first ? { text } : { text, columns: S.to });
  if (mine !== asks) return;
  S.asking = S.reading = false;
  if (said.refused) refuse(said.refused);
  else if (said.status === 200 && said.body) {
    S.check = said.body;
    S.view = "check";
    if (first) {
      S.to = placesOf(said.body.columns);
      S.folded = outside();
    }
  } else if (first) refuse("This file was not checked. Drop it again.");
  else S.problem = { words: "The figures are not up to date: the app did not answer.", retry: true };
  draw();
}

/** A file was dropped or chosen; whatever was there before is forgotten. */
export async function take(file: File) {
  const mine = ++asks;
  Object.assign(S, fresh(), { name: file.name, reading: true });
  draw();
  const said = file.size > MAX_BYTES ? { refused: TOO_BIG } : await read(file);
  if (mine !== asks) return;
  if (said.refused !== undefined) {
    refuse(said.refused);
    return draw();
  }
  text = said.text;
  await ask();
}
async function read(file: File): Promise<ReturnType<typeof decode>> {
  try {
    return decode(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return { refused: "This file could not be read." };
  }
}
/** Back to the drop area. */
export function another() {
  asks++;
  text = "";
  Object.assign(S, fresh());
  draw();
}

/** A column goes elsewhere. One place takes one column: the last one chosen has it. */
export function send(at: number, field: ImportField | null) {
  if (S.adding || S.to[at] === field) return;
  S.to = S.to.map((was, i) => (i === at ? field : was === field ? null : was));
  void ask();
}
export const retry = () => void ask();
/** The list of the columns that are not imported was folded: those that go somewhere now stand with the others. */
export function folded() {
  S.folded = outside();
  draw();
}

export async function add() {
  if (!canAdd() || !S.check) return;
  const mine = ++asks,
    tell = added;
  S.adding = true;
  S.problem = null;
  draw();
  const waits = setTimeout(() => {
    if (mine !== asks) return;
    S.slow = true;
    draw();
  }, SLOW);
  const said = await post<ImportCheck & ImportDone>("", {
    text,
    columns: S.to,
    expect: S.check.add,
    file: S.name.slice(0, 255)
  });
  clearTimeout(waits);
  /* the people are there, even when the window was closed meanwhile */
  if (said.status === 200) tell();
  if (mine !== asks) return;
  S.adding = S.slow = false;
  if (said.status === 200 && said.body) {
    S.view = "done";
    S.id = said.body.id;
    S.added = said.body.added;
    S.optOuts = said.body.optOuts;
    text = "";
  } else if (said.status === 409 && said.body) {
    S.check = said.body;
    S.problem = {
      words: "Nothing was added: the figures changed since the check. These are the new ones.",
      retry: false
    };
  } else
    S.problem = {
      words: said.status ? "Nothing was added. Try again." : "The app did not answer. Try again.",
      retry: false
    };
  draw();
}

/** Takes back what was just added. When it fails, "Undo" stays. */
export async function undo() {
  if (S.view !== "done" || S.undoing || S.undone) return;
  const mine = ++asks;
  S.undoing = true;
  S.problem = null;
  draw();
  const end = await undoImport(S.id);
  if (mine !== asks) return;
  S.undoing = false;
  if ("said" in end) S.undone = end.said;
  else S.problem = { words: end.failed, retry: false };
  if ("over" in end && end.over) S.id = "";
  draw();
}
