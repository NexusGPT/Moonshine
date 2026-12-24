/* The panel of a person of the CRM as text, for the client page, which is not a React screen yet.
   shortcut: a second drawing of the panel; it goes when the client page is React and shows panel.tsx. */
import type { App } from "../../../../src/screen-types.ts";
import { O01LOGO } from "../data.ts";
import { O01NEEDPAGE } from "../screen-need.ts";
import { O01PCOPY, O01PFULL } from "../screen-person.ts";
import { plural } from "../words.ts";
import { CP, byRecord } from "./copy.ts";
import { data, longDay, ms, msShut, recordNo, steps } from "./members.ts";
import { ago, initials, stateTone } from "./said.ts";
import type { CopyEvent, CopyPerson, CopyRecord } from "./types.ts";

const lab = (name: string, n?: number | string) =>
  `<div class="o01lab">${name}${n == null ? "" : `<span class="cntb">${n}</span>`}</div>`;
const chips = (K: App, xs: string[], most: number) =>
  xs.length
    ? `<div class="o01pp-cps">${xs
        .slice(0, most)
        .map(x => `<span class="chip sm">${K.esc(x)}</span>`)
        .join("")}${xs.length > most ? `<span class="chip sm muted">+${xs.length - most}</span>` : ""}</div>`
    : "";
function event(K: App, h: CopyEvent, key: string) {
  const end = [longDay(h.at), h.outcome?.label?.toLowerCase(), h.reason].filter(Boolean).join(" · "),
    said =
      h.kind === "proposal"
        ? `Proposed to ${[h.need?.title || "a need", h.need?.client?.name].filter(Boolean).join(", ")}`
        : h.kind === "entered"
          ? "Entered the CRM"
          : `${h.type?.label || "Action"}${h.by?.name ? ` with ${h.by.name}` : ""}`,
    text = h.kind === "proposal" ? "" : String(h.text ?? "").trim();
  return `<li class="o01pp-hi"><b>${K.esc(said)}</b><small>${K.esc(end)}</small>${text ? O01PCOPY.clip(K, text, 3, key) : ""}</li>`;
}
const history = (K: App, id: string, r: CopyRecord | null) =>
  r?.person
    ? r.history?.length
      ? `<ul class="o01pp-hl">${r.history
          .slice(0, 12)
          .map((h, i) => event(K, h, `${id}:h${i}`))
          .join("")}</ul>`
      : `<p class="o01pp-dnote">Nothing in the CRM yet for this person</p>`
    : `<p class="o01pp-dnote">${K.esc(r?.fail || "Reading the copy")}</p>`;

export function panelText(K: App, id: string, record: CopyRecord | null) {
  const line = CP.byId.get(id),
    p: Partial<CopyPerson> = record?.person ?? line ?? {},
    held = byRecord(K).get(id),
    X = data(K),
    state = p.state?.label,
    experience = p.experience?.code === -1 ? "" : p.experience?.label,
    button = (attrs: string, icon: string, name: string) =>
      `<button class="btn icon sm" ${attrs} aria-label="${name}" data-tip="${name}">${K.ic(icon)}</button>`,
    fact = (icon: string, value: string | null | undefined, name: string) =>
      `<span>${K.ic(icon)}<b>${K.esc(value || "Not stated")}</b><small>${name}</small></span>`,
    jobs = O01PCOPY.newest(p.positions)
      .slice(0, 3)
      .map(j => O01PCOPY.job(K, j))
      .join(""),
    needs = held
      ? [...ms(K, held), ...msShut(K, held)]
          .map(m => {
            const n = X.needs[m.n],
              closed = X.needClosed(n);
            return `<a class="o01pp-pnn" data-go="o01-need" data-pp-need="${m.n}">${O01LOGO(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)} · ${K.esc(n.clientTeam)}</small></span><span class="pill t-${closed ? "mute" : O01NEEDPAGE.STONE[m.s]}">${K.esc(closed ? closed.text : steps()[m.s])}</span></a>`;
          })
          .join("")
      : "",
    cvs = Number(record?.person?.cvs ?? 0);
  return `<aside class="o01pn person o01pp-pn"><header>${O01PCOPY.photo?.circle(id, p.photo, 42, K.esc(initials(p.name)), "av o01pp-avb") ?? ""}<div class="tt"><b>${K.esc(p.name || "")}</b><small>${K.esc(p.title || "")}</small></div></header>
    <div class="o01pt2">${p.doNotContact ? `<span class="pill t-bad">${K.ic("ban")}Do not contact</span>` : state ? `<span class="pill t-${stateTone(state)}">${K.esc(state)}</span>` : ""}${p.city ? `<span class="muted">${K.ic("map-pin")}${K.esc(p.city)}</span>` : ""}<span class="sp"></span>${button('data-pp-nav="-1"', "chevron-up", "Previous person")}${button('data-pp-nav="1"', "chevron-down", "Next person")}${button(`data-pp-full="${K.esc(id)}"`, "maximize-2", "Full profile")}${button("data-pp-close", "x", "Close")}</div>${O01PFULL.panel(K, { bo: { id }, linkedin: p.linkedin ?? null, linkedinFrom: p.linkedinFrom })}
    <div class="o01pb">${lab("In needs", held ? ms(K, held).length : 0)}${needs ? `<div class="o01pp-pnl">${needs}</div>` : ""}
      ${lab("Profile")}<div class="o01pp-facts">${fact("clock", experience, "experience")}${fact("database", "CRM", "source")}${fact("user", p.owner?.name, "owner")}</div>
      ${jobs ? `${lab("Experience")}<div class="o01pc-jobs">${jobs}</div>` : ""}${chips(
        K,
        (p.languages ?? []).flatMap(l => l ?? []),
        4
      )}${chips(K, p.skills ?? [], 6)}
      ${lab("CRM history", record?.history?.length)}${history(K, id, record)}
      ${lab("CRM")}<div class="o01pp-rowl"><span class="tile sm t-ink">${K.ic("database")}</span><span class="t"><b>${p.kind === "consultant" ? "Consultant" : "Candidate"} ${K.esc(recordNo(id))}</b><small>${record?.syncedAt ? `Synced ${ago(record.syncedAt)}` : "In the CRM copy"}</small></span></div>
      ${O01PCOPY.cv?.slot(id, "short") ?? ""}<div class="o01pc-b" data-fl-panel>${lab("Files")}${O01PCOPY.files?.block(id, 3, cvs ? `<div class="o01fl-extra">${plural(cvs, "CV file")} in the CRM</div>` : "") ?? ""}</div>
    </div>
    <footer><span class="sp"></span><button class="btn pri" data-pp-full="${K.esc(id)}">${K.ic("maximize-2")}Full profile</button></footer></aside>`;
}
