/* Invented data only: every answer below is made up for tests; no real person, company, key or address. */
/* Mock Nexus platform for foundations journeys — intercepts the nexus() fetch
   boundary and returns canned JSON, so the async server helpers run end-to-end with
   NO real creds. Serves these seams:
     · POST /api/public/v1/skills/tasks/:id/execute  → a task output (runAiTask, app runTask)
         - input with `needText`     → the app read-need answer (mockReadNeed)
         - input with `profileLines` → the app judge-profile answer (mockJudgeProfile)
         - any other input           → the starter's canned { value: MOCK_ENRICH_VALUE }
         - task id starting `refuse-` → 422 with a real-shaped error body
         - task id starting `echo-key-` → 400 whose message echoes the received key
     · POST /api/public/v1/deployments/:id/chat-session → a browser chat-session token
     · POST /api/public/v1/tools/:id/execute
         - action google_cloud-run-query → a tiny in-memory event log so
           RemoteStore.sync()/warehouse loadSince behave against real SQL shapes
         - action `mock-upstream-error`  → success envelope carrying result.os[] error
         - action `mock-pipedream-failure` → success envelope with the failure as a string
         - tool id starting `refuse-`    → 400 with a real-shaped error body
         - any other action              → result [ { action, input, echo: true }, … ]
   Plus a control route:
     · POST /__inject { op, args }  → append an EXTERNAL writer's event (bumps seq)
   Every request is recorded in `calls` ({ method, path, apiKeyPresent, apiKeyMatches,
   body }); the key itself is never stored, logged or echoed.
   Envelopes mirror production: task → {success,data:{output}}, tool →
   {success,data:{success,toolId,action,result}}, error → {success:false,error:{code,message}}. */

import http from "node:http";
import { portOf } from "../../server/port-of.ts";

export const MOCK_ENRICH_VALUE = "MOCK_ENRICH_VALUE";

// The eight factors a judge-profile answer marks, in the order the answer lists them.
export const MOCK_FACTORS = [
  "experience",
  "studies",
  "languages",
  "location",
  "certifications",
  "sector",
  "seniority",
  "availability"
];

const STOP = new Set([
  "with",
  "from",
  "that",
  "this",
  "years",
  "year",
  "least",
  "other",
  "equivalent",
  "field",
  "work"
]);
const RELEVANT_ROLE = /contract|claim|procure|commercial|legal/i;
const SECTOR_WORDS = /infrastructure|energy|grid|substation|rail|cable|transmission/i;

/* read-need: a fixed answer. The J1 need text (it names the role "Contract & Claim
   Manager" and asks for five years) gets its two must-haves and its two conditions;
   a text with no letters gets noNeed; any other text gets one small assumed answer. */
export function mockReadNeed(input) {
  const needText = String(input?.needText ?? "");
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(input?.today ?? ""))
    ? String(input.today)
    : new Date().toISOString().slice(0, 10);
  if (!/[a-z]{3,}/i.test(needText)) {
    return { noNeed: true, title: null, criteria: [], conditions: [], questions: [] };
  }
  if (needText.includes("Contract & Claim Manager") && /five years/i.test(needText)) {
    const year = Number(today.slice(0, 4));
    const deadlineYear = today.slice(5) > "12-11" ? year + 1 : year;
    const pick = re => (needText.match(re) ?? [null])[0];
    return {
      noNeed: false,
      title: "Contract & Claim Manager",
      criteria: [
        {
          text: "Master, technical, commercial or legal, or equivalent",
          what: "A master in a technical, commercial or legal field, or the same level through experience.",
          priority: "must-have",
          factor: "studies",
          origin: "stated",
          quote: pick(/Master in a technical, commercial or legal field, or equivalent by experience/)
        },
        {
          text: "5 years in contract or claim management",
          what: "Past roles in contract or claim management that add up to five years or more.",
          priority: "must-have",
          factor: "experience",
          origin: "stated",
          quote: pick(/At least five years of experience in contract management, claim management[^\n]*/)
        }
      ],
      conditions: [
        {
          text: "Submit profiles by 11 December",
          kind: "deadline",
          date: `${deadlineYear}-12-11`,
          quote: pick(/Deadline to submit: 11 December/)
        },
        {
          text: "At most two profiles per supplier",
          kind: "other",
          date: null,
          quote: pick(/Maximum two profiles per supplier/)
        }
      ],
      questions: ["Which start date does the client expect?"]
    };
  }
  return {
    noNeed: false,
    title: "Role to confirm",
    criteria: [
      {
        text: "3 years of relevant experience",
        what: "Past roles in the same kind of work that add up to three years or more.",
        priority: "nice-to-have",
        factor: "experience",
        origin: "assumed",
        quote: null
      }
    ],
    conditions: [],
    questions: ["Which role and which experience does the client ask for?"]
  };
}

