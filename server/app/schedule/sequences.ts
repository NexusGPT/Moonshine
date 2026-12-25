/* The sequences job: the due steps of the Sequences screen's document x.sequences (screen-sequences.ts:92-105) go
   through the messaging connector of the settings, in the settings' sending_hours, as the screen says. The seed's
   sequence tick (routes/sequences/tick.ts) reads the older tables sequence_* only; this job reads the screen's
   documents as the page stores them ({ v, d }), or bare.

   For each running sequence (state "active"), each person enrolled and not stopped, the step stepDue() names: the first
   step with no record in the mode the connector sends in now (its live(); none: dry runs). With real sending off, a dry
   run moves the person on, so a dry-run installation walks every step; with it on, only a real send does, so a person
   whose step 1 went as a dry run only gets step 1 for real, never a later step first. A record with no answer (a send
   claimed whose answer was not written) or a failed one holds the person: the timer never sends that step again. A
   sequence with the rule "Weekdays only" (rules[1], on unless turned off) sends nothing on Saturday and Sunday. A person
   whose stage is Replied or later (the screen's "Stopped: person replied"), or who wrote back since the sequence's first real
   send to them (the connector's repliedSince, asked once for each later step about to go, on each kind of channel a real send
   reached them on, with every address and account a real send of this sequence went with: each record keeps its channel, to
   and account), is stopped in the sequence; a check that fails, or a connector that cannot tell, holds the step, and a later
   step that was not checked in this run (replyChecked) is never claimed: it waits for the next run. The step is held,
   not sent, with a short reason on runs[<seq>][<person>].held (written and logged only when it changes), when:
     - the rule "Ask me before each send" (rules[3]) is on;
     - the sequence names no owner (owner: the user id of the member who last changed what it sends, set by the server,
       routes/v3/state.ts keepSequences), or its owner is not a member; with real sending on, the owner has no own account connected for the channel's product (their
       connection row): a step goes only from its owner's own account, passed to the connector as account; a later step goes
       only from the account the person's earlier steps of that product went from (their run record keeps it), never another;
     - the sequence is for a need that is not the one need of x.needs with its uid (needId, written by the screen),
       or that need is closed;
     - the person is not one person of the documents "data", "x.found" and "x.found.<k>", or added on the People screen
       ("ui.people"), by their own id (peopleOf), or was removed on the People screen;
     - the connector offers none of the step's channel ids (CHANNEL_OF): never another channel instead;
     - an invitation about to go for real is first checked (connectedWith): a person already connected gets none (the step is
       recorded done, already: "connected", and the run accepted), one already invited gets none again (recorded as sent,
       already: "invited", and waits for acceptance); neither counts in the sent count or the day's limits; a connector that
       cannot tell (no connectedWith) holds the invitation, never sends it blind;
     - a step that waits for an accepted invitation (a condition) goes only once the connector says the person is connected
       (connectedWith, asked with the address and account the step before went with, once a day; then run.accepted): the
       dry-run connector never says so, so a dry run stops there; a connector that cannot tell keeps it waiting;
     - the connector answered not-yet (a network message to a person not yet a connection): the step is not recorded
       and is asked again a day later (wait), so a message after an invitation goes once it is accepted;
     - the text is the sample letter, written to an invented person (usecases/outreach/sample-text.ts);
     - the text keeps a {variable} with no value: {first}, {company} and {role} of the person, {title} of the need,
       {sector} of the need's client (sectorOf: by ids in the copy of the CRM, never by a name) and {me}, the first name of
       the owner (their member row);
     - the person has no address for the channel: an e-mail address, or a link to their profile on the network;
     - who the person is is unknown: no LinkedIn handle by the rule of found/identity.ts handleOf (the rules of contact are
       kept by it), so they cannot be checked; or a step to their LinkedIn goes to an address whose handle is not that one;
     - a rule of contact refuses the person (contactRules of routes/v3/similar.ts) as the step would reach them: by the
       handle of the very address messaged, and the very e-mail address written to (do not contact in the CRM, a rule of
       contact, said no, contacted too recently, at a client), held with that rule's words;
     - the team's limit a day for the channel (x.team rules.lim, screen-team.ts) is reached by the real sends of today and
       the claims not answered yet;
     - "Skip people contacted in 90 days" (rules[2]) and another sequence sent to the same person (id or address) in that time.
   An e-mail step of someone who opted out of e-mail (usecases/outreach/no-email.ts) is skipped, not held: the record says so
   (skipped), nothing goes, and the next step falls due as usual. This comes before any reason to hold it, except a person who
   replied, was removed or is not one known person, and a step that may have gone. It is asked again right before each e-mail.
   One step a person goes in a run, across every sequence: the earliest due; the others wait.
   At most PER_SEND_MAX steps go in one run; the others wait for the next. Else the step is recorded first,
   runs[<seq>][<person>].steps[<i>] = { ch, at "HH:MM" (on the clock of the sending hours), on <ISO>, by: "timer" }, on the version read only (docs.ts), so two writers never send one step twice: the claim is refused when that step
   already has a record (a dry run only may give way to a real send), and when the sequence, its need or the person changed
   since the plan (the sequence's state, rules, owner, need and step; its need closed; the person stopped): the next run
   plans it again. Right before each send it is read again on fresh data: the person still enrolled, not stopped and not at
   Replied or later (a reply check of their own in this run, else asked again then), the sequence active and unchanged, its
   need open, the owner's account still connected with the same id, the rules of contact, the window (and the rule
   "Weekdays only") on the clock; anything changed, or a check that could not be made, the claim is taken back and the step
   waits for the next run. Then
   send({ channel, to, text }). The answer is written on the record: "sent" dry: false (only such steps count in the
   sequence's sent), "dry-run" dry: true, a throw failed: <why>.
   A messaging connector that runs campaigns of steps itself (startCampaign) sends none of this: each sequence goes as its
   campaign (sequence-campaigns.ts). With another connector, the campaigns an earlier one made are paused first, through
   that one (pauseLeft); a sequence whose campaign could not be paused sends nothing here. */

