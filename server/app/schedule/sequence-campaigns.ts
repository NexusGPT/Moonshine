/* Sequences as campaigns: when the messaging connector of the settings runs campaigns of steps itself (its startCampaign,
   addPeople, setCampaignStatus and the rest: server/connectors/contracts/messaging.ts), the sequences job sends no step
   (sequences.ts runSequences hands each run over here) and keeps each sequence's campaign as it should be instead.

   Level-triggered: each run reads what the service holds (the campaign's status, every person of it, and the campaigns that
   keep a sequence's id in their metadata) and puts it right; the run records are a display of it, never a source of what is
   safe. For each sequence with (or that may have) a campaign:
     1. first, for every sequence before any other work: the status wanted now. Active only while real sending is on, the
        sequence runs, no hold applies to it (a step a campaign cannot take: an e-mail, a paid message, an invitation with a
        note or not first, a sample letter; "Ask me before each send"; no owner, an owner not a member or with no own LinkedIn
        account connected;
        its need not found or closed) and its campaign is bound to its owner's account now; stopped for a sequence no longer
        in the list (a stop is final, and an archived sequence can be restored); else paused. A campaign of the sequence other than its own is stopped. A pause and a stop
        always go: they only send less.
     2. then its people, from the service's list (every page, compared by LinkedIn handle): each one active there who is no
        longer wanted (not enrolled, stopped on the page, not one person, refused by the rules of contact on their profile
        link; a handle any enrolled record of which is not wanted is not wanted: a stop wins) is taken out, and taken out
        again on the records read afresh right before a resume or an add, before it; a list that cannot be read, or a taking out that fails, keeps the campaign paused. Only while
        it may run, the client (the need's, by the ids of its request in the copy of the CRM, else the one it names), the role
        and the campaign are made once (each ask written first with its key, the hash of its Moonshine object and what is
        asked, and the campaign tagged with its sequence), a paused campaign is resumed, and each person wanted who is not in
        it at all joins with the values of the steps' {variables}; one who ended in it (finished, replied, said no, taken
        out) never joins again. A person stays out, held with why, who was reached by this sequence through the own setup,
        contacted by another sequence in 90 days, or lacks a value. One the campaign did not take is held with its own reason
        (SKIPPED): one who said no is stopped for good; a refusal that can change by itself is asked again a day later; any
        other waits until the sequence or the person's values change.
   Right before a campaign starts, resumes or takes people, the sequence, its need and its owner's account are read again.
   The campaign's record, runs[<sequence>][CAMPAIGN] (the server's own: a page never writes runs, routes/v3/state.ts, and
   CAMPAIGN is no person id), keeps its id, its status at the service, the owner and account it was asked from, the
   connector that made it (by), any ask pending, and held: why it does not send while its sequence runs, a refusal of the
   service included (the Sequences screen shows it on the sequence); taken away once it goes. The people already in a campaign that does not send are held with the same why.
   A campaign keeps this installation's id (INSTALL_KEY) in its metadata, and only campaigns that keep it are ever found,
   adopted, paused or stopped: another installation's, or another tool's, on the same key are left alone.
   Only ids the state route keeps (safeKey) are read or written. */

import type { Queryable, Rows } from "../db/database.ts";
import type { MessagingInput } from "../../connectors/contracts/messaging.ts";
import { roleCriteria } from "./role-criteria.ts";
import type { PlanCtx, Owner, SequenceMessaging } from "./sequences.ts";
import type {
  CampaignRecord,
  JobNeed,
  JobPerson,
  PersonRun,
  Sequence,
  SequencesDoc,
  SequenceRuns,
  Why
} from "./stored-docs.ts";
/** A step of a campaign. */
export type CampaignStep =
  | { type: "invitation"; text?: undefined }
  | { type: "message"; text: string; delayHours: number };
const clockIn = (timeZone: string, at: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(at));
/** Why a whole sequence waits. */
export type Waits = { why: Why; steps?: undefined; owner?: undefined; account?: undefined; need?: undefined };
/** What a campaign goes with. */
export type Goes = { why?: undefined; steps: CampaignStep[]; owner: Owner; account: string; need: JobNeed };
/** The connector as this job uses it: one that runs campaigns. */
export type CampaignConnector = SequenceMessaging & Required<Pick<SequenceMessaging, "startCampaign">>;
export type CampaignStatus = MessagingInput<"setCampaignStatus">["status"];
/** The fields of a record to write, null to take one away. */
export type Fields = { [field: string]: unknown };
/** A person wanted in a campaign, and the address they join at. */
export type Wanted = { id: string; p: JobPerson; to: string };
/** What settle found of a sequence's campaign, and what it must be now. */
export type Settled = {
  s: Sequence | null;
  rec: CampaignRecord;
  runs: SequenceRuns;
  want: CampaignStatus;
  h: Waits | (Omit<Goes, "why"> & { why?: Why | null }) | null;
  status: string | null | undefined;
  /** the people about to join, once fill knows them */
  going?: Wanted[];
};
import { createHash, randomUUID } from "node:crypto";
import { faultOf } from "../db/database.ts";
import { codeOf } from "../../connectors/errors.ts";
import { readDoc, updateDoc, JOB_WRITER } from "./docs.ts";
import { contactRules } from "../routes/v3/similar.ts";
import { safeKey, SENDS } from "../routes/v3/state.ts";
import { handleOf, handleOfValue } from "../found/identity.ts";
import { minutesIn } from "../usecases/campaigns/clock.ts";
import { loadSettings } from "../../settings/load.ts";
import {
  KEY,
  LIMITS,
  REMOVED,
  inner,
  str,
  ruleOn,
  needOf,
  peopleOf,
  ownersOf,
  sectorOf,
  addressOf,
  valuesOf,
  ruleOf,
  contactedElsewhere,
  ELSEWHERE
} from "./sequences.ts";
import { isSampleText } from "../usecases/outreach/sample-text.ts";