const monthIndex = ym => {
  const m = String(ym).match(/^(\d{4})-(\d{2})/);
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
};

/* judge-profile: a fixed rule over the profile lines (no randomness).
   - relevant years: the months of every "experience:" line whose text names contract,
     claim, procurement, commercial or legal work, from its start to its end ("present"
     = asOf), summed, divided by 12.
   - factor marks, in FACTORS order:
       experience     relevant years ≥10 → 4, ≥5 → 3, ≥2 → 2, >0 → 1, else null
       studies        an "education:" line with "master"/"msc" → 4, "bachelor" → 2, other → 1, none → null
       languages      "language:" lines ≥3 → 4, 2 → 3, 1 → 2, none → null
       location       a "location:" line naming Belgium → 3, another → 1, none → null
       certifications "certification:" lines ≥2 → 4, 1 → 3, none → null
       sector         lines naming infrastructure/energy/grid/substation/rail/cable/transmission ≥3 → 4, ≥1 → 2, none → null
       seniority      a headline or experience line with senior/lead/head/director → 4, with manager → 3, any experience → 1, none → null
       availability   a line with "open to" → 3, else null
   - marks per criterion: factor experience → met when relevant years ≥ the first number
     of the criterion text (5 when none), likely when > 0, else not stated; factor studies
     → met on an education line with master/msc, else not stated; any other criterion →
     met on the first line holding one of its words of 5+ letters, else not stated.
   - traits: up to 2, one per FIDIC / NEC4 mention. reasonLine: years and degree. */
export function mockJudgeProfile(input) {
  const lines = (input?.profileLines ?? []).map(String);
  const asOf = /^\d{4}-\d{2}/.test(String(input?.asOf ?? ""))
    ? String(input.asOf)
    : new Date().toISOString().slice(0, 10);
  const part = name => lines.filter(l => l.toLowerCase().startsWith(`${name}:`));
  const experience = part("experience");
  const relevant = experience.filter(l => RELEVANT_ROLE.test(l));
  let months = 0;
  for (const l of relevant) {
    const m = l.match(/(\d{4}-\d{2}) to (\d{4}-\d{2}|present)/);
    if (!m) continue;
    const start = monthIndex(m[1]);
    const end = m[2] === "present" ? monthIndex(asOf) : monthIndex(m[2]);
    if (start !== null && end !== null && end >= start) months += end - start + 1;
  }
  const years = Math.floor(months / 12);
  const education = part("education");
  const masterLine = education.find(l => /master|msc/i.test(l)) ?? null;
  const bachelorLine = education.find(l => /bachelor/i.test(l)) ?? null;
  const languages = part("language");
  const location = part("location")[0] ?? null;
  const certs = part("certification");
  const sector = lines.filter(l => SECTOR_WORDS.test(l));
  const seniorityPool = [...part("headline"), ...experience];
  const seniorLine = seniorityPool.find(l => /\b(senior|lead|head|director)\b/i.test(l)) ?? null;
  const managerLine = seniorityPool.find(l => /manager/i.test(l)) ?? null;
  const openLine = lines.find(l => /open to/i.test(l)) ?? null;

  const fm = (mark, basisLine?) => (mark === null ? { mark: null, basisLine: null } : { mark, basisLine });
  const byFactor = {
    experience: fm(years >= 10 ? 4 : years >= 5 ? 3 : years >= 2 ? 2 : months > 0 ? 1 : null, relevant[0] ?? null),
    studies: masterLine
      ? fm(4, masterLine)
      : bachelorLine
        ? fm(2, bachelorLine)
        : education[0]
          ? fm(1, education[0])
          : fm(null),
    languages: fm(
      languages.length >= 3 ? 4 : languages.length === 2 ? 3 : languages.length === 1 ? 2 : null,
      languages[0] ?? null
    ),
    location: location ? fm(/belgium/i.test(location) ? 3 : 1, location) : fm(null),
    certifications: fm(certs.length >= 2 ? 4 : certs.length === 1 ? 3 : null, certs[0] ?? null),
    sector: fm(sector.length >= 3 ? 4 : sector.length >= 1 ? 2 : null, sector[0] ?? null),
    seniority: seniorLine
      ? fm(4, seniorLine)
      : managerLine
        ? fm(3, managerLine)
        : experience[0]
          ? fm(1, experience[0])
          : fm(null),
    availability: fm(openLine ? 3 : null, openLine)
  };
  const factorMarks = MOCK_FACTORS.map(factor => ({ factor, ...byFactor[factor] }));

  const marks = (input?.criteria ?? []).map(c => {
    const text = String(c?.text ?? "");
    let status = "not stated";
    let profileLine: string | null = null;
    if (c?.factor === "experience") {
      const need = Number((text.match(/\d+/) ?? ["5"])[0]);
      if (years >= need) [status, profileLine] = ["met", relevant[0]];
      else if (months > 0) [status, profileLine] = ["likely", relevant[0]];
    } else if (c?.factor === "studies") {
      if (masterLine) [status, profileLine] = ["met", masterLine];
    } else {
      const words = text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(w => w.length >= 5 && !STOP.has(w));
      const hit = lines.find(l => words.some(w => l.toLowerCase().includes(w)));
      if (hit) [status, profileLine] = ["met", hit];
    }
    return { criterionId: String(c?.id ?? ""), status, profileLine };
  });

  const traits: { trait: string; basisLine: string }[] = [];
  const fidic = lines.find(l => /FIDIC/.test(l));
  if (fidic) traits.push({ trait: "FIDIC contracts", basisLine: fidic });
  const nec = lines.find(l => /NEC4/.test(l));
  if (nec) traits.push({ trait: "NEC4 contracts", basisLine: nec });

  const degree = masterLine ? "master degree" : bachelorLine ? "bachelor degree" : "no degree stated";
  const reasonLine = `${years} years in contract, claim or procurement work; ${degree}.`;
  return { marks, traits, factorMarks, reasonLine };
}

