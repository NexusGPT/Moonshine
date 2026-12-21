/* The two readings of the Inbox (J16.3, J16.5; caller: public/app/ui/screen-inbox.js).

   POST /api/v3/ai/inbox
     { kind: "reply", reply, thread?: [{ from: "us"|"them", text, at }], needs?: [{ id, title, client?, place? }], channel?, files?: [label] }
       -> step read-reply      -> { kind: "reply", reading: { kind, needId, nextStep: { action, text, date }, language }, sample }
     { kind: "application", lines: [text], needs: [{ id, title, criteria: [{ id, kind: "must"|"nice", question, levels?: [{ s, t }] }] }] }
       -> step fit-application -> { kind: "application", need: { id, title } | null, marks, score, reason, sample }

   Each reading is one AI step through the step runner (_ai-map.mjs askStep: server/ai/step.mjs runStep and the runner
   the settings name); `sample` is true when the canned runner answered with a sample. The step gets only the fields
   named above (no picture, no birth date, nothing else of the body). A mark reads 10 or 0 for a must-have (answer) and
   its level for a nice-to-have; `score` is the mean of the readings, 0 to 10, one decimal; null when no need is kept.
   Who may call: a signed-in person or the app's own token, else 401. A wrong body 400; a failing, late or malformed
   step 503 `unavailable` with a plain reason. A sample that names a need or a criterion this request does not hold is
   mapped onto the request (shapeSampleReading, shapeSampleFit) and answers 200 with sample true. No request body is logged. */

import { resolveCaller } from "../../identity/caller.mjs";
import { askStep, stepReason } from "./_ai-map.mjs";

export const INBOX_LIMITS = Object.freeze({
  textChars: 20000,
  thread: 50,
  needs: 20,
  files: 20,
  lines: 300,
  lineChars: 1000,
  fitNeeds: 5,
  criteria: 12,
  allCriteria: 40,
  questionChars: 400,
  levels: 11,
  levelTextChars: 200
});
const TIMEOUT_MS = 45000; /* writer-wait W6: docs/CONSTANTS.md row 28 */
const LOG = "[app:v3-ai] inbox";
const KINDS = [
  "stop",
  "auto_reply",
  "first_contact",
  "wrong_person",
  "question",
  "interested",
  "not_now",
  "not_interested",
  "unclear"
];
const ACTIONS = [
  "answer",
  "propose_call",
  "send_details",
  "review_cv",
  "prepare_meeting",
  "wait",
  "close",
  "stop",
  "fix_record",
  "add_to_need",
  "read_yourself"
];
const today = () => new Date().toISOString().slice(0, 10);
const str = v => (typeof v === "string" ? v.trim() : "");
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const bad = (field, message) => ({ field, message });

async function caller(ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/* ---- read-reply ---- */

/** The request of a reply, checked: null or { field, message }. */
export function checkReplyBody(b) {
  const L = INBOX_LIMITS;
  if (typeof b.reply !== "string") return bad("reply", "reply is a text (it may be empty)");
  if (b.reply.length > L.textChars) return bad("reply", `reply is at most ${L.textChars} characters`);
  const thread = b.thread ?? [];
  if (!Array.isArray(thread) || thread.length > L.thread)
    return bad("thread", `thread is a list of at most ${L.thread} messages`);
  if (
    thread.some(
      m =>
        !isObj(m) || (m.from !== "us" && m.from !== "them") || typeof m.text !== "string" || m.text.length > L.textChars
    )
  )
    return bad("thread", 'each message of thread has from ("us" or "them") and a text');
  const needs = b.needs ?? [];
  if (!Array.isArray(needs) || needs.length > L.needs)
    return bad("needs", `needs is a list of at most ${L.needs} needs`);
  if (needs.some(n => !isObj(n) || !str(n.id) || !str(n.title))) return bad("needs", "each need has an id and a title");
  const files = b.files ?? [];
  if (!Array.isArray(files) || files.length > L.files || files.some(f => typeof f !== "string" || f.length > 200))
    return bad("files", `files is a list of at most ${L.files} labels`);
  if (b.channel != null && (typeof b.channel !== "string" || b.channel.length > 40))
    return bad("channel", "channel is a short text");
  return null;
}

/** The step's input: only these six fields. */
export function readReplyInput(b, day) {
  return {
    reply: b.reply,
    thread: (b.thread ?? []).map(m => ({ from: m.from, text: m.text, at: typeof m.at === "string" ? m.at : null })),
    needs: (b.needs ?? []).map(n => ({
      id: str(n.id),
      title: str(n.title),
      client: str(n.client) || null,
      place: str(n.place) || null
    })),
    channel: str(b.channel) || "email",
    today: day,
    files: [...(b.files ?? [])]
  };
}

/** The step's reading, checked: { reading } or { fault }. */
export function mapReading(out, input) {
  if (!KINDS.includes(out.kind)) return { fault: "kind is not one of the nine kinds" };
  const ns = out.next_step;
  if (!isObj(ns) || !ACTIONS.includes(ns.action)) return { fault: "next_step.action is not one of the eleven actions" };
  const needId = out.need_id ?? null;
  if (needId !== null && !input.needs.some(n => n.id === needId))
    return { fault: "need_id is not one of the needs asked" };
  const date = typeof ns.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ns.date) ? ns.date : null;
  const language = ["fr", "nl", "en", "other"].includes(out.language) ? out.language : null;
  return { reading: { kind: out.kind, needId, nextStep: { action: ns.action, text: str(ns.text), date }, language } };
}

