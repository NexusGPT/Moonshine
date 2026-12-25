/* The import of people from a file: what the window sends and what the server answers (POST /api/v3/import/check and
   POST /api/v3/import). The screen takes the types only, with `import type`, so zod stays out of its script. */

import { z } from "zod";

/** What a column of a file can fill. */
export const FIELDS = [
  "firstName",
  "lastName",
  "name",
  "email",
  "linkedin",
  "title",
  "company",
  "town",
  "country",
  "phone",
  "skills",
  "noEmail"
] as const;
export type ImportField = (typeof FIELDS)[number];

/** The most columns a file has, and the most lines under its headings. */
export const MAX_COLUMNS = 500;
export const MAX_LINES = 20_000;
/** The most signs a file has: 5 MB of a file with no accent. */
export const MAX_SIGNS = 5 * 1024 * 1024;

const text = z.string({ error: "send the text of the file" });
/** Where each column goes, by its place in the file; null is "not imported". One field takes one column. */
const columns = z
  .array(z.enum(FIELDS).nullable(), { error: "columns says where each column goes, or null" })
  .max(MAX_COLUMNS)
  .refine(to => {
    const taken = to.filter(f => f !== null);
    return new Set(taken).size === taken.length;
  }, "two columns go to the same place");

/** With no columns, the server finds where each one goes. */
export const importCheckBody = z.strictObject({ text, columns: columns.optional() });
/** expect: how many people the button said; 0 when everybody is here and the file only tells opt-outs. */
export const importBody = z.strictObject({
  text,
  columns,
  expect: z.int().min(0),
  /** the file's name, for the line that offers the undo */
  file: z.string().trim().min(1).max(255)
});
/** The import to undo, by the id its add answered. */
export const undoBody = z.strictObject({ id: z.string().regex(/^[0-9a-f]{8}$/, "id is the one of an import") });

export type ImportColumn = {
  /** its place in the file, from 0 */
  at: number;
  /** its name in the file, "" when it has none */
  heading: string;
  /** its first value, "" when it holds none */
  sample: string;
  to: ImportField | null;
  /** a protected part of a person (a birth date, a gender): it cannot be imported, and its value is not shown */
  protected?: true;
  /** it goes nowhere, and says yes or no of each person under a heading that speaks of mail: it may be an opt-out */
  aboutMail?: true;
};
/** Why a line is not added: it names nobody, its cells do not hold, or an earlier line is the same person. */
export type Unread = "no-name" | "broken" | "twice";
/** What says that someone is already here. */
export type KnownBy = "email" | "linkedin" | "name";
/** Nothing was added yet: what the file would add. add, here.n and unread.n together are every line of the file. */
export type ImportCheck = {
  columns: ImportColumn[];
  add: number;
  /** first: 50 at most */
  here: { n: number; first: { name: string; by: KnownBy }[] };
  /** of those already here, who opted out of e-mail by this file and by nothing the app knew */
  optOuts: number;
  unread: { n: number; first: { line: number; why: Unread }[] };
};
/** Everybody was added. When the number is not the one expected, nobody is: the answer is 409 with the new ImportCheck. */
export type ImportDone = { id: string; added: number; optOuts: number };
/** GET /api/v3/import/last: the last import this person can still undo, or null. */
export type LastImport = ImportDone & { file: string };
/** stay: those in a need, a conversation or a sequence. left: the keys of the copy that the pages' own documents held and do not now. */
export type ImportUndone = { removed: number; stay: number; left: string[] };