type Input = { query?: string; needText?: string; profileLines?: string[] };
type Body = {
  args?: string[];
  op?: string;
  content?: string;
  chatId?: string;
  action?: string;
  input?: Input | string;
};

export function startMockNexus({
  taskDelayMs = 400,
  port = 0,
  apiKey
}: {
  taskDelayMs?: number;
  port?: number;
  apiKey?: string;
} = {}) {
  const events: { seq: number; ts: string; op: string; args: string }[] = []; // args = base64 json
  const calls: {
    method: string | undefined;
    path: string;
    apiKeyPresent: boolean;
    apiKeyMatches: boolean | null;
    body: Body;
  }[] = []; // { method, path, apiKeyPresent, apiKeyMatches, body }
  const nextSeq = () => (events.length ? Math.max(...events.map(e => e.seq)) : 0) + 1;
  const sessions = new Map<string, { messages: { type: string; content: string }[] }>(); // sessionId → { messages: [{type, content}] }
  let sid = 0;
  let chatSeq = 0;

  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    let body: Body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      body = {};
    }
    const url = new URL(req.url ?? "", "http://x");
    const send = (status, o) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(o));
    };
    const json = o => send(200, o);
    const refuse = (status, code, message) => send(status, { success: false, error: { code, message } });

    const headerKey = req.headers["api-key"];
    calls.push({
      method: req.method,
      path: url.pathname,
      apiKeyPresent: typeof headerKey === "string" && headerKey.length > 0,
      apiKeyMatches: apiKey ? headerKey === apiKey : null,
      body
    });

    // control — inject an external writer's event (as the generation webhook would)
    if (url.pathname === "/__inject" && req.method === "POST") {
      const seq = nextSeq();
      const argsFull = [new Date().toISOString(), ...(body.args ?? [])];
      events.push({
        seq,
        ts: new Date().toISOString(),
        op: String(body.op),
        args: Buffer.from(JSON.stringify(argsFull), "utf8").toString("base64")
      });
      return json({ ok: true, seq });
    }

    // the key check (only when the mock was started with one): the real 401 shape
    if (apiKey && headerKey !== apiKey) return refuse(401, "UNAUTHORIZED", "Invalid or missing API key");

    // emulator session proxy (emulatorChat): create → send (appends an AI turn) → poll
    let m2;
    if ((m2 = url.pathname.match(/\/emulator\/[^/]+\/sessions$/)) && req.method === "POST") {
      const id = `sess_${++sid}`;
      sessions.set(id, { messages: [] });
      return json({ success: true, data: { id } });
    }
    if ((m2 = url.pathname.match(/\/emulator\/[^/]+\/sessions\/([^/]+)\/messages$/)) && req.method === "POST") {
      const sess = sessions.get(m2[1]);
      if (sess) {
        sess.messages.push({ type: "USER", content: body?.content ?? "" });
        sess.messages.push({ type: "AI", content: `mock reply to: ${body?.content ?? ""}` });
      }
      return json({ success: true, data: { debug: { toolsInvoked: ["mock_tool"] } } });
    }
    if ((m2 = url.pathname.match(/\/emulator\/[^/]+\/sessions\/([^/]+)$/)) && req.method === "GET") {
      const sess = sessions.get(m2[1]) ?? { messages: [] };
      return json({ success: true, data: { messages: sess.messages } });
    }

    // chat session → a browser-safe token (POST /deployments/:deploymentId/chat-session)
    if ((m2 = url.pathname.match(/\/deployments\/([^/]+)\/chat-session$/)) && req.method === "POST") {
      if (m2[1].startsWith("refuse-"))
        return refuse(400, "DEPLOYMENT_CHANNEL_INVALID", "Deployment must be an EMBED or API channel");
      const n = ++chatSeq;
      return json({
        success: true,
        data: {
          token: `cst_mock_${n}`,
          sessionId: `chs_mock_${n}`,
          chatId: typeof body?.chatId === "string" ? body.chatId : `chat_mock_${n}`,
          expiresInSeconds: 900
        }
      });
    }

    // task execute → the app task answers by input shape, else the canned output
    let mt;
    if ((mt = url.pathname.match(/\/skills\/tasks\/([^/]+)\/execute$/))) {
      if (taskDelayMs) await new Promise(r => setTimeout(r, taskDelayMs));
      if (mt[1].startsWith("refuse-"))
        return refuse(422, "TASK_INPUT_REJECTED", "Input is longer than the model context of this task");
      // adversarial: an error body that echoes the key it received (a client must scrub it)
      if (mt[1].startsWith("echo-key-"))
        return refuse(400, "BAD_KEY_FORMAT", `The key ${headerKey ?? ""} is not valid for this task`);
      let input = body?.input;
      if (typeof input === "string") {
        try {
          input = JSON.parse(input);
        } catch {
          /* plain text input */
        }
      }
      if (input && typeof input === "object" && "needText" in input)
        return json({ success: true, data: { output: mockReadNeed(input) } });
      if (input && typeof input === "object" && Array.isArray(input.profileLines))
        return json({ success: true, data: { output: JSON.stringify(mockJudgeProfile(input)) } });
      return json({ success: true, data: { output: { value: MOCK_ENRICH_VALUE } } });
    }

    // tool execute → BigQuery run-query against the in-memory event log, or the app cases
    let mx;
    if ((mx = url.pathname.match(/\/tools\/([^/]+)\/execute$/))) {
      const { action, input } = body;
      if (action === "google_cloud-run-query") {
        const q = String(typeof input === "object" ? input.query : "");
        if (process.env.MOCK_DEBUG)
          console.error("[mock] Q:", q.replace(/\s+/g, " ").slice(0, 90), "| events:", events.length);
        let rows: { seq: number; op: string; args: string }[] = [];
        if (/^\s*SELECT/i.test(q)) {
          const since = q.match(/seq\s*>\s*(\d+)/i);
          const n = since ? Number(since[1]) : -1;
          rows = events
            .filter(e => e.seq > n)
            .sort((a, b) => a.seq - b.seq)
            .map(e => ({ seq: e.seq, op: e.op, args: e.args }));
        } else if (/^\s*INSERT/i.test(q)) {
          const re = /\((\d+),\s*TIMESTAMP\s*'([^']*)',\s*'([^']*)',\s*'([^']*)'\)/g;
          let m;
          while ((m = re.exec(q))) events.push({ seq: Number(m[1]), ts: m[2], op: m[3], args: m[4] });
        }
        // CREATE SCHEMA/TABLE and INSERT return no rows
        return json({ success: true, data: { result: [rows, {}, { jobComplete: true }] } });
      }
      const toolId = mx[1];
      if (toolId.startsWith("refuse-"))
        return refuse(400, "TOOL_NOT_FOUND", "No tool with this id in the organisation");
      if (action === "mock-upstream-error") {
        return json({
          success: true,
          data: {
            success: true,
            toolId,
            action,
            result: {
              os: [{ k: "error", err: { name: "UNAUTHORIZED", message: "The connected account token has expired" } }]
            }
          }
        });
      }
      if (action === "mock-pipedream-failure") {
        return json({
          success: true,
          data: { success: true, toolId, action, result: "Pipedream action failed: profile_id is required" }
        });
      }
      if (typeof action === "string" && action.length > 0) {
        return json({
          success: true,
          data: {
            success: true,
            toolId,
            action,
            result: [{ action, input: input ?? null, echo: true }, { second: true }]
          }
        });
      }
      return json({ success: true, data: { result: [[], {}, { jobComplete: true }] } });
    }

    json({ success: true, data: {} });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () =>
      resolve({ server, port: portOf(server), events, calls, close: () => server.close() })
    );
  });
}
