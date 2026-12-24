/* An expression in words, for the start windows of New need: each part joined by AND, any of its words, none of what is left out. */
import type { App } from "../../../../src/screen-types.ts";
import { APPBRAND } from "../words.ts";
import { balanced, parseB } from "./lists.ts";

export function booleanText(K: App, text: string) {
  const E = K.esc,
    ok = balanced(text),
    parts = parseB(text).map(
      (x, i) =>
        `${i ? `<span class="op">${x.not ? "AND NOT" : "AND"}</span>` : ""}<span class="g ${x.not ? "not" : ""}"><small>${x.not ? "None of" : x.terms.length > 1 ? "Any of" : "Has"}</small>${x.terms.map(v => `<span class="chip sm">${E(v)}</span>`).join("")}</span>`
    );
  return `<textarea class="o01ta code" data-s-bool spellcheck="false">${E(text)}</textarea><div class="o01lab">How ${E(APPBRAND.name)} reads it</div><div class="o01parse">${parts.join("")}</div><div class="o01bal ${ok ? "ok" : "bad"}">${K.ic(ok ? "check" : "triangle-alert")}${ok ? "Brackets and quotes are balanced" : "A bracket or a quote is not closed"}</div>`;
}