export const CAMPAIGN = "@campaign";
/* this installation's own id, made once on the server: every campaign it makes keeps it in its metadata, and it never touches
   a campaign that does not (another installation, or another tool, on the same key) */
export const INSTALL_KEY = "@server/install";
export const MESSAGES_MAX = 10;
const DAYS: ("mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun")[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun"
];
const NOT_TAKEN: { [step: string]: string } = { out: "an e-mail", inm: "a paid message" };
const OFF = "real sending is off: the campaign starts once it is on";
const DAY_MS = 864e5;
const GONE =
  "its campaign belongs to a messaging key used before, which can still send it: put that key back on Connections, or start a new sequence";
/** Said of a campaign the service did not take a change of. */
export const UNSURE = "its campaign could not be changed and may still be sending";
const STOPPED = "its campaign was stopped: start a new sequence";
const SAID_NO = "said no";
/* why the campaign did not take a person (addPeople's skipped reason, the contract's words: docs/connectors/messaging.md):
   its own plain words; stop: they said no, so they are stopped and never asked again; again: it can change by itself, so they
   are asked again a day later. Any other reason waits until the sequence or the person changes (the run keeps it on their
   record as refused, with what it was asked from). A reason not named here is asked again a day later, with its words. */
const SKIPPED: { [reason: string]: { stop?: string; why?: Why; again?: boolean } } = {
  "said-no": { stop: SAID_NO },
  "in-another-campaign": { why: "in another campaign of the team: asked again once a day", again: true },
  "missing-values": { why: "the campaign found a value of the steps' {variables} empty for them" },
  "text-refused": { why: "the campaign refused the text filled in for them: change the sequence's words" },
  "not-a-profile": { why: "the campaign could not read their profile link" },
  "already-in": { why: "the campaign says they are in it already" }
};
const CLIENT_SQL = `select c.name from crm_opportunity o join crm_company c on c.crm_id = o.company_id and c.removed_at is null
  where o.crm_id = $1 and o.removed_at is null`;
const LOG = "[app:schedule] sequences as campaigns:";

/** The campaign's steps from the sequence's: { steps }, or { why } a campaign cannot take them. */
export function stepsOf(
  s: Pick<Sequence, "steps">
): { steps: CampaignStep[]; why?: undefined } | { why: Why; steps?: undefined } {
  const steps: CampaignStep[] = [];
  for (const [i, x] of (Array.isArray(s.steps) ? s.steps : []).entries()) {
    const delayHours = Math.max(0, Math.round((Number(x?.d) || 0) * 24));
    if (x?.ch === "inv") {
      if (i > 0) return { why: "an invitation goes only as the first step of a campaign" };
      if (str(x.b)) return { why: "an invitation with a note cannot go in a campaign: remove its note" };
      steps.push({ type: "invitation" });
    } else if (x?.ch === "msg" && isSampleText(x.b))
      return { why: `step ${i + 1} holds a sample text: write your own` };
    else if (x?.ch === "msg" && str(x.b)) steps.push({ type: "message", text: str(x.b), delayHours });
    else
      return {
        why:
          x?.ch === "msg"
            ? `step ${i + 1} has no text`
            : `${NOT_TAKEN[x?.ch] ?? "this kind of step"} cannot go in a campaign: remove step ${i + 1}`
      };
  }
  const n = steps.filter(x => x.type === "message").length;
  /* a message reaches only people already connected: the rest would fail at the service */
  if (steps.length && steps[0].type !== "invitation")
    return {
      why: "a campaign starts with an invitation, as a message reaches only people already connected: duplicate this sequence, and its copy starts with one"
    };
  return !n
    ? { why: "a campaign needs at least one message" }
    : n > MESSAGES_MAX
      ? { why: `a campaign takes at most ${MESSAGES_MAX} messages` }
      : { steps };
}

/** The need's client: by the ids of its request in the copy of the CRM, else the one the need names; "" when none. */
async function clientOf(db: Queryable, need: JobNeed) {
  const id = /^opportunity:(.+)$/.exec(str(need?.boId))?.[1];
  if (id) {
    try {
      const { rows }: Rows<{ name: string | null }> = await db.query(CLIENT_SQL, [id]);
      if (rows.length === 1 && str(rows[0].name)) return str(rows[0].name);
    } catch (e) {
      if (faultOf(e).pgCode !== "42P01" && faultOf(e).code !== "42P01") throw e;
    }
  }
  return str(need?.client);
}