/* ---- fit-application ---- */

/** The request of an application, checked: null or { field, message }. */
export function checkApplicationBody(b) {
  const L = INBOX_LIMITS;
  if (
    !Array.isArray(b.lines) ||
    b.lines.length > L.lines ||
    b.lines.some(x => typeof x !== "string" || x.length > L.lineChars)
  )
    return bad("lines", `lines is a list of at most ${L.lines} texts of at most ${L.lineChars} characters`);
  if (!Array.isArray(b.needs) || b.needs.length > L.fitNeeds)
    return bad("needs", `needs is a list of at most ${L.fitNeeds} needs`);
  let all = 0;
  for (const n of b.needs) {
    if (!isObj(n) || !str(n.id) || !str(n.title)) return bad("needs", "each need has an id and a title");
    if (!Array.isArray(n.criteria) || !n.criteria.length || n.criteria.length > L.criteria)
      return bad("needs", `each need has 1 to ${L.criteria} criteria`);
    all += n.criteria.length;
    for (const c of n.criteria) {
      if (!isObj(c) || !str(c.id) || (c.kind !== "must" && c.kind !== "nice"))
        return bad("needs", 'each criterion has an id and a kind, "must" or "nice"');
      if (!str(c.question) || c.question.length > L.questionChars)
        return bad("needs", `each criterion has a question of 1 to ${L.questionChars} characters`);
      const levels = c.levels ?? [];
      if (!Array.isArray(levels) || levels.length > L.levels || (c.kind === "nice" && levels.length < 2))
        return bad("needs", "a nice-to-have has 2 to 11 level texts");
      if (
        levels.some(
          l => !isObj(l) || !Number.isInteger(l.s) || l.s < 1 || l.s > 10 || !str(l.t) || l.t.length > L.levelTextChars
        )
      )
        return bad("needs", "each level has s, a whole number from 1 to 10, and a text t");
    }
  }
  if (all > L.allCriteria) return bad("needs", `at most ${L.allCriteria} criteria over all needs`);
  return null;
}

/** The step's input: only lines (numbered "1. ..."), needs and today. */
export function fitApplicationInput(b, day) {
  return {
    lines: b.lines
      .map(x => x.trim())
      .filter(Boolean)
      .map((x, i) => `${i + 1}. ${x}`),
    needs: b.needs.map(n => ({
      id: str(n.id),
      title: str(n.title),
      criteria: n.criteria.map(c => ({
        id: str(c.id),
        kind: c.kind,
        question: str(c.question),
        levels: c.kind === "nice" ? c.levels.map(l => ({ s: l.s, t: str(l.t) })) : []
      }))
    })),
    today: day
  };
}

