/* A search of the firm's own database inside a need has two ways: "Best matches", ranked by the measured model (POST /api/v3/copy/match),
   and "Words", the text search of crm.ts. A search on availability goes by words. No paid call. */
import type { App, CrmLine, Need, Person, Search, SearchRec } from "../../../../src/screen-types.ts";
import { isClientId, isRequestId } from "../copy-ids.ts";
import { again, clock, data, shown, str } from "./base.ts";
import { put } from "./keep.ts";
import { peopleOf, readAll } from "./crm.ts";
import { endState } from "./run.ts";

type MatchLine = CrmLine & { rank?: number; hasCv?: boolean; reasons?: string[] };
type MatchAnswer = {
  available?: boolean;
  building?: boolean;
  retryAfterMs?: number;
  reason?: string;
  total?: number;
  indexed?: { people?: number; withCv?: number };
  people?: MatchLine[];
};
const PAGE = 50,
  WAIT_MAX = 30000;
/** the most a list of best matches can hold */
export const MOST = 500;
/** the reasons the model can give (server/app/match/model.ts CODES) as a recruiter reads them; a code with no phrase is not shown */
export const REASONS: { [code: string]: string } = {
  title_match: "Same job title words",
  skills_match: "Skills and experience match",
  same_company: "Proposed to this client",
  proposed_before: "Proposed for another need",
  action_recent: "In touch this year",
  employee: "The firm's consultant"
};
/** where the ask of a search stands, by its place in the list of searches */
export const ASKED = new Map<number | undefined, { k: "ask" | "building" | "fail" | "off"; msg?: string }>();

export const on = (K: App, S: SearchRec) => {
  const X = data(K);
  return X.real && S.src === "CRM" && !!X.open;
};
/** the search asks for people by their availability */
export const byFree = (S: SearchRec) => ["bench", "soon", "bench-soon"].includes(S.bkind ?? "") || !!S.bdays;
export const best = (K: App, S: SearchRec) => on(K, S) && S.omode === "best" && !byFree(S);

/** the fields kept with the search; one stored before they were, with its list, opens as Words */
export function load(S: SearchRec, it: Partial<Search>) {
  S.omode = it.omode === "best" || it.omode === "words" ? it.omode : Array.isArray(it.blines) ? "words" : "best";
  S.ocv = it.ocv === true;
  S.omatch = it.omatch && typeof it.omatch === "object" ? it.omatch : null;
  S.oidx = it.oidx && typeof it.oidx === "object" ? it.oidx : null;
  S.olines = S.omode === "best" && Array.isArray(it.blines) ? it.blines.slice() : null;
}
export const linesOf = (S: SearchRec) => S.blines || S.olines || [];

function body(K: App, S: SearchRec, except: string[]) {
  const n: Partial<Need> & { text?: string } = data(K).open || {},
    { boId, clientId } = n;
  return {
    title: (str(n.need) || "Need").slice(0, 300),
    text: (str(n.jobText) || str(n.text)).slice(0, 20000),
    /* the need holds no stored keyword answer: the contract asks for an empty object */
    spec: {},
    date: clock(),
    withCv: !!S.ocv,
    /* the bench is the firm's own consultants */
    kind: S.bkind === "bench" ? "consultant" : "candidate",
    limit: PAGE,
    ...(clientId != null && (/^\d+$/.test(String(clientId)) || isClientId(String(clientId)))
      ? { companyId: String(clientId) }
      : {}),
    ...(typeof boId === "string" && isRequestId(boId) ? { needId: boId } : {}),
    ...(except.length ? { exceptIds: except } : {})
  };
}
const lineOf = ({ rank: _rank, hasCv: _cv, reasons: _why, ...line }: MatchLine): CrmLine => line;

const ask = (sent: ReturnType<typeof body>): Promise<MatchAnswer | null> =>
  fetch("/api/v3/copy/match", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(sent)
  })
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null);

/** one ask, and its waits while the index is built; `more` brings the next ones, those on screen left out. A failure keeps the list */
export async function runBest(K: App, S: SearchRec, more = false) {
  const had = more ? linesOf(S) : [],
    except = had.map(l => l.id).filter(Boolean),
    draw = () => shown() && again(K),
    stands = (k: "ask" | "building" | "fail" | "off", msg?: string) => {
      ASKED.set(S.at, { k, msg });
      draw();
    };
  if (except.length >= MOST || ["ask", "building"].includes(ASKED.get(S.at)?.k ?? "")) return;
  const t0 = Date.now();
  stands("ask");
  let a = await ask(body(K, S, except));
  while (a?.available && a.building) {
    if (Date.now() - t0 >= WAIT_MAX) return stands("fail");
    stands("building");
    const wait = Math.min(Math.max(Number(a.retryAfterMs) || 2000, 250), 5000);
    await new Promise(ok => setTimeout(ok, wait));
    a = await ask(body(K, S, except));
  }
  if (a?.available === false) return stands("off", a.reason || "the CRM copy is off");
  if (!a || !Array.isArray(a.people)) return stands("fail");
  const seen = new Set(except),
    add = a.people.filter(p => p?.id && !seen.has(p.id)),
    total = Number(a.total);
  S.omatch = {
    ...(more ? S.omatch : {}),
    ...Object.fromEntries(
      add.map(p => [
        p.id,
        {
          r: typeof p.rank === "number" && Number.isInteger(p.rank) ? p.rank + except.length : null,
          k: Array.isArray(p.reasons) ? p.reasons.filter(c => typeof c === "string").slice(0, 3) : [],
          cv: p.hasCv === true
        }
      ])
    )
  };
  S.blines = [...had, ...add.map(lineOf)];
  /* the answer counts the people left after those it was told to leave out */
  S.btotal = Number.isFinite(total) ? total + except.length : S.blines.length;
  S.bpage = 1;
  S.oidx = Number.isFinite(Number(a.indexed?.people))
    ? {
        people: Number(a.indexed?.people),
        withCv: Number.isFinite(Number(a.indexed?.withCv)) ? Number(a.indexed?.withCv) : null
      }
    : null;
  S.last = clock();
  S.people = peopleOf(K, S.blines);
  S.found = S.people.length;
  S.pool = S.btotal;
  ASKED.delete(S.at);
  endState(S, "done");
  put(K, S, ["omode", "ocv", "omatch", "oidx", "blines", "btotal", "bpage", "last", "found", "state"]);
  readAll(K, S);
  draw();
}

/** the rank of a person among the best matches; one the answer did not rank goes last */
export const matchOf = (S: SearchRec, p: Person) => (p.bo && S.omatch?.[String(p.bo.id)]) || null;
export const rankOf = (S: SearchRec, p: Person) => matchOf(S, p)?.r ?? 1e9;