/** Why the whole sequence waits, or null; with the owner's account and the need when it goes. */
function holdOf(s: Sequence, ctx: Pick<PlanCtx, "needs" | "owners">): Waits | Goes {
  if (ruleOn(s, 3)) return { why: 'a campaign sends without asking: turn off "Ask me before each send"' };
  const st = stepsOf(s);
  if (st.why) return st;
  if (s.owner == null) return { why: "edit and save this sequence to send it from your own account" };
  const owner = ctx.owners.get(String(s.owner));
  if (!owner) return { why: "its owner is not a member of the team" };
  const line = owner.accounts.find(
    a => a.product === "LinkedIn" && a.state === "connected" && a.messagingAccountId && !a.sample
  );
  if (!line?.messagingAccountId) return { why: "the owner's own LinkedIn account is not connected" };
  const n = needOf(s, ctx.needs);
  if (n.why) return n;
  if (!n.need) return { why: "a campaign is for one need: link the sequence to its need" };
  return { steps: st.steps, owner, account: line.messagingAccountId, need: n.need };
}

/* an own property of an object of the document, never one it answers to through its prototype */
const own: <O extends object, K extends keyof O>(o: O | null | undefined, k: K) => O[K] | undefined = (o, k) =>
  o && typeof o === "object" && Object.hasOwn(o, k) ? o[k] : undefined;