import type { Queryable, Rows } from "../db/database.ts";
import type { MessagingConnector, AllOrNone, CampaignPart } from "../../connectors/contracts/messaging.ts";
import type { Hours } from "./when.ts";
import type {
  CampaignRecord,
  JobNeed,
  JobPerson,
  PersonRun,
  SentStep,
  Sequence,
  SequencesDoc,
  SequenceStep,
  Stored,
  Why
} from "./stored-docs.ts";
/** What the job uses of a messaging connector: its sends and checks, and its campaigns when it runs them. */
export type SequenceMessaging = Pick<
  MessagingConnector,
  "send" | "live" | "channels" | "repliedSince" | "connectedWith" | "setDailyLimits"
> &
  AllOrNone<CampaignPart>;
/** A step due of a document that may miss a part. */
export type DueDoc = {
  list?: (Pick<Sequence, "id" | "state" | "rules"> & { steps: { d?: number | string; cond?: string | boolean }[] })[];
  enrolled?: { [sequence: string]: string[] };
  runs?: { [sequence: string]: { [person: string]: import("./when.ts").Run } };
};
/** One step due for one person: the sequence's id, the person's and the step's place. */
export type DueStep = { seq: string; person: string; i: number };
/** A member's connection row, as the job reads it. */
export type AccountRow = { product: string; state: string; messagingAccountId: string | null; sample: boolean };
/** A sequence's owner. */
export type Owner = { member: string; name: string; accounts: AccountRow[] };
/** What a run plans from. */
export type PlanCtx = {
  now: Date;
  live: boolean;
  owners: Map<string, Owner | null>;
  needs: JobNeed[];
  people: Map<string, JobPerson>;
  offered: Set<string>;
  sectors: Map<JobNeed, string>;
};
/** Held, and why; stop: they replied; skip: this step never goes, and the next one may. */
export type Held = {
  why: Why;
  stop?: boolean;
  skip?: boolean;
  ch?: undefined;
  channel?: undefined;
  to?: undefined;
  text?: undefined;
  account?: undefined;
};
/** What goes, where and from which account; why: a check after the plan held it. */
export type Going = {
  why?: Why | null;
  stop?: boolean;
  skip?: boolean;
  ch: string;
  channel: string;
  to: string;
  text: string;
  account?: string;
  replyChecked?: boolean;
  replyAt?: number;
  relationChecked?: boolean;
  already?: string;
};
export type PlanOf = DueStep & { from: string };
export type GoingPlan = PlanOf & Going;
export type Plan = (PlanOf & Held) | GoingPlan;
import { stepDue, awaitsAcceptance, inHours, zonePlace } from "./when.ts";
import { readDoc, updateDoc } from "./docs.ts";
import { faultOf } from "../db/database.ts";
import { dayIn, minutesIn, isWeekday } from "../usecases/campaigns/clock.ts";
import { loadSettings } from "../../settings/load.ts";
import { readPersonByIdentity } from "../identity/person-query.ts";
import { safeKey, SENDS } from "../routes/v3/state.ts";
import { contactRules } from "../routes/v3/similar.ts";
import { handleOf, handleOfValue } from "../found/identity.ts";
import { PER_SEND_MAX } from "../usecases/outreach/constants.ts";
import { OPTED_OUT, noEmail } from "../usecases/outreach/no-email.ts";
import { isSampleText } from "../usecases/outreach/sample-text.ts";
import { runCampaigns, CAMPAIGN } from "./sequence-campaigns.ts";

