/* The notes of a need, kept by its document (need-doc.ts). */
import type { Need } from "../../../../src/screen-types.ts";
import { O01NEEDDOC } from "../need-doc.ts";

export const docId = (n: Need) => O01NEEDDOC.documentId(n);
export const noteList = (n: Need) => O01NEEDDOC.notes(docId(n));
export const noteCount = (n: Need) => O01NEEDDOC.count(docId(n));