/** The step's fit, checked and scored: { answer } or { fault }. */
export function mapFit(out, input) {
  const reason = str(out.reason);
  if (out.need_id == null) return { answer: { need: null, marks: [], score: null, reason } };
  const need = input.needs.find(n => n.id === out.need_id);
  if (!need) return { fault: "need_id is not one of the needs asked" };
  const marks = Array.isArray(out.marks) ? out.marks : [];
  if (marks.length !== need.criteria.length) return { fault: "the marks do not cover each criterion of the need once" };
  const nLines = input.lines.length;
  const shown = [];
  for (const c of need.criteria) {
    const m = marks.find(x => x?.criterion_id === c.id);
    if (!m || typeof m.answer !== "boolean" || !Number.isInteger(m.level) || m.level < 1 || m.level > 10)
      return { fault: "a mark is missing or outside its type or range" };
    const line = Number.isInteger(m.line) && m.line >= 1 && m.line <= nLines ? m.line : null;
    shown.push({
      criterionId: c.id,
      question: c.question,
      kind: c.kind,
      answer: m.answer,
      level: m.level,
      line,
      reading: c.kind === "must" ? (m.answer ? 10 : 0) : m.level
    });
  }
  const score = Math.round((shown.reduce((a, m) => a + m.reading, 0) / shown.length) * 10) / 10;
  return { answer: { need: { id: need.id, title: need.title }, marks: shown, score, reason } };
}

/* ---- a sample shaped to the request ---- */

/** A sample reading (the canned runner's case) mapped onto this request: a need_id the request does not hold becomes
    the first need asked, or null when none was asked. */
export function shapeSampleReading(out, input) {
  const o = isObj(out) ? out : {};
  const named = input.needs.some(n => n.id === o.need_id);
  return { ...o, need_id: o.need_id == null || named ? (o.need_id ?? null) : (input.needs[0]?.id ?? null) };
}

/** A sample fit (the canned runner's case) mapped onto this request: the first need asked, its criteria in order,
    each with the sample's mark at the same place (taken again from the first when the need has more criteria);
    no need when none was asked. A line outside this application's lines reads as none. */
export function shapeSampleFit(out, input) {
  const o = isObj(out) ? out : {};
  const need = input.needs[0];
  if (!need) return { need_id: null, marks: [], reason: str(o.reason) };
  const pool = (Array.isArray(o.marks) ? o.marks : []).filter(
    m => isObj(m) && typeof m.answer === "boolean" && Number.isInteger(m.level) && m.level >= 1 && m.level <= 10
  );
  const marks = need.criteria.map((c, i) => {
    const m = pool.length ? pool[i % pool.length] : { answer: false, level: 1, line: null };
    return {
      criterion_id: c.id,
      answer: m.answer,
      level: m.level,
      line: Number.isInteger(m.line) && m.line <= input.lines.length ? m.line : null
    };
  });
  return { need_id: need.id, marks, reason: str(o.reason) };
}

async function ask(ctx, step, input) {
  try {
    return await askStep(step, input, TIMEOUT_MS);
  } catch (err) {
    const reason = stepReason(err, step, TIMEOUT_MS);
    console.error(`${LOG} req=${ctx.requestId} ${step}: ${reason}`);
    ctx.fail("unavailable", reason);
  }
}

function refuse(ctx, step, fault) {
  console.error(`${LOG} req=${ctx.requestId} ${step}: refused, ${fault}`);
  ctx.fail("unavailable", `the AI step ${step} answered outside its form: ${fault}`);
}

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai/inbox",
    handler: async ctx => {
      await caller(ctx);
      const b = await ctx.readJson();
      if (!isObj(b)) ctx.fail("invalid", "the body is an object");
      if (b.kind === "reply") {
        const no = checkReplyBody(b);
        if (no) ctx.fail("invalid", no.message, no.field);
        const input = readReplyInput(b, today());
        const { output, sample } = await ask(ctx, "read-reply", input);
        let m = mapReading(output, input);
        if (m.fault && sample) m = mapReading(shapeSampleReading(output, input), input);
        if (m.fault) refuse(ctx, "read-reply", m.fault);
        return { kind: "reply", reading: m.reading, sample };
      }
      if (b.kind === "application") {
        const no = checkApplicationBody(b);
        if (no) ctx.fail("invalid", no.message, no.field);
        const input = fitApplicationInput(b, today());
        const { output, sample } = await ask(ctx, "fit-application", input);
        let m = mapFit(output, input);
        if (m.fault && sample) {
          m = mapFit(shapeSampleFit(output, input), input);
          console.error(
            `${LOG} req=${ctx.requestId} fit-application: sample shaped to the request, ${input.needs.length} need(s) asked`
          );
        }
        if (m.fault) refuse(ctx, "fit-application", m.fault);
        return { kind: "application", ...m.answer, sample };
      }
      ctx.fail("invalid", 'kind is "reply" or "application"', "kind");
    }
  }
];
