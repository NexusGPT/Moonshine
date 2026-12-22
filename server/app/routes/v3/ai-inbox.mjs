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

/** @import { Ctx } from "../../router.mjs" */
import { resolveCaller } from "../../identity/caller.mjs";
import { z } from "zod";
import { bodyOf } from "../_body.mjs";
import { askStep, stepReason } from "./_ai-map.mjs";

/** What a step answered: the fields are read one by one. @typedef {{ [key: string]: unknown }} Raw */
/** @typedef {ReturnType<typeof readReplyInput>} ReplyInput */
/** @typedef {ReturnType<typeof fitApplicationInput>} FitInput */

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
/** @type {readonly unknown[]} */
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
/** @type {readonly unknown[]} */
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
/** @param {unknown} v */
const str = v => (typeof v === "string" ? v.trim() : "");
/** @param {unknown} v @returns {v is Raw} */
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/* ---- read-reply ---- */

/** The request of a reply, checked: null or { field, message }. */
const IL = INBOX_LIMITS;
const filledText = (/** @type {string} */ error) => z.string({ error }).refine(v => v.trim() !== "", { error });
const NEED = "each need has an id and a title";
const THREAD_LIST = `thread is a list of at most ${IL.thread} messages`;
const THREAD_ITEM = 'each message of thread has from ("us" or "them") and a text';
const NEEDS_LIST = `needs is a list of at most ${IL.needs} needs`;
const FILES = `files is a list of at most ${IL.files} labels`;
const LINES = `lines is a list of at most ${IL.lines} texts of at most ${IL.lineChars} characters`;
const FIT_NEEDS = `needs is a list of at most ${IL.fitNeeds} needs`;
const CRITERIA = `each need has 1 to ${IL.criteria} criteria`;
const CRITERION = 'each criterion has an id and a kind, "must" or "nice"';
const QUESTION = `each criterion has a question of 1 to ${IL.questionChars} characters`;
const LEVELS = "a nice-to-have has 2 to 11 level texts";
const LEVEL = "each level has s, a whole number from 1 to 10, and a text t";

/** A reply to read: the reply, the thread before it, the needs it may be about. */
const replyBodySchema = z.looseObject({
  kind: z.literal("reply"),
  reply: z
    .string({ error: "reply is a text (it may be empty)" })
    .max(IL.textChars, { error: `reply is at most ${IL.textChars} characters` }),
  thread: z
    .array(
      z.looseObject(
        {
          from: z.enum(["us", "them"], { error: THREAD_ITEM }),
          text: z.string({ error: THREAD_ITEM }).max(IL.textChars, { error: THREAD_ITEM })
        },
        { error: THREAD_ITEM }
      ),
      { error: THREAD_LIST }
    )
    .max(IL.thread, { error: THREAD_LIST })
    .nullish(),
  needs: z
    .array(z.looseObject({ id: filledText(NEED), title: filledText(NEED) }, { error: NEED }), { error: NEEDS_LIST })
    .max(IL.needs, { error: NEEDS_LIST })
    .nullish(),
  files: z
    .array(z.string({ error: FILES }).max(200, { error: FILES }), { error: FILES })
    .max(IL.files, { error: FILES })
    .nullish(),
  channel: z.string({ error: "channel is a short text" }).max(40, { error: "channel is a short text" }).nullish()
});

/** An application to fit: the lines of the person and the needs to fit them to, with their criteria. */
const applicationBodySchema = z.looseObject({
  kind: z.literal("application"),
  lines: z
    .array(z.string({ error: LINES }).max(IL.lineChars, { error: LINES }), { error: LINES })
    .max(IL.lines, { error: LINES }),
  needs: z
    .array(
      z.looseObject(
        {
          id: filledText(NEED),
          title: filledText(NEED),
          criteria: z
            .array(
              z
                .looseObject(
                  {
                    id: filledText(CRITERION),
                    kind: z.enum(["must", "nice"], { error: CRITERION }),
                    question: filledText(QUESTION).max(IL.questionChars, { error: QUESTION }),
                    levels: z
                      .array(
                        z.looseObject(
                          {
                            s: z.int({ error: LEVEL }).min(1, { error: LEVEL }).max(10, { error: LEVEL }),
                            t: filledText(LEVEL).max(IL.levelTextChars, { error: LEVEL })
                          },
                          { error: LEVEL }
                        ),
                        { error: LEVELS }
                      )
                      .max(IL.levels, { error: LEVELS })
                      .nullish()
                  },
                  { error: CRITERION }
                )
                // a nice-to-have is fitted on its levels: it needs two of them
                .refine(c => c.kind !== "nice" || (c.levels ?? []).length >= 2, { error: LEVELS, path: ["levels"] }),
              { error: CRITERIA }
            )
            .min(1, { error: CRITERIA })
            .max(IL.criteria, { error: CRITERIA })
        },
        { error: NEED }
      ),
      { error: FIT_NEEDS }
    )
    .max(IL.fitNeeds, { error: FIT_NEEDS })
    .refine(needs => needs.reduce((all, n) => all + n.criteria.length, 0) <= IL.allCriteria, {
      error: `at most ${IL.allCriteria} criteria over all needs`
    })
});

