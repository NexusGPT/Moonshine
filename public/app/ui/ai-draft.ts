/* What a screen does with an answer of the writing step (POST /api/v3/ai/write-message). With no AI connected the sample agency's
   AI answers a letter written to an invented person: it may never become a person's own text, for that text is sent later. With own
   data the server refuses instead. Both read "No AI connected" on the screen. */
import type { RowKit } from "./connector-row.ts";
import { nothingConnected, partState } from "./not-connected.ts";

/** The server's words when it refuses a step because no AI is connected (server/app/routes/v3/_ai-map.ts stepReason). */
const NOT_CONNECTED = "No AI is connected";

/** What an answer of the writing step may do: go into the text, or show that no AI is connected. An answer that never came is
    given as its error. */
export function draftOf(
  answer: unknown
): { text: string; subject: string | null } | { none: "no-ai" } | { none: "unread" } {
  if (answer instanceof Error) return { none: answer.message === NOT_CONNECTED ? "no-ai" : "unread" };
  if (typeof answer !== "object" || answer === null) return { none: "unread" };
  if ("sample" in answer && answer.sample === true) return { none: "no-ai" };
  const text = "text" in answer && typeof answer.text === "string" ? answer.text.trim() : "";
  if (!text) return { none: "unread" };
  return { text, subject: ("subject" in answer && typeof answer.subject === "string" && answer.subject) || null };
}

/** The same for a box a person reads and sends by hand (the Inbox, a profile): the sample agency's letter may be drawn there, and
    the screen says beside it that it is a sample. */
export function draftToShow(answer: unknown): { text: string; sample: boolean } | { none: "no-ai" | "unread" } {
  const sample = typeof answer === "object" && answer !== null && "sample" in answer && answer.sample === true;
  const draft = draftOf(sample ? { ...answer, sample: false } : answer);
  return "none" in draft ? draft : { text: draft.text, sample };
}

/** What is said when an AI gave no answer. It speaks of a sample only where one is in the box, so never to a person with their own
    data. */
export const notReached = (sampleShown: boolean, what: "reply" | "message") =>
  `AI not reached: ${sampleShown ? "sample shown" : `write the ${what} yourself`}`;

/** A letter to one person as the text of a step, which goes to many: their first name and company become its variables. */
export function asTemplate(text: string, { first, company }: { [variable: string]: string }): string {
  const named = first ? text.split(first).join("{first}") : text;
  return company ? named.split(company).join("{company}") : named;
}

/** Whether a press on "Draft" can only answer that no AI is connected. Not known yet: no, so the server is asked. */
export function noAi(): boolean {
  const ai = partState("ai-steps");
  return ai !== null && ai.state !== "ready";
}

/** "No AI connected", under a text no AI wrote. The sample agency's AI is ready, since it answers samples elsewhere: here it
    counts as none. */
export function noAiLine(K: RowKit): string {
  const ai = partState("ai-steps");
  const state = ai && ai.state !== "ready" ? ai : ({ state: "none", label: "", admin: ai?.admin === true } as const);
  return nothingConnected(K, "ai-steps", "line", { state });
}

/** Takes the line away once the person types, without drawing the screen again: the caret stays where it is. */
export function dropAiLine(root: ParentNode): void {
  root.querySelector("#nc-line-ai-steps")?.closest("[data-nc]")?.remove();
}

/** Gives a box the focus again once the screen was drawn, its caret after the text. */
export function focusBox(sel: string): void {
  const box = document.querySelector(sel);
  if (!(box instanceof HTMLTextAreaElement)) return;
  box.focus();
  box.setSelectionRange(box.value.length, box.value.length);
}