export const KEY = "x.sequences";
/** Why a person removed on the People screen gets nothing more: held, and taken out of a campaign. */
export const REMOVED = "removed on the People screen";
const LOG = "[app:schedule] sequences:";
/* The screen's channels (screen-sequences.ts CH) as the messaging connectors name them (dry-run/index.ts CHANNELS). */
const CHANNEL_OF: { [step: string]: string[] | undefined; msg: string[] } = {
  out: ["email"],
  inv: ["invitation"],
  msg: ["network", "linkedin"],
  inm: ["paid"]
}; /* linkedin: the same messages, as the connector of the own accounts names them */
const DAY_MS = 864e5;
const RULES = [true, true, true, false]; /* the screen's rules of a sequence that has none (screen-sequences.ts make) */
/* the Team screen's limits a day per account until the team saves its own (screen-team.ts R0), by the screen's step channel */
export const LIMITS = { inv: 20, msg: 40, inm: 25, mail: 60 };
const LIMIT_OF: { [step: string]: string | undefined } = { out: "mail" };
/* a stage at or past Replied (words.ts KEYS; "Interview" is the kit's own key) */
const REPLIED = /^(replied|interview|interviewed|submitted)$/i;
/* the product of a member's own account (connection.product) each channel goes from */
const PRODUCT_OF: { [channel: string]: string | undefined } = {
  email: "Outlook",
  network: "LinkedIn",
  linkedin: "LinkedIn",
  invitation: "LinkedIn",
  paid: "LinkedIn Recruiter"
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROFILE_RE = /^https?:\/\/([\w-]+\.)?linkedin\.com\/in\/[^/?#\s]+/i;
/* the words the screens write where a person has no name or a need no title (searches/base.ts, screen-need.ts) */
const NO_VALUE = new Set(["Name not given", "New need"]);
const pad = (n: number) => String(n).padStart(2, "0");
export const str = (v: unknown) => (typeof v === "string" && !NO_VALUE.has(v.trim()) ? v.trim() : "");
export function inner<T extends object>(V: Stored<T>): T;
export function inner<T extends object>(V: Stored<T> | null | undefined): T | null | undefined;
export function inner(V: { d?: unknown } | null | undefined): unknown {
  return V && typeof V === "object" && !Array.isArray(V) && V.d && typeof V.d === "object" ? V.d : V;
}
export const ruleOn = (s: Pick<Sequence, "rules">, k: number) =>
  (Array.isArray(s.rules) && typeof s.rules[k] === "boolean" ? s.rules[k] : RULES[k]) ===
  true; /* each rule its own default */
export const went = (r: Pick<SentStep, "dry" | "failed" | "already" | "skipped"> | null | undefined) =>
  reached(r) && !r?.already;
/* a step that reached the person: a real send, or an invitation step they had no need of (already: connected or invited) */
const reached = (r: Pick<SentStep, "dry" | "failed" | "skipped"> | null | undefined) =>
  !!r && r.dry === false && !r.failed && !r.skipped;
/** Whether a step's record counts in this mode: live, a real send only; dry runs, a dry run or a real send. */
const countsIn = (live: boolean) => (r: import("./when.ts").StepRecord | undefined) =>
  !!r && !r.failed && (r.dry === false || (!live && r.dry === true));

/** The step's text with the values filled: { text }, or { why } when a {variable} keeps no value. */
export function textOf(
  step: SequenceStep,
  values: { [name: string]: string }
): { text: string; why?: undefined } | { why: Why; text?: undefined } {
  const text = (String(step?.b ?? "").trim() || String(step?.subj ?? "").trim()).replace(
    /\{(\w+)\}/g,
    (m, k) => (Object.hasOwn(values, k) && values[k]) || m
  );
  const left = [...new Set(text.match(/\{\w+\}/g))];
  return !text ? { why: "the step has no text" } : left.length ? { why: `no value for ${left.join(", ")}` } : { text };
}

/** The campaigns a messaging connector the settings no longer name made (their records' by) are paused through it, loaded
    for that alone; one that cannot be loaded or answer leaves its sequences held (unsafe), so no step goes twice. */
export async function pauseLeft(
  db: Queryable,
  now: Date,
  name: string | null | undefined,
  load: ((name: string) => Promise<{ connector: SequenceMessaging } | null>) | null | undefined
) {
  const runs = inner((await readDoc(db, KEY))?.value)?.runs ?? {},
    by: Map<string, string[]> = new Map();
  for (const [seq, people] of Object.entries(runs)) {
    const c = people?.[CAMPAIGN];
    if (c?.by && c.by !== name && (c.campaign || c.pendingCampaign)) by.set(c.by, [...(by.get(c.by) ?? []), seq]);
  }
  for (const [left, seqs] of by) {
    let c = null;
    try {
      c = typeof load === "function" ? await load(left) : null;
    } catch (e) {
      console.log(
        `${LOG} the connector ${left} did not load: ${String(e instanceof Error ? e.message : e).split("\n")[0]}`
      );
    }
    if (c?.connector?.setCampaignStatus) {
      await runCampaigns({ db, messaging: c.connector, now, name: left, cleanup: true });
      continue;
    }
    await updateDoc(db, KEY, V => {
      for (const seq of seqs) {
        const record = inner(V).runs[seq][CAMPAIGN];
        if (!record) throw new TypeError(`the campaign's record of ${seq} is gone`);
        Object.assign(record, {
          unsafe: true,
          held: `its campaign at the earlier messaging connection may still be sending: give that connection its key on Connections`
        });
      }
      return V;
    });
  }
}

/** Once messages may not leave any more (real sending turned off, or the service left on Connections): what a service still sends by
    itself is paused now, not at the timer's next tick, which does it again for one that did not answer. Sends nothing. Answers how
    many campaigns may still be sending. */
export async function pauseSends({
  db,
  messaging,
  name,
  load,
  now = new Date()
}: {
  db: Queryable;
  messaging: SequenceMessaging;
  name: string;
  load: NonNullable<Parameters<typeof pauseLeft>[3]>;
  now?: Date;
}): Promise<number> {
  await pauseLeft(db, now, name, load);
  const on = typeof messaging.live === "function" && (await messaging.live({})).live;
  let failed = false;
  if (!on && typeof messaging.startCampaign === "function")
    failed = !(await runCampaigns({ db, messaging, now, name, hours: loadSettings().sending_hours })).ok;
  const runs = inner((await readDoc(db, KEY))?.value)?.runs ?? {};
  return Object.values(runs).filter(people => {
    const c = people?.[CAMPAIGN];
    return !!c && (c.unsafe === true || (failed && c.by === name && c.status === "active"));
  }).length;
}

/** [{ seq, person, i }] of the document now, in this mode (countsIn). */
export function dueSteps(
  D: DueDoc | null | undefined,
  now: Date,
  live: boolean,
  hours: Hours,
  which = stepDue
): DueStep[] {
  const out: DueStep[] = [];
  if (!D || !Array.isArray(D.list)) return out;
  for (const s of D.list) {
    if (
      !s ||
      !safeKey(String(s.id)) ||
      s.state !== "active" ||
      !Array.isArray(s.steps) ||
      (ruleOn(s, 1) && !isWeekday(now, hours.time_zone))
    )
      continue;
    const has = <O extends object>(o: O | null | undefined, k: string): o is O =>
        !!o && typeof o === "object" && Object.hasOwn(o, k),
      runs = has(D.runs, s.id) ? D.runs[s.id] : {};
    for (const person of has(D.enrolled, s.id) && Array.isArray(D.enrolled[s.id]) ? D.enrolled[s.id] : []) {
      if (!safeKey(String(person))) continue; /* every write of the job is keyed by a step dueSteps names */
      const i = which(s, has(runs, String(person)) ? runs[String(person)] : undefined, now, hours, countsIn(live));
      if (i != null) out.push({ seq: s.id, person: String(person), i });
    }
  }
  return out;
}

/** The people by their own id: each line of "data"; for a found person, their record with the marks of their line (data.ts mkFound);
    each person added on the People screen ("ui.people" added, screen-people.ts addPerson and ensureP) whose id no line of "data"
    holds, as the page puts them among its people (screen-people.ts inject). An id held twice is { twice: true }. A person removed
    on the People screen ("ui.people" removed, by id: screen-people.ts keep) is marked removed: true, whatever else holds them. */
export async function peopleOf(db: Queryable) {
  const found: Map<string, JobPerson> = new Map(),
    seen: Map<string, number> = new Map(),
    saw = (id: string) => seen.set(id, (seen.get(id) ?? 0) + 1);
  for (let k = -1; ; k++) {
    const m = inner((await readDoc(db, k < 0 ? "x.found" : `x.found.${k}`))?.value);
    if (m && typeof m === "object" && !Array.isArray(m)) {
      for (const [id, r] of Object.entries(m))
        if (r?.person) {
          found.set(id, { ...r.person, id });
          saw(id);
        }
    } else if (k >= 0) break;
  }
  const people = new Map(found),
    lines = inner((await readDoc(db, "data"))?.value)?.people,
    inData = new Set();
  for (const p of Array.isArray(lines) ? lines : []) {
    if (!p || p.id == null) continue;
    const id = String(p.id);
    inData.add(id);
    if (!p.xf) {
      people.set(id, p);
      saw(id);
    } else if (found.has(id)) people.set(id, { ...p, ...found.get(id) });
  }
  const page = inner((await readDoc(db, "ui.people"))?.value),
    added = page && typeof page === "object" && Object.hasOwn(page, "added") ? page.added : null;
  for (const p of Array.isArray(added) ? added : []) {
    if (!p || typeof p !== "object" || p.id == null || inData.has(String(p.id))) continue;
    people.set(String(p.id), p);
    saw(String(p.id));
  }
  /* one id twice among the people of "data", the found records of every document and the people added on the People screen:
     never pick one (a found person's own short line in "data", xf, is their marks, not a second person) */
  for (const [id, n] of seen) if (n > 1) people.set(id, { id, twice: true });
  const removed =
    page &&
    typeof page === "object" &&
    Object.hasOwn(page, "removed") &&
    page.removed &&
    typeof page.removed === "object"
      ? Object.keys(page.removed)
      : [];
  for (const id of removed) if (people.has(id)) people.set(id, { ...people.get(id), removed: true });
  return people;
}

/** A member's connection rows. */
async function accountsOf(db: Queryable, memberId: string | undefined) {
  const { rows }: Rows<AccountRow> = await db.query("select * from connection where member_id = $1 order by id", [
    memberId
  ]);
  return rows;
}
/**
 * The owners of the sequences of these steps, by the user id the server bound: { name, accounts } of the member (their
 * connection rows), or null when no member has that id.
 */
export async function ownersOf(
  db: Queryable,
  D: SequencesDoc,
  due: { seq: string }[]
): Promise<Map<string, Owner | null>> {
  const out = new Map();
  for (const id of new Set(
    due
      .map(d => D.list.find(s => s.id === d.seq)?.owner)
      .filter(v => v != null)
      .map(String)
  )) {
    const { member } = await readPersonByIdentity(db, id);
    out.set(
      id,
      member && {
        member: member.id,
        name: member.name,
        accounts: await accountsOf(db, member.id)
      }
    );
  }
  return out;
}

/* The sector of a need's client, by ids only: the need's CRM request (boId "opportunity:<n>", screen-need.ts createFromCopy),
   its client (company_id), and that client's sector in the copy of the CRM, the field the Client screen shows as its sector
   (crm-copy/read/client.ts). Not the request's snapshot kept on the need (bq), not a client found by its name. */
const SECTOR_SQL = `select c.expertise_area as sector from crm_opportunity o join crm_company c on c.crm_id = o.company_id and c.removed_at is null
  where o.crm_id = $1 and o.removed_at is null`;
export async function sectorOf(db: Queryable, need: JobNeed | null | undefined) {
  const id = /^opportunity:(.+)$/.exec(str(need?.boId))?.[1];
  if (!id) return "";
  try {
    const { rows }: Rows<{ sector: string | null }> = await db.query(SECTOR_SQL, [id]),
      v = rows.length === 1 ? str(rows[0].sector) : "";
    return v === "-1" ? "" : v; /* the CRM's "-1" is none (screen-need.ts bqSnap) */
  } catch (e) {
    if (faultOf(e).pgCode === "42P01" || faultOf(e).code === "42P01") return ""; /* no copy of the CRM */
    throw e;
  }
}

/* What a plan was made from (who sends, and what it sends: SENDS, of the steps the one planned): a claim on a sequence that
   changed since is refused */
const madeFrom = (s: { [field: string]: unknown; steps?: SequenceStep[] } | null | undefined, i: number) =>
  JSON.stringify([s?.owner, ...SENDS.map(k => (k === "steps" ? s?.steps?.[i] : s?.[k]))]);

/** The sequence's need, by its uid only (a need's place moves): { need }, or { why }. */
export function needOf(
  s: Sequence,
  needs: JobNeed[]
): { need: JobNeed | null; why?: undefined } | { why: Why; need?: undefined } {
  if (s.need == null && s.needId == null) return { need: null }; /* a need id alone still names its need */
  const m = s.needId == null ? [] : needs.filter(n => n && n.uid != null && String(n.uid) === String(s.needId));
  if (m.length !== 1)
    return {
      why: s.needId == null ? "its need is not linked for certain: make the sequence again" : "its need is not found"
    };
  return m[0].state === "closed" ? { why: "its need is closed" } : { need: m[0] };
}

/** Every e-mail address known of a person, in the order the screens list them (searches/people-table.ts). */
export function mailsOf(p: JobPerson) {
  const c = p.contact || {};
  return [c.workEmail, c.personalEmails, c.recommendedPersonalEmail, c.emails, p.email, p.emails]
    .flat()
    .map(v => str(typeof v === "string" ? v : v?.address))
    .filter(Boolean);
}
const everyMail = (p: JobPerson) => [...mailsOf(p), str(p.contact?.email)];
/** Where a step goes: the person's first e-mail address, else their profile link. */
export function addressOf(p: JobPerson, channel: string) {
  if (channel !== "email") return PROFILE_RE.test(str(p.linkedin)) ? str(p.linkedin) : null;
  return mailsOf(p).find(v => EMAIL_RE.test(v)) ?? null;
}

/** The values of a step's {variables} for one person: theirs, their need's and the first name of the sequence's owner. */
export function valuesOf(
  p: JobPerson,
  need: JobNeed | null | undefined,
  sector: string,
  owner: { name: string }
): { [name: string]: string } {
  const pos = (Array.isArray(p.positions) && p.positions[0]) || {};
  return {
    first: str(p.firstName) || str(p.short || p.name).split(/\s+/)[0],
    company: str(pos.company),
    role: str(pos.title),
    title: str(need?.need),
    sector: sector || "",
    me: str(owner.name).split(/\s+/)[0]
  };
}

/** What one due step does: { ch, channel, to, text }, or { why } it is held. */
function planOf(
  s: Sequence,
  run: PersonRun | undefined,
  d: DueStep,
  { needs, people, offered, owners, sectors, live, now }: PlanCtx
): Held | Going {
  if (people.get(d.person)?.removed) return { why: REMOVED };
  if (people.get(d.person)?.twice) return { why: "two people share this id" };
  const p = people.get(d.person);
  if (p && REPLIED.test(str(p.stage))) return { why: "the person replied", stop: true };
  if (run?.wait && +now - Date.parse(run.wait) < DAY_MS) return { why: run.held || "not yet" };
  if (ruleOn(s, 3)) return { why: 'waiting for approval: the rule "Ask me before each send" is on' };
  if (s.owner == null) return { why: "edit and save this sequence to send it from your own account" };
  const owner = owners.get(String(s.owner));
  if (!owner) return { why: "its owner is not a member of the team" };
  const rec = run?.steps?.[d.i];
  if (rec?.failed) return { why: `step ${d.i + 1} failed: ${rec.failed}` };
  if (rec && rec.dry !== true && rec.dry !== false)
    return { why: `step ${d.i + 1} may have gone: its answer was not written` };
  const n = needOf(s, needs);
  if (n.why) return n;
  if (!p) return { why: "the person is not found by their own id" };
  const step = s.steps[d.i],
    channel = (CHANNEL_OF[step.ch] ?? []).find(id => offered.has(id));
  if (!channel) return { why: `the messaging connector offers no channel for ${step.ch} steps` };
  if (isSampleText(step.b)) return { why: `step ${d.i + 1} holds a sample text: write your own` };
  const t = textOf(step, valuesOf(p, n.need, (n.need && sectors.get(n.need)) || "", owner));
  if (t.why) return t;
  const to = addressOf(p, channel);
  if (!to) return { why: channel === "email" ? "no e-mail address" : "no profile link" };
  /* a person stays on the account their earlier steps of this product went from: never moved to another mid-sequence */
  const was = Object.values(run?.steps ?? {}).find(
    x => reached(x) && x.account && PRODUCT_OF[String(x.channel)] === PRODUCT_OF[channel]
  )?.account;
  const line = owner.accounts.find(
    a =>
      a.product === PRODUCT_OF[channel] &&
      a.state === "connected" &&
      a.messagingAccountId &&
      !a.sample &&
      (!was || a.messagingAccountId === was)
  );
  if (live && !line && was)
    return {
      why: `their earlier steps went from another ${PRODUCT_OF[channel] ?? channel} account than the owner's connected one, and a person is never moved to another account mid-sequence: that account signs in again, or start a new sequence for them`
    };
  if (live && !line) return { why: `the owner's own ${PRODUCT_OF[channel] ?? channel} account is not connected` };
  return {
    ch: step.ch,
    channel,
    to,
    text: t.text,
    ...(line?.messagingAccountId ? { account: line.messagingAccountId } : {})
  };
}

/** The person's record in the CRM, by what the app keeps of it. */
const crmIdOf = (p: JobPerson) => (p.bo?.id == null ? null : String(p.bo.id));
/** The person as the contact rules read one: a LinkedIn handle, an e-mail address, their employers now, and by what else the CRM
    may know them. */
export const ruleOf = (p: JobPerson, url: string | null, email: string | null) => ({
  url,
  email,
  crmId: crmIdOf(p),
  mails: everyMail(p),
  experience: (Array.isArray(p.positions) ? p.positions : []).map(x => ({
    company: x?.company,
    current: x?.to == null
  }))
});
/**
 * Whether the person wrote back since this sequence's first real send to them: null, or the plan's hold (stop: they replied).
 * Asked of every address and account a real send of this sequence went with, as the server's records keep them (an e-mail
 * address, or a profile on the network, whose messages are read); a record that does not keep them holds the step (the
 * connector would have to guess).
 */
async function replyOf(
  messaging: Pick<MessagingConnector, "repliedSince">,
  run: PersonRun | undefined,
  { offered }: Pick<PlanCtx, "offered">
): Promise<{ why: Why; stop?: boolean } | null> {
  const real = Object.values(run?.steps ?? {})
    .filter(reached)
    .sort((a, b) => Date.parse(a.on) - Date.parse(b.on));
  if (!real.length) return null;
  if (typeof messaging.repliedSince !== "function")
    return { why: "the messaging connector cannot tell whether they replied" };
  const since = real[0].on,
    asks: Map<string, SentStep> = new Map();
  for (const r of real) asks.set(JSON.stringify([r.ch === "out", r.to, r.account]), r);
  for (const r of asks.values()) {
    const channel = r.ch === "out" ? r.channel : CHANNEL_OF.msg.find(id => offered.has(id));
    try {
      if (!r.to || !r.account || !channel) throw new Error("the address or the account of a send is not known");
      if ((await messaging.repliedSince({ channel, to: r.to, since, account: r.account }))?.replied === true)
        return { why: "the person replied", stop: true };
    } catch (e) {
      return { why: `could not check for a reply: ${String(e instanceof Error ? e.message : e).split("\n")[0]}` };
    }
  }
  return null;
}
/**
 * Before an invitation goes for real: is the person a connection already, or invited already (connectedWith)? The plan's
 * already ("connected": no invitation, the step done and accepted; "invited": none again, the step counts as sent and waits
 * for acceptance as usual), or its hold when the check fails or the connector cannot tell (no connectedWith, or an answer
 * with no explicit connected false and invited true or false).
 */
async function relationOf(
  messaging: Pick<MessagingConnector, "connectedWith">,
  p: Going
): Promise<{ why: Why } | { relationChecked: true; already?: string }> {
  if (typeof messaging.connectedWith !== "function")
    return { why: "this connection can't confirm who is already connected" };
  try {
    const a = await messaging.connectedWith({ to: p.to, ...(p.account ? { account: p.account } : {}) });
    if (a?.connected === true) return { relationChecked: true, already: "connected" };
    if (a?.connected !== false || typeof a?.invited !== "boolean")
      return { why: "this connection can't confirm whether they are already invited" };
    return { relationChecked: true, ...(a.invited ? { already: "invited" } : {}) };
  } catch (e) {
    return { why: `could not check the invitation: ${String(e instanceof Error ? e.message : e).split("\n")[0]}` };
  }
}
/**
 * The people whose next step waits only for an accepted invitation, asked of the connector once a day with the address and
 * the account the step before went with: { accepted, waiting: [with why] }.
 */
async function acceptanceOf(
  messaging: Pick<MessagingConnector, "connectedWith">,
  D: SequencesDoc,
  waits: DueStep[],
  now: Date
) {
  const accepted: DueStep[] = [],
    waiting: (DueStep & { why: Why })[] = [];
  for (const d of waits) {
    const run = D.runs[d.seq][d.person],
      before = run.steps?.[d.i - 1];
    if (run.wait && +now - Date.parse(run.wait) < DAY_MS) continue;
    let why: Why = "waiting for the invitation to be accepted";
    try {
      if (typeof messaging.connectedWith !== "function")
        why = "the messaging connector cannot tell whether the invitation was accepted";
      else if (
        before?.to &&
        (await messaging.connectedWith({ to: before.to, ...(before.account ? { account: before.account } : {}) }))
          ?.connected === true
      ) {
        accepted.push(d);
        continue;
      }
    } catch (e) {
      why = `could not check the invitation: ${String(e instanceof Error ? e.message : e).split("\n")[0]}`;
    }
    waiting.push({ ...d, why });
  }
  return { accepted, waiting };
}
/* a claim of the timer not answered yet: it may go, so it counts in the day's limit (two runs at once never pass it) */
const inFlight = (x: SentStep | null | undefined) =>
  !!x && x.by === "timer" && x.dry !== true && x.dry !== false && !x.failed;
/* "Skip people contacted in 90 days" (screen-sequences.ts rules[2], on unless turned off): a real send, or a claim not answered
   yet, of another sequence to the same person (their id, or the same address) in the last 90 days holds the step. The timer's
   own records are this contact history: Outreach's (thread and message rows) are read by the rules of contact through the
   person table, which the people of the Sequences screen are not in. */
const RECENT_MS = 90 * 864e5;
export const contactedElsewhere = (
  D: SequencesDoc | null | undefined,
  p: { seq: string; person: string; to?: string },
  now: Date
) =>
  Object.entries(D?.runs ?? {}).some(
    ([seq, people]) =>
      seq !== p.seq &&
      Object.entries(people ?? {}).some(
        ([person, r]) =>
          Object.values(r?.steps ?? {}).some(
            x =>
              (went(x) || inFlight(x)) &&
              (person === p.person || (p.to && x.to === p.to)) &&
              +now - Date.parse(x.on) < RECENT_MS
          ) || joinedIn(r, person, p, now)
      )
  );
/* a person who joined a sequence's campaign in the last 90 days: contacted by that sequence (sequence-campaigns.ts) */
const joinedIn = (
  r: PersonRun | CampaignRecord | null | undefined,
  person: string,
  p: { person: string; to?: string },
  now: Date
) =>
  !!r &&
  typeof r.enrolment === "string" &&
  (person === p.person || (p.to && r.to === p.to)) &&
  +now - Date.parse(String(r.joinedOn)) < RECENT_MS;
export const ELSEWHERE = "contacted in the last 90 days by another sequence";
/* when a plan's step came due: the step before's day plus its wait (the first step: at once) */
const dueOf = (D: SequencesDoc, p: DueStep) => {
  const prev = D.runs?.[p.seq]?.[p.person]?.steps?.[p.i - 1],
    s = D.list.find(x => x.id === p.seq);
  return p.i && prev ? Date.parse(prev.on) + (Number(s?.steps?.[p.i]?.d) || 0) * 864e5 : 0;
};
/** The real sends of this day of the zone, and the claims not answered yet, by the Team screen's limit key. */
export function usedOn(D: Pick<SequencesDoc, "runs">, now: Date, zone: string) {
  const day = dayIn(now, zone),
    used = Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
  for (const runs of Object.values(D.runs ?? {}))
    for (const r of Object.values(runs ?? {}))
      for (const x of Object.values(r?.steps ?? {}))
        if ((went(x) || inFlight(x)) && Number.isFinite(Date.parse(x.on)) && dayIn(new Date(x.on), zone) === day)
          used[LIMIT_OF[x.ch] ?? x.ch] += 1;
  return used;
}
const recordOf = (D: SequencesDoc | null | undefined, d: DueStep) => D?.runs?.[d.seq]?.[d.person]?.steps?.[d.i];
export const sentOf = (D: SequencesDoc, seq: string) =>
  Object.values(D.runs?.[seq] ?? {}).reduce((a, r) => a + Object.values(r?.steps ?? {}).filter(went).length, 0);

/** clock: the time at each send; name: the messaging connector's; load: another connector by its name. */
export async function runSequences({
  db,
  messaging,
  now,
  clock = () => now,
  name = null,
  load = null,
  hours
}: {
  db: Queryable;
  messaging: SequenceMessaging;
  now: Date;
  clock?: () => Date;
  name?: string | null;
  load?: Parameters<typeof pauseLeft>[3];
  hours?: Hours;
}): Promise<{ ok: boolean; note: string }> {
  hours ??= loadSettings().sending_hours;
  if (typeof messaging.startCampaign === "function")
    return runCampaigns({ db, messaging, now, name, hours }); /* the service sends the steps itself */
  await pauseLeft(db, now, name, load);
  const started = Date.now(),
    zone = hours.time_zone;
  const m = minutesIn(now, zone),
    open = (t: Date, s: Sequence) => inHours(t, hours) && (!ruleOn(s, 1) || isWeekday(t, zone));
  if (!inHours(now, hours)) {
    const words = `${hours.start} to ${hours.end}, ${zonePlace(zone)} time`;
    return { ok: true, note: `outside the send window (${words}): nothing sent` };
  }
  const live = typeof messaging.live === "function" && (await messaging.live({}))?.live === true;
  const D0 = inner((await readDoc(db, KEY))?.value);
  if (!D0) return { ok: true, note: "0 steps due" };
  const asks = await acceptanceOf(messaging, D0, dueSteps(D0, now, live, hours, awaitsAcceptance), now);
  for (const a of asks.accepted) {
    D0.runs[a.seq][a.person].accepted = true;
    delete D0.runs[a.seq][a.person].wait;
  }
  const due = dueSteps(D0, now, live, hours);
  if (!due.length && !asks.waiting.length) return { ok: true, note: "0 steps due" };
  const needs = inner((await readDoc(db, "x.needs"))?.value);
  const ctx: PlanCtx = {
    now,
    live,
    owners: await ownersOf(db, D0, due),
    needs: Array.isArray(needs) ? needs : [],
    people: await peopleOf(db),
    offered: new Set(typeof messaging.channels === "function" ? (await messaging.channels({})).map(c => c.id) : []),
    sectors: new Map()
  };
  const listed = (d: DueStep) => {
    const s = D0.list.find(x => x.id === d.seq);
    if (!s) throw new TypeError(`the sequence ${d.seq} is not in the list`);
    return s;
  };
  for (const d of due) {
    const n = needOf(listed(d), ctx.needs).need;
    if (n && !ctx.sectors.has(n)) ctx.sectors.set(n, await sectorOf(db, n));
  }
  const plans: Plan[] = due.map(d => {
    const s = listed(d),
      camp = D0.runs?.[d.seq]?.[CAMPAIGN];
    return {
      ...d,
      ...(camp?.unsafe ? { why: camp.held } : planOf(s, D0.runs?.[d.seq]?.[d.person], d, ctx)),
      from: madeFrom(s, d.i)
    };
  });
  /* by all that is known of them, not only by the address written to */
  const optedOut = (who: JobPerson) =>
    noEmail(db, { crmId: crmIdOf(who), handle: handleOf(who), mails: everyMail(who) });
  for (const p of plans) {
    const who = ctx.people.get(p.person),
      old = recordOf(D0, p);
    if (p.stop || !who || who.removed || who.twice || (old && old.dry !== true)) continue;
    if (listed(p).steps[p.i].ch === "out" && (await optedOut(who))) Object.assign(p, { why: OPTED_OUT, skip: true });
  }
  /* the rules of contact on the very address a step goes to: null, or why they refuse it */
  const rules = plans.some(p => !p.why)
    ? await contactRules(db, now)
    : { refusal: () => Promise.reject(new TypeError("the rules of contact were not read")) };
  const refused: (p: GoingPlan) => Promise<Why | null> = async p => {
    const who = ctx.people.get(p.person),
      id = handleOf(who),
      mail = p.channel === "email";
    return !id || !who
      ? "who this is is unknown, so the rules of contact cannot be checked"
      : !mail && handleOfValue(p.to) !== id
        ? "this person's LinkedIn details don't agree"
        : rules.refusal(ruleOf(who, id, mail ? p.to : addressOf(who, "email")), p.seq);
  };
  for (const p of plans) if (!p.why) p.why = await refused(p);
  for (const p of plans) if (!p.why && ruleOn(listed(p), 2) && contactedElsewhere(D0, p, now)) p.why = ELSEWHERE;
  plans.sort(
    (a, b) => dueOf(D0, a) - dueOf(D0, b)
  ); /* one step a person a run: the earliest due goes, the others wait */
  const team = inner((await readDoc(db, "x.team"))?.value)?.rules?.lim ?? {};
  const lim = Object.fromEntries(
    Object.entries(LIMITS).map(([k, v]) => [k, Number.isInteger(team[k]) && team[k] >= 0 ? team[k] : v])
  );
  /* a later step about to go (inside the day's limits and this run's PER_SEND_MAX) asks once whether the person replied */
  const used0 = usedOn(D0, now, zone);
  let going = 0;
  const going1 = new Set();
  for (const p of plans) {
    const k = LIMIT_OF[String(p.ch)] ?? String(p.ch);
    if (p.why || used0[k] >= lim[k] || going >= PER_SEND_MAX || going1.has(p.person)) continue;
    going1.add(p.person);
    used0[k] += 1;
    going += 1;
    if (p.i > 0)
      Object.assign(p, await replyOf(messaging, D0.runs?.[p.seq]?.[p.person], ctx), {
        replyChecked: true,
        replyAt: Date.now()
      });
    if (live && !p.why && p.channel === "invitation") Object.assign(p, await relationOf(messaging, p));
  }
  const on = now.toISOString(),
    at = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`,
    key = (d: DueStep) => `${d.seq}\n${d.person}\n${d.i}`;
  const needsNow = inner((await readDoc(db, "x.needs"))?.value);
  let claimed: GoingPlan[] = [],
    held: (DueStep & { why: Why })[] = [],
    holding = 0,
    skipped = 0;
  let marked = false;
  await updateDoc(db, KEY, V => {
    const D = inner(V),
      mark = (d: DueStep) => D.runs?.[d.seq]?.[d.person];
    marked = false;
    for (const a of asks.accepted) {
      const r = mark(a);
      if (r && r.accepted !== true) {
        r.accepted = true;
        delete r.wait;
        marked = true;
      }
    }
    for (const w of asks.waiting) {
      const r = mark(w);
      if (r) {
        r.held = w.why;
        r.wait = on;
        marked = true;
      }
    }
    const still = new Set(dueSteps(D, now, live, hours).map(key)),
      used = usedOn(D, now, zone);
    claimed = [];
    held = [];
    holding = asks.waiting.length;
    skipped = 0;
    const once = new Set();
    for (const p of plans) {
      const s = D.list.find(x => x.id === p.seq);
      if (!s || !still.has(key(p)) || madeFrom(s, p.i) !== p.from) continue;
      const r = (((D.runs ||= {})[p.seq] ||= {})[p.person] ||= { steps: {} }),
        k = LIMIT_OF[String(p.ch)] ?? String(p.ch);
      const old = r.steps?.[p.i],
        /* nothing goes for this step, now or later: its record says why, and the next one may */
        settled = (ch: string, more: Partial<SentStep>) => {
          delete r.held;
          delete r.wait;
          (r.steps ||= {})[p.i] = { ch, at, on, by: "timer", ...more, dry: false };
          marked = true;
        };
      if (p.skip) {
        if (old && old.dry !== true) continue;
        settled("out", { skipped: OPTED_OUT });
        skipped++;
        continue;
      }
      if (p.stop) r.stopped = "replied"; /* the screen says "Stopped: they replied" (screen-sequences.ts runLine) */
      const why: Why | null = p.why || (used[k] >= lim[k] ? `the team's limit of ${lim[k]} a day is reached` : null);
      if (why) {
        holding++;
        if (r.held !== why) {
          r.held = why;
          held.push({ ...p, why });
        }
        continue;
      }
      if ((old && !(live && old.dry === true)) || needOf(s, Array.isArray(needsNow) ? needsNow : []).why) continue;
      if (
        p.why ||
        claimed.length >= PER_SEND_MAX ||
        (p.i > 0 && !p.replyChecked) ||
        (live && p.channel === "invitation" && !p.relationChecked) ||
        once.has(p.person)
      )
        continue;
      once.add(p.person);
      if (p.already) {
        /* no invitation goes: done, and accepted when they are connected already */
        settled(p.ch, {
          channel: p.channel,
          to: p.to,
          ...(p.account ? { account: p.account } : {}),
          already: p.already
        });
        if (p.already === "connected") r.accepted = true;
        continue;
      }
      used[k] += 1;
      delete r.held;
      delete r.wait;
      (r.steps ||= {})[p.i] = {
        ch: p.ch,
        at,
        on,
        by: "timer",
        channel: p.channel,
        to: p.to,
        ...(p.account ? { account: p.account } : {})
      };
      claimed.push(p);
    }
    return claimed.length || held.length || marked ? V : null;
  });
  for (const p of [...held, ...asks.waiting.filter(w => D0.runs[w.seq][w.person].held !== w.why)])
    console.log(`${LOG} ${p.seq} step ${p.i + 1} held: ${p.why}`);
  /* right before each send, on fresh data: still this claim, this sequence unchanged and active, its need open, the person
     not stopped, inside the window */
  const goes = async (p: GoingPlan) => {
    const D = inner((await readDoc(db, KEY))?.value),
      s = D?.list?.find(x => x.id === p.seq),
      r = D?.runs?.[p.seq]?.[p.person];
    const enrolled =
      D?.enrolled && Object.hasOwn(D.enrolled, p.seq) && Array.isArray(D.enrolled[p.seq])
        ? D.enrolled[p.seq].map(String)
        : [];
    if (
      !s ||
      s.state !== "active" ||
      madeFrom(s, p.i) !== p.from ||
      !enrolled.includes(p.person) ||
      !r ||
      r.stopped ||
      r.steps?.[p.i]?.on !== on ||
      !open(clock(), s)
    )
      return false;
    const needs = inner((await readDoc(db, "x.needs"))?.value);
    if (
      needOf(s, Array.isArray(needs) ? needs : []).why ||
      (await refused(p)) ||
      (ruleOn(s, 2) && contactedElsewhere(D, p, now))
    )
      return false;
    const people = inner(
      (await readDoc(db, "data"))?.value
    )?.people; /* their stage now: Replied or later, they go no further */
    if (
      (Array.isArray(people) ? people : []).some(
        x => x && x.id != null && String(x.id) === p.person && REPLIED.test(str(x.stage))
      )
    )
      return false;
    if (p.i > 0 && !(Number(p.replyAt) >= started) && (await replyOf(messaging, r, ctx))) return false;
    const who = ctx.people.get(p.person);
    if (p.channel === "email" && (!who || (await optedOut(who)))) return false;
    if (!p.account) return true; /* a dry run goes from no account */
    const lines = await accountsOf(db, ctx.owners.get(String(s.owner))?.member);
    return lines.some(
      a =>
        a.product === PRODUCT_OF[p.channel] &&
        a.messagingAccountId === p.account &&
        a.state === "connected" &&
        !a.sample
    );
  };
  const sent: DueStep[] = [],
    failed: (DueStep & { failed: string })[] = [],
    dryRuns: DueStep[] = [],
    late: DueStep[] = [],
    waiting: (DueStep & { why: string })[] = [];
  for (const p of claimed) {
    const may = await goes(p).catch(e => {
      console.log(`${LOG} ${p.seq} step ${p.i + 1} back to wait: a check failed (${faultOf(e).code ?? "no code"})`);
      return false;
    });
    if (!may) {
      late.push(p);
      continue;
    }
    try {
      ((
        await messaging.send({
          channel: p.channel,
          to: p.to,
          text: p.text,
          ...(p.account ? { account: p.account } : {})
        })
      ).state === "sent"
        ? sent
        : dryRuns
      ).push(p);
    } catch (e) {
      if (faultOf(e).code === "not-yet") waiting.push({ ...p, why: String(faultOf(e).message).split("\n")[0] });
      else
        failed.push({ ...p, failed: String(e instanceof Error ? e.message : e).split("\n")[0] || "the send failed" });
    }
  }
  for (const p of waiting)
    if (D0.runs?.[p.seq]?.[p.person]?.held !== p.why) console.log(`${LOG} ${p.seq} step ${p.i + 1} held: ${p.why}`);
  if (claimed.length) {
    await updateDoc(db, KEY, V => {
      const D = inner(V);
      for (const p of waiting) {
        const r = D.runs[p.seq][p.person];
        if (recordOf(D, p)?.on === on) {
          delete r.steps[p.i];
          Object.assign(r, { held: p.why, wait: on });
        }
      }
      for (const p of sent) {
        const r = recordOf(D, p);
        if (r && r.on === on) r.dry = false;
      }
      for (const p of dryRuns) {
        const r = recordOf(D, p);
        if (r && r.on === on) r.dry = true;
      }
      for (const p of failed) {
        const r = recordOf(D, p);
        if (r && r.on === on) r.failed = p.failed;
      }
      for (const p of late) {
        if (recordOf(D, p)?.on === on) delete D.runs[p.seq][p.person].steps[p.i];
      }
      for (const id of new Set(sent.map(p => p.seq))) {
        const s = D.list?.find(x => x.id === id);
        if (s) s.sent = sentOf(D, id);
      }
      return V;
    });
  }
  const dry = dryRuns.length;
  const note =
    `${due.length} step${due.length === 1 ? "" : "s"} due: ${dry} dry run, ${sent.length} sent, ${holding + waiting.length} held${skipped ? `, ${skipped} skipped` : ""}${late.length ? `, ${late.length} back to wait` : ""}` +
    (failed.length ? `; failed: ${failed.map(p => `${p.seq} step ${p.i + 1}: ${p.failed}`).join("; ")}` : "");
  return { ok: failed.length === 0, note };
}