/** The body of the inbox route: a reply to read, or an application to fit. */
export const inboxBodySchema = z.custom(isObj, { error: "the body is an object" }).pipe(
  z.discriminatedUnion("kind", [replyBodySchema, applicationBodySchema], {
    error: 'kind is "reply" or "application"'
  })
);
/** @typedef {z.infer<typeof inboxBodySchema>} InboxBody */

/** The step's input: only these six fields. */
export function readReplyInput(/** @type {z.infer<typeof replyBodySchema>} */ b, /** @type {string} */ day) {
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
export function mapReading(/** @type {Raw} */ out, /** @type {ReplyInput} */ input) {
  if (!KINDS.includes(out.kind)) return { fault: "kind is not one of the nine kinds" };
  const ns = out.next_step;
  if (!isObj(ns) || !ACTIONS.includes(ns.action)) return { fault: "next_step.action is not one of the eleven actions" };
  const needId = out.need_id ?? null;
  if (needId !== null && !input.needs.some(n => n.id === needId))
    return { fault: "need_id is not one of the needs asked" };
  const date = typeof ns.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ns.date) ? ns.date : null;
  const language =
    typeof out.language === "string" && ["fr", "nl", "en", "other"].includes(out.language) ? out.language : null;
  return { reading: { kind: out.kind, needId, nextStep: { action: ns.action, text: str(ns.text), date }, language } };
}

/* ---- fit-application ---- */

/** The request of an application, checked: null or { field, message }. */

/** The step's input: only lines (numbered "1. ..."), needs and today. */
export function fitApplicationInput(/** @type {z.infer<typeof applicationBodySchema>} */ b, /** @type {string} */ day) {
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
        levels: c.kind === "nice" ? (c.levels ?? []).map(l => ({ s: l.s, t: str(l.t) })) : []
      }))
    })),
    today: day
  };
}

/** The step's fit, checked and scored: { answer } or { fault }. */
export function mapFit(/** @type {Raw} */ out, /** @type {FitInput} */ input) {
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
export function shapeSampleReading(/** @type {unknown} */ out, /** @type {ReplyInput} */ input) {
  const o = isObj(out) ? out : {};
  const named = input.needs.some(n => n.id === o.need_id);
  return { ...o, need_id: o.need_id == null || named ? (o.need_id ?? null) : (input.needs[0]?.id ?? null) };
}

/** A sample fit (the canned runner's case) mapped onto this request: the first need asked, its criteria in order,
    each with the sample's mark at the same place (taken again from the first when the need has more criteria);
    no need when none was asked. A line outside this application's lines reads as none. */
export function shapeSampleFit(/** @type {unknown} */ out, /** @type {FitInput} */ input) {
  const o = isObj(out) ? out : {};
  const need = input.needs[0];
  if (!need) return { need_id: null, marks: [], reason: str(o.reason) };
  const pool = (Array.isArray(o.marks) ? o.marks : []).filter(
    m =>
      isObj(m) &&
      typeof m.answer === "boolean" &&
      typeof m.level === "number" &&
      Number.isInteger(m.level) &&
      m.level >= 1 &&
      m.level <= 10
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

async function ask(/** @type {Ctx} */ ctx, /** @type {string} */ step, /** @type {Raw} */ input) {
  try {
    return await askStep(step, input, TIMEOUT_MS);
  } catch (err) {
    const reason = stepReason(err, step, TIMEOUT_MS);
    console.error(`${LOG} req=${ctx.requestId} ${step}: ${reason}`);
    ctx.fail("unavailable", reason);
  }
}

function refuse(/** @type {Ctx} */ ctx, /** @type {string} */ step, /** @type {string} */ fault) {
  console.error(`${LOG} req=${ctx.requestId} ${step}: refused, ${fault}`);
  ctx.fail("unavailable", `the AI step ${step} answered outside its form: ${fault}`);
}

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai/inbox",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const b = await bodyOf(ctx, inboxBodySchema);
      if (b.kind === "reply") {
        const input = readReplyInput(b, today());
        const { output, sample } = await ask(ctx, "read-reply", input);
        let m = mapReading(output, input);
        if (m.fault && sample) m = mapReading(shapeSampleReading(output, input), input);
        if (m.fault) refuse(ctx, "read-reply", m.fault);
        return { kind: "reply", reading: m.reading, sample };
      }
      if (b.kind === "application") {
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
    }
  }
];
