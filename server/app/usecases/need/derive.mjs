/* Pure derivations of the need screens (no I/O).
   - A need has no title column (docs/DATA-MAP.md row `need`). Its title is the first non-empty line of the
     client's text, then ", <client name>" when the need has a client: "Contract & Claim Manager, Hollisant".
   - A need has no limit column. The limit is read from the client's text: "Maximum two profiles per
     supplier" or "at most 2 profiles" gives "Two profiles at most"; no such phrase gives null.
   - stage counts: every stage of STAGES present, 0 when no pipeline_entry row holds it. */

import { STAGES } from "../../../../src/contracts/index.mjs";

export const TITLE_MAX_CHARS = 120;
const NUMBER_WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const LIMIT_RE =
  /\b(?:maximum(?:\s+of)?|at\s+most|max\.?|up\s+to)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:profiles?|candidates?|cvs?)\b/i;

/** @param {string | null | undefined} clientText @param {string | null | undefined} clientName */
export function titleOf(clientText, clientName) {
  const line =
    String(clientText ?? "")
      .split(/\r?\n/)
      .map(l => l.trim())
      .find(l => l !== "") ?? "";
  const head = line.length > TITLE_MAX_CHARS ? `${line.slice(0, TITLE_MAX_CHARS - 1).trimEnd()}…` : line;
  if (!clientName) return head;
  return head ? `${head}, ${clientName}` : clientName;
}

/** @param {string | null | undefined} clientText */
export function limitOf(clientText) {
  const m = LIMIT_RE.exec(String(clientText ?? ""));
  if (!m) return null;
  const raw = m[1].toLowerCase();
  const n = /^\d+$/.test(raw) ? Number(raw) : NUMBER_WORDS.indexOf(raw) + 1;
  if (n < 1) return null;
  const word = n <= NUMBER_WORDS.length ? NUMBER_WORDS[n - 1] : String(n);
  const cap = word[0].toUpperCase() + word.slice(1);
  return `${cap} ${n === 1 ? "profile" : "profiles"} at most`;
}

/** @param {{ [stage: string]: number } | null} raw */
export function stageCountsOf(raw) {
  const by = raw && typeof raw === "object" ? raw : {};
  return Object.fromEntries(STAGES.map(s => [s, Number(by[s] ?? 0)]));
}

export const clientRef = (
  /** @type {string | null} */ id,
  /** @type {string | null} */ name,
  /** @type {string | null | undefined} */ unit
) => (id && name ? { id, name, unit: unit ?? null } : null);

/** The columns of NEED_HEAD_COLUMNS (sql-fragments.mjs).
    @typedef {{ id: string, clientText: string, clientId: string | null, clientName: string | null, clientUnit: string | null,
      unit: string | null, ownerMemberId: string, ownerName: string | null, teamName: string | null, deadline: string | null,
      status: import("../../../../src/contracts/types.ts").Need["status"], decider: string | null, createdAt: string, sample: boolean }} NeedHeadRow */

/** The head of one need from the columns of NEED_HEAD_COLUMNS (sql-fragments.mjs). @param {NeedHeadRow} r */
export function needHeadOf(r) {
  return {
    id: r.id,
    title: titleOf(r.clientText, r.clientName),
    clientText: r.clientText,
    client: clientRef(r.clientId, r.clientName, r.clientUnit),
    unit: r.unit,
    owner: { id: r.ownerMemberId, name: r.ownerName ?? r.ownerMemberId },
    teamName: r.teamName ?? null,
    deadline: r.deadline,
    limit: limitOf(r.clientText),
    status: r.status,
    decider: r.decider,
    createdAt: r.createdAt,
    sample: r.sample
  };
}