/** The campaign was started from another account than the owner's own one now: the sequence waits, saying what happened. */
const rebound: (rec: CampaignRecord, s: Sequence, h: Goes) => Why | null = (rec, s, h) => {
  if (!rec.campaign) return null;
  const from = rec.ownerName || "another member",
    who = str(h.owner?.name).split(/\s+/)[0] || "a teammate";
  if (rec.owner !== String(s.owner))
    return `${who} changed or started this sequence, but its campaign can only send from ${from}'s LinkedIn, the account it started from: ${from} can take it back by pausing it and starting it again, or start a new sequence to send from ${who}'s`;
  return rec.account !== h.account
    ? `${from}'s LinkedIn is signed in as another account than the one its campaign started from, and a campaign keeps its account: start a new sequence`
    : null;
};
/** A key of one Moonshine object and what is asked of it: the same object asking the same thing again, the same key. */
const keyOf = (...parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
/* what a campaign was planned from: who sends and what it sends (SENDS), and the name it is started with (its label at the
   service, which no person written to reads); a sequence changed since is read again at the next run */
const madeFrom = (s: { [field: string]: unknown } | null | undefined) =>
  JSON.stringify([s?.owner, s?.name, ...SENDS.map(k => s?.[k])]);
/* a step of this sequence that reached the person for real through the own setup (a campaign's own steps are by "campaign") */
const reachedBy = (r: PersonRun | undefined) =>
  Object.values(own(r, "steps") ?? {}).some(x => x && x.dry === false && !x.failed && x.by !== "campaign");

/** This installation's id: made once, kept in app_state, never taken from a page. With none it throws: a search for campaigns
    without it would answer other installations' campaigns too. */
async function installOf(db: Queryable) {
  const kept = (await readDoc(db, INSTALL_KEY))?.value?.id;
  if (typeof kept === "string" && kept) return kept;
  await db.query(
    "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3) on conflict (key) do nothing",
    [INSTALL_KEY, JSON.stringify({ id: randomUUID() }), JOB_WRITER]
  );
  const made = (await readDoc(db, INSTALL_KEY))?.value?.id;
  if (typeof made !== "string" || !made) throw new Error(`${INSTALL_KEY} holds no id: no campaign is touched`);
  return made;
}

/**
 * One version-checked write of one sequence's records, now: recs is a Map of a person id (or CAMPAIGN) to its fields; a
 * field null is taken away. Only ids the state route keeps are written.
 */
export async function save(db: Queryable, seq: string, recs: Map<string, Fields>) {
  if (!safeKey(seq) || !recs.size) return;
  await updateDoc(db, KEY, V => {
    const D = inner(V),
      runs = own(D, "runs") ?? (D.runs = {}),
      bySeq: { [person: string]: Fields } = own(runs, seq) ?? (runs[seq] = {});
    for (const [person, v] of recs) {
      if (person !== CAMPAIGN && !safeKey(person)) continue;
      const r = own(bySeq, person) ?? (bySeq[person] = person === CAMPAIGN ? {} : { steps: {} });
      for (const [k, x] of Object.entries(v)) {
        if (x === null) delete r[k];
        else r[k] = x;
      }
    }
    return V;
  });
}
const one = (person: string, v: Fields) => new Map([[person, v]]);

/**
 * The sequence, its need and its owner's account read again, right before a call that starts, fills or resumes sending:
 * { D, s, h } when it still goes as planned (from, account), else { why }.
 */
async function freshOf(
  db: Queryable,
  seq: string,
  plan: { from: string; account: string }
): Promise<{ why: Why } | { D: SequencesDoc; s: Sequence; h: Goes; why?: undefined }> {
  const D = inner((await readDoc(db, KEY))?.value),
    s = (Array.isArray(D?.list) ? D.list : []).find(x => x && x.id === seq);
  if (!D || !s || s.state !== "active" || madeFrom(s) !== plan.from)
    return { why: "the sequence changed: it is read again at the next run" };
  const needs = inner((await readDoc(db, "x.needs"))?.value);
  const h = holdOf(s, { needs: Array.isArray(needs) ? needs : [], owners: await ownersOf(db, D, [{ seq }]) });
  if (h.why) return h;
  return h.account !== plan.account
    ? { why: "the owner's own LinkedIn account changed: it is read again at the next run" }
    : { D, s, h };
}

/**
 * A person's place in a campaign shown on their run record (the screen's line): each step that went done, by the campaign and
 * not a dry run; replied stops them as replied; a no as said no, for good; an end for another reason stops them with its words. zone: the time zone of the settings' sending_hours, the clock of a record's "HH:MM".
 */
export function applyMove(
  s: Pick<Sequence, "steps">,
  r: Partial<PersonRun>,
  zone: string,
  {
    at,
    done,
    state,
    reason,
    accepted = false,
    guessed = false
  }: { at: string; done: number; state: string; reason: string | null; accepted?: boolean; guessed?: boolean }
) {
  const steps = own(r, "steps") ?? (r.steps = {}),
    m = minutesIn(new Date(at), zone),
    pad = (v: number) => String(v).padStart(2, "0");
  for (let i = 0; i < Math.min(done, Array.isArray(s?.steps) ? s.steps.length : 0); i++) {
    /* guessed: a time the people list gives (when the person joined), not the send's own; an event's real send time replaces it,
       and a guess never replaces a known time */
    const was = own(steps, i);
    if (was?.dry !== false || (was.guessed === true && !guessed))
      steps[i] = {
        ch: s.steps[i]?.ch,
        at: `${pad(Math.floor(m / 60))}:${pad(m % 60)}`,
        on: at,
        by: "campaign",
        dry: false,
        ...(guessed ? { guessed: true } : {})
      };
  }
  if (accepted) r.accepted = true;
  /* a no is never written over: the person is not written to again */
  if (r.stopped === SAID_NO || reason === SAID_NO) r.stopped = SAID_NO;
  else if (state === "replied") r.stopped = "replied";
  else if (state === "ended" && !r.stopped) r.stopped = reason || "ended in the campaign";
  delete r.held;
}

/* Each run is level-triggered: it reads what the service holds now and puts it right, and never trusts what an earlier run
   asked of it. cleanup: a messaging connector the settings no longer name (runSequences): its campaigns are paused only. */
export async function runCampaigns({
  db,
  messaging,
  now,
  name = null,
  cleanup = false,
  hours = loadSettings().sending_hours
}: {
  db: Queryable;
  messaging: CampaignConnector;
  now: Date;
  name?: string | null;
  cleanup?: boolean;
  hours?: import("./when.ts").Hours;
}): Promise<{ ok: boolean; note: string }> {
  const D0 = inner((await readDoc(db, KEY))?.value);
  const listed = new Map(
    (Array.isArray(D0?.list) ? D0.list : []).filter(s => s && safeKey(String(s.id))).map(s => [String(s.id), s])
  );
  const live = !cleanup && typeof messaging.live === "function" && (await messaging.live({}))?.live === true;
  const failed: string[] = [],
    n = { started: 0, joined: 0, held: 0, moved: 0, out: 0 },
    limited: Set<string> = new Set(),
    rests: Map<string, Why | null> = new Map();
  /* the campaigns the service holds that this installation made, by the sequence each keeps in its metadata */
  const install = await installOf(db),
    tagged: Map<string, { id: string; status: string; metadata: { [name: string]: string } }[]> = new Map();
  try {
    for (const c of typeof messaging.findCampaigns === "function"
      ? (await messaging.findCampaigns({ metadata: { install } })).campaigns
      : []) {
      const seq = c.metadata?.sequence;
      if (safeKey(seq ?? "")) tagged.set(seq, [...(tagged.get(seq) ?? []), c]);
    }
  } catch (e) {
    failed.push(`the campaigns could not be listed: ${String(e instanceof Error ? e.message : e).split("\n")[0]}`);
  }
  const recorded = Object.keys(own(D0, "runs") ?? {}).filter(k => safeKey(k) && own(own(own(D0, "runs"), k), CAMPAIGN));
  const seqs = [...new Set([...(cleanup ? [] : listed.keys()), ...recorded, ...tagged.keys()])];
  if (!seqs.length)
    return { ok: failed.length === 0, note: failed.length ? `failed: ${failed.join("; ")}` : "no sequence" };
  const needs = inner((await readDoc(db, "x.needs"))?.value);
  const ctx = {
    needs: Array.isArray(needs) ? needs : [],
    owners: D0
      ? await ownersOf(
          db,
          D0,
          [...listed.keys()].map(seq => ({ seq }))
        )
      : new Map(),
    people: await peopleOf(db)
  };
  const rules = await contactRules(db, now);
  const team = inner((await readDoc(db, "x.team"))?.value)?.rules?.lim ?? {},
    lim = (k: keyof typeof LIMITS) => (Number.isInteger(team[k]) && team[k] >= 0 ? team[k] : LIMITS[k]);
  const why = (e: unknown) => String(e instanceof Error ? e.message : e).split("\n")[0];
  /* 1. safety first, every sequence before any other work: each campaign goes to the status wanted now */
  const plans: Map<string, Settled> = new Map();
  for (const seq of seqs) {
    try {
      plans.set(seq, await settle(seq));
    } catch (e) {
      failed.push(`${seq}: ${why(e)}`);
      const fields: Fields | null = cleanup
        ? {
            unsafe: true,
            held: `its campaign at the earlier messaging connection may still be sending: give that connection its key on Connections (${why(e)})`
          }
        : listed.has(seq)
          ? {
              held: `${UNSURE}: ${why(e)}. It is tried again by itself`
            }
          : null;
      if (fields) await save(db, seq, one(CAMPAIGN, fields)).catch(() => {});
    }
  }
  /* 2. then who is in each campaign, and what starts */
  if (!cleanup)
    for (const [seq, plan] of plans) {
      try {
        await fill(seq, plan);
      } catch (e) {
        failed.push(`${seq}: ${why(e)}`);
        /* a campaign that runs goes on for the people in it: only those who could not join wait */
        const runs = plan.rec.campaign && plan.status === "active",
          held = `${runs ? "they could not join the campaign" : "the campaign could not go"}: ${why(e)}. It is tried again by itself`;
        await save(
          db,
          seq,
          runs ? new Map((plan.going ?? []).map(w => [w.id, { held }])) : one(CAMPAIGN, { held })
        ).catch(() => {});
      }
    }
  return {
    ok: failed.length === 0,
    note: `${n.started} campaigns started, ${n.joined} people joined, ${n.out} taken out, ${n.moved} paused, resumed or stopped, ${n.held} held${live || cleanup ? "" : " (real sending is off)"}${failed.length ? `; failed: ${failed.join("; ")}` : ""}`
  };

  /**
   * The people wanted in a sequence's campaign on these records, by handle: enrolled, not stopped, one person with a profile
   * link whose handle is theirs, allowed by the rules of contact on that link. A handle that any enrolled record (whatever its
   * person id) is not wanted at is not wanted, whatever another record says: a stop wins.
   */
  async function wantedOf(
    seq: string,
    D: SequencesDoc | null | undefined,
    hold: (id: string, x: Why) => void = () => {}
  ) {
    const runs = own(own(D, "runs"), seq) ?? {},
      list = own(D?.enrolled, seq),
      wanted: Map<string | null, Wanted> = new Map(),
      refused: Map<string | null, Why> = new Map(),
      blocked: Set<string> = new Set();
    for (const id of (Array.isArray(list) ? list : []).map(String).filter(safeKey)) {
      const p = ctx.people.get(id),
        r = own(runs, id),
        to = p && !p.twice ? addressOf(p, "network") : null,
        k = handleOfValue(to);
      const x = r?.stopped
        ? true
        : p?.removed
          ? REMOVED
          : !p || p.twice
            ? p
              ? "two people share this id"
              : "the person is not found by their own id"
            : !to
              ? "no profile link"
              : !handleOf(p)
                ? "who this is is unknown, so the rules of contact cannot be checked"
                : k !== handleOf(p)
                  ? "this person's LinkedIn details don't agree"
                  : await rules.refusal(ruleOf(p, k, addressOf(p, "email")), seq);
      if (!x) {
        if (k && p && to) wanted.set(k, { id, p, to });
        continue;
      }
      if (x !== true) hold(id, x);
      for (const b of [k, handleOfValue(r?.to)])
        if (b) {
          blocked.add(b);
          if (x !== true) refused.set(b, x);
        }
    }
    for (const b of blocked) wanted.delete(b);
    return { wanted, refused };
  }

  async function setStatus(seq: string, id: string, to: CampaignStatus) {
    await messaging.setCampaignStatus({ campaignId: id, status: to });
    n.moved++;
    return to;
  }

  /**
   * The status a sequence's campaign must have now, put right at the service: active only while real sending is on, the
   * sequence runs with no hold and from the account the campaign was bound to; stopped for a sequence gone; else
   * paused. Any other campaign the service holds for the sequence is stopped.
   */
  async function settle(seq: string): Promise<Settled> {
    const s = listed.get(seq) ?? null,
      runs = own(D0?.runs, seq) ?? {},
      rec = { ...(own(runs, CAMPAIGN) ?? {}) };
    const theirs = (tagged.get(seq) ?? []).filter(c => c.status !== "stopped");
    const h0 = !cleanup && s?.state === "active" ? holdOf(s, ctx) : null,
      p = rec.pendingCampaign;
    const lost = !rec.campaign && p && theirs.find(c => c.metadata.key === p.key);
    if (lost && s && h0 && !h0.why && (p.owner !== String(s.owner) || p.input.accountId !== h0.account)) {
      /* asked for another owner or account than now: stopped below */
      rec.pendingCampaign = null;
      await save(db, seq, one(CAMPAIGN, { pendingCampaign: null }));
    } else if (lost) {
      /* made by an ask whose answer was lost: it is this sequence's, bound to what was asked */
      Object.assign(rec, { campaign: lost.id, owner: p.owner, account: p.input.accountId, ownerName: p.ownerName });
      await save(
        db,
        seq,
        one(CAMPAIGN, {
          campaign: rec.campaign,
          owner: rec.owner,
          account: rec.account,
          ownerName: rec.ownerName,
          by: name,
          pendingCampaign: null
        })
      );
    }
    for (const c of theirs) if (c.id !== rec.campaign) await setStatus(seq, c.id, "stopped");
    let h = s && h0 && !h0.why ? { ...h0, why: rebound(rec, s, h0) } : h0,
      want: CampaignStatus = !s ? "stopped" : live && s.state === "active" && h && !h.why ? "active" : "paused";
    let status: string | null = null;
    if (typeof rec.campaign === "string") {
      status = await messaging.readCampaign({ campaignId: rec.campaign }).then(
        c => c.status,
        e => (codeOf(e) === "not-found" ? "gone" : "unknown")
      );
      if (status === "gone") {
        /* the key used now does not reach it: nothing can be asked of it, and a pause that failed before still stands */
        if (want !== "stopped") want = "paused";
        if (h) h = { why: (rec.unsafe && rec.held) || GONE };
        return { s, rec, runs, want, h, status: "stopped" };
      }
      if (want !== "active" && status !== want && status !== "stopped")
        status = await setStatus(seq, rec.campaign, want);
      if (status !== rec.status || rec.unsafe)
        await save(db, seq, one(CAMPAIGN, { status, ...(rec.unsafe ? { unsafe: null, held: null } : {}) }));
    }
    return { s, rec, runs, want, h, status };
  }

  /** Why nothing goes from an account the network limits now; null when it is free, or the service cannot say. */
  async function restOf(account: string): Promise<Why | null> {
    const known = rests.get(account);
    if (known !== undefined || !messaging.restsUntil) return known ?? null;
    const until = (await messaging.restsUntil({ accountId: account }).catch(() => null))?.until,
      x: Why | null = until
        ? `LinkedIn asked this account to slow down: sending goes on by itself from ${clockIn(hours.time_zone, until)}`
        : null;
    rests.set(account, x);
    return x;
  }

  /**
   * Who is in the campaign, read from the service: everyone active there who is no longer wanted (not enrolled, stopped on the
   * page, refused by the rules of contact on their profile link, not one person, compared by LinkedIn handle) is taken out; a
   * list that cannot be read, or a taking out that fails, keeps the campaign paused. Only while it may run: the campaign
   * made once, resumed, and the people wanted who are not in it at all (never one who ended in it) join.
   */
  async function fill(seq: string, plan: Settled): Promise<void> {
    const { s, rec, runs, want, h } = plan;
    if (!s || s.state === "archived") return;
    const ids = own(D0?.enrolled, seq),
      enrolled = (Array.isArray(ids) ? ids : []).map(String).filter(safeKey),
      runOf = (id: string) => own(runs, id);
    const holds: Map<string, Fields> = new Map(),
      hold = (id: string, x: Why) => {
        if (runOf(id)?.held !== x) holds.set(id, { held: x });
        n.held++;
      };
    /* a campaign paused for a failure keeps why on its record, so the screen never shows it running */
    const pause = async (x: Why) => {
      if (rec.campaign && plan.status !== "paused" && plan.status !== "stopped")
        plan.status = await setStatus(seq, rec.campaign, "paused");
      if (rec.campaign && x) await save(db, seq, one(CAMPAIGN, { status: plan.status, held: x }));
    };
    /* why the campaign of a running sequence does not send now, shown on the people already in it too: null while it may */
    let waitWhy =
      s.state !== "active" ? null : want !== "active" ? (h?.why ?? OFF) : plan.status === "stopped" ? STOPPED : null;
    if (!waitWhy && s.state === "active" && rec.campaign && h?.account) waitWhy = await restOf(h.account);
    const { wanted, refused } = await wantedOf(seq, D0, hold);
    let present: Map<
      string | null,
      {
        id: string;
        person: string;
        active: boolean;
        done: number;
        state: string;
        reason: string | null;
        accepted?: boolean;
        joinedAt: string | null;
      }
    > = new Map();
    /* right before a resume or an add: the records read again, and an active member no longer wanted on them taken out first;
       null when one could not be (the campaign is paused then) */
    const freshOut = async (f: { D: SequencesDoc }) => {
      const w = await wantedOf(seq, f.D);
      for (const [k, m] of present) {
        if (!m.active || w.wanted.has(k) || !rec.campaign) continue;
        try {
          await messaging.removePerson({ campaignId: rec.campaign, personId: m.id });
          m.active = false;
          n.out++;
        } catch (e) {
          failed.push(`${seq}: ${m.id} not taken out: ${why(e)}`);
          await pause("a person could not be taken out of the campaign: tried again at the next run");
          return null;
        }
      }
      return w;
    };
    if (rec.campaign && plan.status !== "stopped") {
      let members;
      try {
        members = (await messaging.listPeople({ campaignId: rec.campaign })).people;
      } catch (e) {
        await pause("its people could not be read at the campaign: tried again at the next run");
        failed.push(`${seq}: its people could not be read: ${why(e)}`);
        return save(db, seq, holds);
      }
      let unsure = false;
      for (const m of members) {
        const k = handleOfValue(m.person);
        if (m.active && !(k && wanted.has(k))) {
          try {
            await messaging.removePerson({ campaignId: rec.campaign, personId: m.id });
            Object.assign(m, { active: false, state: "ended", reason: refused.get(k) ?? "taken out of the campaign" });
            n.out++;
          } catch (e) {
            unsure = true;
            failed.push(`${seq}: ${m.id} not taken out: ${why(e)}`);
          }
        }
        if (k) present.set(k, m);
      }
      /* the run records show the service's list: each member on the record of the person with their handle */
      const show: Map<string, Fields> = new Map();
      for (const id of Object.keys(runs).filter(safeKey).concat(enrolled)) {
        const p = ctx.people.get(id),
          k = handleOfValue(runOf(id)?.to) ?? handleOfValue(p && !p.twice ? addressOf(p, "network") : null),
          m = k && present.get(k);
        if (!m || show.has(id)) continue;
        const r = structuredClone(runOf(id) ?? { steps: {} });
        applyMove(s, r, hours.time_zone, {
          at: m.joinedAt ?? now.toISOString(),
          done: m.done,
          state: m.state,
          reason: m.reason,
          accepted: m.accepted,
          guessed: true
        });
        show.set(id, {
          enrolment: m.id,
          to: m.person,
          joinedOn: m.joinedAt ?? r.joinedOn ?? now.toISOString(),
          steps: r.steps,
          held: (m.active && waitWhy) || null,
          ...(r.accepted ? { accepted: true } : {}),
          ...(r.stopped ? { stopped: r.stopped } : {})
        });
      }
      for (const [id, v] of show) holds.set(id, v);
      if (unsure) {
        await pause("a person could not be taken out of the campaign: tried again at the next run");
        return save(db, seq, holds);
      }
    }
    const going = [...wanted.values()].filter(w => !present.has(handleOfValue(w.to)));
    plan.going = going;
    if (s.state !== "active") return save(db, seq, holds);
    if (!h || h.why) {
      for (const w of going) hold(w.id, h?.why ?? OFF);
      if (rec.held !== h?.why && h?.why) holds.set(CAMPAIGN, { held: h.why });
      return save(db, seq, holds);
    }
    /* the team's daily limits (Team screen) on the owner's account: it sends nothing, so it goes with the switch off too */
    if (typeof messaging.setDailyLimits === "function" && !limited.has(h.account)) {
      await messaging.setDailyLimits({ accountId: h.account, invitations: lim("inv"), messages: lim("msg") });
      limited.add(h.account);
    }
    /* the days and hours changed since the campaign was told them: told before it is resumed; it sends nothing either */
    const schedule = {
        timezone: hours.time_zone,
        days: ruleOn(s, 1) ? DAYS.slice(0, 5) : DAYS,
        start: hours.start,
        end: hours.end
      },
      told = JSON.stringify(schedule);
    if (rec.campaign && plan.status !== "stopped" && rec.schedule !== told && messaging.setCampaignSchedule) {
      await messaging.setCampaignSchedule({ campaignId: rec.campaign, schedule });
      await save(db, seq, one(CAMPAIGN, { schedule: told }));
    }
    if (want !== "active") {
      for (const w of going) hold(w.id, OFF);
      if (rec.held !== OFF) holds.set(CAMPAIGN, { held: OFF });
      return save(db, seq, holds);
    }
    if (rec.held && plan.status === "active") holds.set(CAMPAIGN, { held: null });
    /* the people who join now: not reached by this sequence already through the own setup, not contacted by another sequence in
       90 days, with the values of the steps' {variables} */
    const used = [...new Set(h.steps.flatMap(x => (x.text ?? "").match(/\{\w+\}/g) ?? []))].map(v => v.slice(1, -1));
    const sector = await sectorOf(db, h.need),
      joining: (Wanted & { variables: { [name: string]: string } })[] = [];
    /* what a join is asked from: a refusal kept with it waits until the sequence or the person's values change */
    const askedOf = (to: string, variables: { [name: string]: string }) => keyOf(madeFrom(s), to, variables);
    const refusedOf = (r: PersonRun | undefined, to: string, variables: { [name: string]: string }) => {
      const f = own(r, "refused");
      return f && f.of === askedOf(to, variables) && (!f.again || +now - Date.parse(f.at) < DAY_MS) ? f.why : null;
    };
    for (const w of going) {
      const values = valuesOf(w.p, h.need, sector, h.owner),
        missing = used.filter(k => !values[k]),
        variables = Object.fromEntries(used.map(k => [k, values[k]]));
      const x: Why | null = reachedBy(runOf(w.id))
        ? "already contacted by this sequence"
        : ruleOn(s, 2) && contactedElsewhere(D0, { seq, person: w.id, to: w.to }, now)
          ? ELSEWHERE
          : missing.length
            ? `no value for ${missing.map(k => `{${k}}`).join(", ")}`
            : refusedOf(runOf(w.id), w.to, variables);
      if (x) hold(w.id, x);
      else joining.push({ ...w, variables });
    }
    await save(db, s.id, holds);
    holds.clear();
    plan.going = joining;
    if (!rec.campaign && !joining.length)
      return rec.held
        ? save(db, seq, one(CAMPAIGN, { held: null }))
        : undefined; /* nobody to start it for: no refusal stands */
    /* each object made once, its id written as soon as it comes; a role or a campaign asked for is written first (pending, with
       its key: the hash of its Moonshine object and what is asked), so a run that stops in between finds it again */
    if (!rec.client) {
      const nm = await clientOf(db, h.need);
      if (!nm) {
        for (const w of going) hold(w.id, "its need names no client");
        return save(db, seq, holds);
      }
      rec.client = (await messaging.ensureClient({ name: nm })).id;
      await save(db, seq, one(CAMPAIGN, { client: rec.client }));
    }
    if (!rec.role) {
      const title = str(h.need.need) || s.name,
        input = {
          clientId: rec.client,
          title,
          description: str(h.need.jobText) || title,
          ...roleCriteria(title, h.need, inner((await readDoc(db, "x.spec"))?.value))
        };
      const key = keyOf("role", String(h.need.uid ?? s.needId), input),
        pending = rec.pendingRole?.key === key ? rec.pendingRole : { key, input };
      await save(db, seq, one(CAMPAIGN, { pendingRole: pending }));
      rec.role = (await messaging.ensureRole({ ...pending.input, key: pending.key })).id;
      await save(db, seq, one(CAMPAIGN, { role: rec.role, pendingRole: null }));
    }
    const from = { from: madeFrom(s), account: h.account };
    let f = await freshOf(db, seq, from);
    if (f.why) return pause(f.why);
    if (!(await freshOut(f))) return save(db, seq, holds);
    if (!rec.campaign) {
      const input = {
        roleId: rec.role,
        accountId: h.account,
        name: String(s.name || s.id).slice(0, 200),
        steps: h.steps,
        schedule
      };
      /* an earlier ask goes again only when it asks the same; one that asked otherwise is stopped by settle once found */
      const key = keyOf("campaign", seq, input);
      const pending =
        rec.pendingCampaign?.key === key
          ? rec.pendingCampaign
          : { key, input, owner: String(s.owner), ownerName: str(h.owner.name).split(/\s+/)[0] || null };
      await save(db, seq, one(CAMPAIGN, { pendingCampaign: pending }));
      const c = await messaging.startCampaign({
        ...pending.input,
        key: pending.key,
        metadata: { install, sequence: seq, key: pending.key }
      });
      if (!("status" in c))
        return pause(OFF); /* a dry run: real sending went off since this run began; the ask stays pending */
      Object.assign(rec, {
        campaign: c.id,
        owner: pending.owner,
        account: pending.input.accountId,
        ownerName: pending.ownerName
      });
      plan.status = c.status;
      await save(
        db,
        seq,
        one(CAMPAIGN, {
          campaign: rec.campaign,
          status: plan.status,
          owner: rec.owner,
          account: rec.account,
          ownerName: rec.ownerName,
          by: name,
          schedule: told,
          pendingCampaign: null,
          held: null
        })
      );
      n.started++;
    } else if (plan.status === "paused" || plan.status === "unknown") {
      plan.status = await setStatus(seq, rec.campaign, "active");
      await save(db, seq, one(CAMPAIGN, { status: plan.status, held: null }));
    } else if (plan.status === "stopped") {
      for (const w of joining) hold(w.id, STOPPED);
      return save(db, seq, holds);
    }
    if (!joining.length) return;
    /* right before adding them: the sequence, its need and the account again, and each still allowed, on fresh records */
    f = await freshOf(db, seq, from);
    if (f.why) return pause(f.why);
    const w = await freshOut(f);
    if (!w) return save(db, seq, holds);
    const go: typeof joining = [];
    for (const j of joining.slice(0, 500)) {
      /* shortcut: the service takes 500 people a call; more join at the next run */
      if (!w.wanted.has(handleOfValue(j.to))) continue;
      if (ruleOn(s, 2) && contactedElsewhere(f.D, { seq, person: j.id, to: j.to }, now)) hold(j.id, ELSEWHERE);
      else go.push(j);
    }
    if (go.length && rec.campaign) {
      const r = await messaging.addPeople({
        campaignId: rec.campaign,
        people: go.map(({ to, variables }) => ({ person: to, ...(Object.keys(variables).length ? { variables } : {}) }))
      });
      for (const j of go) {
        const a = (("added" in r ? r.added : null) ?? []).find(x => handleOfValue(x.person) === handleOfValue(j.to));
        if (a) {
          holds.set(j.id, {
            enrolment: a.id ?? null,
            to: j.to,
            joinedOn: now.toISOString(),
            held: null,
            refused: null
          });
          n.joined++;
          continue;
        }
        const k = (("skipped" in r ? r.skipped : null) ?? []).find(
            x => handleOfValue(x.person) === handleOfValue(j.to)
          ),
          m = Object.hasOwn(SKIPPED, k?.reason ?? "") ? SKIPPED[k?.reason ?? ""] : null;
        console.log(`${LOG} ${seq} ${j.id} not taken: ${k?.reason ?? "no answer"}`);
        if (m?.stop) {
          holds.set(j.id, { stopped: m.stop, held: null, refused: null });
          n.held++;
          continue;
        }
        const why =
          m?.why ??
          `the campaign did not take them${k?.reason ? ` (${String(k.reason).slice(0, 80)})` : ""}: asked again once a day`;
        holds.set(j.id, {
          held: why,
          refused: {
            why,
            at: now.toISOString(),
            of: askedOf(j.to, j.variables),
            ...(m && !m.again ? {} : { again: true })
          }
        });
        n.held++;
      }
    }
    return save(db, seq, holds);
  }
}
