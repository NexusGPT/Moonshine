/* The tag in the top bar of every screen while a part of the app is a stand-in: invented clients and people, messages that are not sent,
   AI answers from test cases. A connector says it is one (sample: true); the boot answer carries it (app.connectors[kind].sample) only where the
   sample agency was chosen, so an installation that works on its own data never has the tag.
   The tag names only the parts that are stand-ins now, and is not drawn once none is. It sits inside the top bar because
   many screens take the window's height less that bar: a line of its own would push their last buttons out of reach. */
import { inDemo } from "./demo.ts";
import { APPBOOT } from "./store.ts";

/** The words of the tag, or null when no connector is a stand-in. */
export function tagWords(
  connectors: Record<string, { name?: string; sample?: boolean }> | null | undefined
): { head: string; text: string } | null {
  const is = (kind: string) => connectors?.[kind]?.sample === true;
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

/** The tag of the top bar (the kit draws it on every screen), "" when nothing is a stand-in, and in the demo, which says it itself. The words hold no data. */
export function sampleTag() {
  const w = inDemo() ? null : tagWords(APPBOOT?.app?.connectors);
  return w
    ? `<a class="sample-tag" data-go="o01-connections" href="?view=o01-connections" aria-label="${w.head}: ${w.text} Open Connections" title="${w.text} Open Connections"><b>${w.head}</b><span>${w.text}</span></a>`
    : "";
}
