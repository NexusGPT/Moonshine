/* The two AI steps of the Inbox: which open need an application fits, and a draft of the reply. */
import type { App, Criterion, Need, Needs } from "../../../../src/screen-types.ts";
import type { Fit, Thread } from "./types.ts";
import { AppStore } from "../store.ts";

/* the criteria of a need, 1 to 12, as the AI step reads them */
const critOf = (X: Needs, n: Need) => {
  let l: Criterion[] = [];
  try {
    l = X.critOf(n) || [];
  } catch {
    /* a need whose criteria are not written yet */
  }
  return l.slice(0, 12).map((c, i) => ({
    id: `c${i + 1}`,
    kind: c.must ? "must" : "nice",
    question: String(c.name),
    levels: c.must
      ? []
      : [
          { s: 1, t: "Not shown" },
          { s: 10, t: "Fully shown" }
        ]
  }));
};

/** "fit an applicant to a need" (POST /api/v3/ai/inbox): the person's own words and the label of the CV against the open needs; a need
    without criteria is left out */
export async function askNeed(X: Needs, t: Thread): Promise<Fit> {
  const needs = X.openNeeds().slice(0, 5);
  try {
    const answer = await AppStore.ai("inbox", {
        kind: "application",
        lines: [
          ...t.msgs.filter(m => m.by === "them" && m.t).map(m => m.t),
          ...t.msgs.filter(m => m.file).map(m => `CV: ${m.file?.join(", ")}`)
        ],
        needs: needs
          .map(({ n }, i) => ({ id: `n${i + 1}`, title: n.need, criteria: critOf(X, n) }))
          .filter(n => n.criteria.length)
      }),
      r: { need?: { id: string }; score?: number | null; reason?: string; sample?: boolean } =
        typeof answer === "object" && answer ? answer : {};
    return {
      need: r.need ? needs[+String(r.need.id).slice(1) - 1]?.n : null,
      score: r.score,
      reason: r.reason || "",
      sample: !!r.sample
    };
  } catch (e) {
    return { fail: (e instanceof Error && e.message) || String(e) };
  }
}

/** "write a message": a reply to the last message of the person; throws when no text came back */
export async function askReply(K: App, t: Thread, n: Need, channel: string, tone: string, language: string) {
  const p = K.P[t.p],
    answer = await AppStore.ai("write-message", {
      person: {
        name: p.name,
        headline: p.current,
        city: K.city(p),
        years: p.years_total,
        positions: (p.positions || [])
          .slice(0, 3)
          .map(x => ({ title: x.title, company: x.company, from: x.from, to: x.to })),
        lastMessage: t.msgs.findLast(m => m.by === "them")?.t || ""
      },
      need: { title: n.need, client: n.client },
      step: { channel, intent: "reply" },
      tone,
      language
    }),
    r: { text?: string; sample?: boolean } = typeof answer === "object" && answer ? answer : {},
    text = String(r.text || "").trim();
  if (!text) throw new Error("no text");
  return { text, sample: r.sample === true };
}
