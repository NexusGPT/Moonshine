/* The protected parts of a person. No connector contract has a field for them, no connector keeps them, and
   no input of a search, a score or an AI step carries them: age, gender, origin, religion, health, family
   situation (and their usual field names). A key matches when its letters, lower case, equal one of these. */

export const PROTECTED = Object.freeze([
  "age",
  "ages",
  "gender",
  "sex",
  "birthdate",
  "dateofbirth",
  "birthday",
  "birthyear",
  "birthplace",
  "dob",
  "yearofbirth",
  "origin",
  "ethnicorigin",
  "ethnicity",
  "race",
  "nationality",
  "religion",
  "faith",
  "health",
  "disability",
  "medical",
  "familysituation",
  "maritalstatus",
  "children",
  "pregnancy"
]);
const SET = new Set(PROTECTED);
/** A parsed JSON list. @typedef {JsonNode[]} JsonList */
/** Any parsed JSON. @typedef {string | number | boolean | null | { [key: string]: JsonNode } | JsonList} JsonNode */

export const isProtectedKey = (/** @type {unknown} */ k) =>
  SET.has(
    String(k)
      .toLowerCase()
      .replace(/[^a-z]/g, "")
  );

/* A person's picture: no AI step takes one as an input. Not in PROTECTED, because a connector may carry a picture
   that is not a person's (the company-logos contract's "picture" is a logo); the AI step input formats are linted
   for it (lintJsonSchema with { pictures: true }). A key matches when its letters hold one of these words. */
export const PICTURE_WORDS = Object.freeze([
  "picture",
  "photo",
  "portrait",
  "headshot",
  "avatar",
  "selfie",
  "faceimage"
]);
export const isPictureKey = (/** @type {unknown} */ k) => {
  const s = String(k)
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  return PICTURE_WORDS.some(w => s.includes(w));
};

/** Every path of a value whose key is protected ("people.0.gender"). */
/** @param {unknown} value @param {string[]} [at] @returns {string[]} */
export function protectedPaths(value, at = []) {
  if (Array.isArray(value)) return value.flatMap((v, i) => protectedPaths(v, [...at, String(i)]));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => [
      ...(isProtectedKey(k) ? [[...at, k].join(".")] : []),
      ...protectedPaths(v, [...at, k])
    ]);
  }
  return [];
}
