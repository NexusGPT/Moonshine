// One company name compared with another: folded before the comparison.
import { LEGAL_FORMS } from "../ranking/constants.ts";

/**
 * Folds a company name so that two spellings of one company compare equal.
 * In: any string. Out: lower case, accents removed, apostrophes removed (straight and curly),
 * every other non letter or digit a single space, legal forms (NV, SA, BV...) dropped from the end.
 * "L’Atelier Ferroviaire SA" and "L'Atelier Ferroviaire" both give "latelier ferroviaire".
 */
export const foldCompanyName = (name: string): string => {
  const words = String(name)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['‘’ʼ`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  while (words.length > 1 && LEGAL_FORMS.includes(words[words.length - 1])) words.pop();
  return words.join(" ");
};

/** @returns true when both names fold to the same non-empty text */
export const sameCompany = (a: string, b: string): boolean => {
  const fa = foldCompanyName(a);
  return fa.length > 0 && fa === foldCompanyName(b);
};
