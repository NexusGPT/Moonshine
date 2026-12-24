/* What this computer finds in a job description as it is typed, with no AI and no call: fields by fixed words. It marks them in the text
   and guesses a title; it decides nothing. */
import type { Needs } from "../../../../src/screen-types.ts";
import type { NewNeedSearch } from "../../../../src/screen-types-answers.ts";
import { clients } from "./state.ts";
import { readSearchForm, same } from "./search.ts";

type Field = {
  id: string;
  label: string;
  icon: string;
  /** where the value goes */
  to: string;
  re?: RegExp;
  max?: number;
  /** values offered when the text has none (the sample) */
  add?: string[];
};
const NUM = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)";
const FIELDS: Field[] = [
  {
    id: "title",
    label: "Job title",
    icon: "briefcase",
    to: "Job titles",
    re: /\b((?:[a-z&]+ ){0,3}(?:managers?|engineers?|planners?|advisors?|controllers?|analysts?|directors?|buyers?))\b/gi,
    max: 1,
    add: ["Contract manager"]
  },
  { id: "client", label: "Client", icon: "building-2", to: "Matched in the CRM" },
  {
    id: "years",
    label: "Years of experience",
    icon: "clock",
    to: "Years of experience",
    re: new RegExp(`\\b((?:at least |minimum )?${NUM}\\+? (?:to ${NUM} )?years?(?: or more)?)`, "gi"),
    add: ["5+ years"]
  },
  {
    id: "ind",
    label: "Industry",
    icon: "factory",
    to: "Industries",
    re: /\b(infrastructure|energy|rail|grid|utilities|construction|civil works|payments|banking|finance|fintech|insurance|software|telecoms?|healthcare|retail|logistics)\b/gi,
    add: ["Infrastructure"]
  },
  {
    id: "key",
    label: "Keywords",
    icon: "text-search",
    to: "Keywords",
    re: /\b(contract management|claim management|procurement|tenders?|planning|primavera|fidic|safety|cost control|python|java|kotlin|sql|javascript|typescript|scala|spark|kafka|kubernetes|docker|terraform)\b/gi,
    add: ["contract management"]
  },
  {
    id: "deg",
    label: "Degree",
    icon: "graduation-cap",
    to: "Review in criteria",
    re: /\b(master|bachelor|doctorate|phd|degree|diploma)\b/gi,
    add: ["Master"]
  },
  {
    id: "loc",
    label: "Location",
    icon: "map-pin",
    to: "Locations",
    re: /\b(belgium|brussels|antwerp|ghent|bruges|leuven|mechelen|hasselt|kortrijk|namur|mons|charleroi|li[eè]ge|flanders|wallonia|luxembourg)\b/gi,
    add: ["Belgium", "Brussels"]
  },
  {
    id: "lang",
    label: "Languages",
    icon: "languages",
    to: "Spoken languages",
    re: /\b(french|dutch|english|german)\b/gi,
    add: ["French", "Dutch"]
  }
];
type Mark = { field: string; from: number; to: number; said: string };

const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const capital = (s: string) => s.replace(/^\w/, c => c.toUpperCase());

/** the fields found in a text, in its order; where two overlap the longer one stays */
export function marks(X: Needs, text: string): Mark[] {
  const names = [...new Set([...clients(X).map(c => c.name), ...X.crm.map(b => b.c)])].filter(Boolean),
    client = names.length ? new RegExp(`\\b(${names.map(plain).join("|")})\\b`, "g") : undefined,
    all = FIELDS.flatMap(f => {
      const re = f.id === "client" ? client : f.re;
      return (re ? [...text.matchAll(re)] : [])
        .slice(0, f.max)
        .map(m => ({ field: f.id, from: m.index, to: m.index + m[0].length, said: m[0].trim() }));
    }).sort((a, b) => a.from - b.from || b.to - a.to);
  let end = 0;
  return all.filter(m => {
    const free = m.from >= end;
    if (free) end = m.to;
    return free;
  });
}
/** every field with the values found, four at most */
export const found = (X: Needs, text: string) => {
  const all = marks(X, text);
  return FIELDS.map(f => ({
    ...f,
    values: [...new Set(all.filter(m => m.field === f.id).map(m => capital(m.said)))].slice(0, 4)
  }));
};
export const guessTitle = (X: Needs, text: string) => found(X, text).find(f => f.id === "title")?.values[0] ?? "";
export const labelOf = (id: string) => FIELDS.find(f => f.id === id)?.label ?? "";
export const wordsIn = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** the places, languages and keywords of a sentence as a search, each with its own words; null when it has none */
export function localSearch(text: string): NewNeedSearch | null {
  const of = (id: string) => {
    const re = FIELDS.find(f => f.id === id)?.re,
      said = re ? [...text.matchAll(re)].map(m => m[0].trim()) : [];
    return said.filter((w, i) => said.findIndex(x => same(x, w)) === i);
  };
  const s = readSearchForm({
    location: of("loc").map(w => ({ value: capital(w), from: w })),
    languages: of("lang").map(w => ({ value: capital(w), from: w })),
    keywords: of("key").map(w => ({ concept: capital(w), en: [w.toLowerCase()], from: w }))
  });
  return s.location.length + s.languages.length + s.keywords.length ? s : null;
}
