/* The line above every screen while a part of the app is a stand-in: invented clients and people, messages that are not sent,
   AI answers from test cases. A connector says it is one (sample: true); the boot answer carries it (app.connectors[kind].sample).
   The line names only the parts that are stand-ins now, and is not drawn once none is. */
import { APPBOOT } from "./store.js";

/** The words of the line, or null when no connector is a stand-in.
    @param {Record<string, { sample?: boolean }> | null | undefined} connectors @returns {{ head: string, text: string } | null} */
export function stripWords(connectors) {
  const is = (/** @type {string} */ kind) => connectors?.[kind]?.sample === true;
  const invented = is("crm")
    ? is("people-search")
      ? "clients, needs and people are invented"
      : "clients and needs are invented"
    : is("people-search")
      ? "people found by a search are invented"
      : "";
  const parts = [
    invented,
    is("messaging") ? "no message is sent" : "",
    is("ai-steps") ? "AI answers are examples" : ""
  ].filter(Boolean);
  if (!parts.length) return null;
  const last = parts.pop();
  const text = parts.length ? `${parts.join(", ")} and ${last}` : `${last}`;
  return { head: invented ? "Sample data" : "Test setup", text: `${text[0].toUpperCase()}${text.slice(1)}.` };
}

/** Draws the line, once, above the top bar. */
export function start() {
  const words = stripWords(APPBOOT?.app?.connectors),
    main = document.querySelector(".main");
  if (!words || !main) return;
  const line = document.createElement("div"),
    head = document.createElement("b"),
    text = document.createElement("span"),
    link = document.createElement("a");
  line.className = "sample-strip";
  line.setAttribute("role", "note");
  head.textContent = words.head;
  text.textContent = words.text;
  link.textContent = "Open Connections";
  link.href = "?view=o01-connections";
  link.dataset.go = "o01-connections";
  line.append(head, text, link);
  main.prepend(line);
}
