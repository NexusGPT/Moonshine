/* The top bar on a phone. The screens hand it their breadcrumb and their buttons as text, so it is made out of what they drew:
   a back arrow to the breadcrumb's parent (its last link), else the product mark; the page's name (the last breadcrumb item);
   the page's main action (its primary button in the top bar, else its own element marked data-phone-main) as one button; and
   one button that opens the other actions (phone.tsx). */
import { APP } from "../../_kit/app.ts";
import { must, near, one, qsa } from "../dom.ts";
import { APPBRAND } from "../words.ts";
import { FRAME, show } from "./frame.ts";

export const PHONE = window.matchMedia("(max-width:760px)");
const top = () => must(document, "#top", HTMLElement);

export const actLabel = (b: HTMLElement) =>
  (b.getAttribute("aria-label") || b.dataset.tip || b.textContent || "").replace(/\s+/g, " ").trim();
/** the actions of the top bar with no place of their own on a phone */
export const others = () =>
  [...qsa(top(), ".tacts > :is(button,a)")].filter(
    b => !b.matches("[data-act=help], .btn.pri, [data-o01tb]") && actLabel(b)
  );
const parent = () => [...qsa(top(), ".crumbs a[data-go]")].at(-1);
const mainOf = () => one(document, "#view [data-phone-main]");

function draw() {
  const c = one(top(), ".crumbs"),
    acts = one(top(), ".tacts");
  if (!PHONE.matches || !c || !acts || one(top(), "[data-o01tb]")) return;
  const { esc, ic } = APP,
    up = parent(),
    name = [...c.children].filter(e => !e.matches(".ic, svg") && e.textContent.trim()).at(-1),
    { logo, name: brand } = APPBRAND || {};
  const lead = up
    ? `<button type="button" class="o01tb-back" data-o01tb aria-label="Back to ${esc(up.textContent.trim())}">${ic("arrow-left")}</button>`
    : `<span class="o01tb-mark" data-o01tb>${logo ? `<img src="${esc(logo)}" alt="${esc(brand)}">` : `<span class="logo mark" data-brand-mark aria-hidden="true"></span>`}</span>`;
  c.insertAdjacentHTML("beforebegin", `${lead}<b class="o01tb-name" data-o01tb>${esc(name?.textContent.trim())}</b>`);
  const m = one(acts, ".btn.pri") ? null : mainOf();
  if (m)
    acts.insertAdjacentHTML(
      "beforeend",
      `<button type="button" class="btn pri" data-o01tb data-o01tb-main>${m.querySelector("svg,.ic")?.outerHTML ?? ""}<span class="lbl">${esc(actLabel(m))}</span></button>`
    );
  if (others().length)
    acts.insertAdjacentHTML(
      "beforeend",
      `<button type="button" class="btn icon o01tb-more" data-o01tb data-o01tb-acts aria-haspopup="dialog" aria-label="More actions">${ic("ellipsis-vertical")}</button>`
    );
  APP.icons();
  fit();
}

/** the main action shows its label when the page's name keeps room; else its icon only */
function fit() {
  const n = one(top(), ".o01tb-name"),
    p = one(top(), ".tacts .btn.pri");
  if (!n || !p) return;
  p.classList.remove("o01tb-io");
  if (n.clientWidth < 96 && n.scrollWidth > n.clientWidth) p.classList.add("o01tb-io");
}

export function start() {
  new MutationObserver(draw).observe(top(), { childList: true });
  PHONE.addEventListener("change", () => {
    if (PHONE.matches) draw();
    else for (const e of qsa(top(), "[data-o01tb]")) e.remove();
    FRAME.sheet = "";
    FRAME.draw();
  });
  window.addEventListener("resize", fit);
  document.addEventListener("click", e => {
    if (near(e, "[data-o01tb-acts]")) show({ sheet: "acts" });
    else if (near(e, "[data-o01tb-main]")) mainOf()?.click();
    else if (near(e, ".o01tb-back")) parent()?.click();
  });
  draw();
}
