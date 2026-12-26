/* What a click does to one member of the team, and what the screen says of their accounts. */
import type { App } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { CREW, type DocMember, type MemberRow } from "../screen-team.ts";
import { O01TLIST } from "../team-list.ts";
import { APPSERVICE, APPWORDS } from "../words.ts";

const { ui } = CREW;

/** A member's three accounts, each with the sends of today against the limits of the team. */
export const accountsOf = (m: MemberRow) =>
  m.acc.map(([state, detail], j) => ({
    name: CREW.ACC[j][0],
    icon: CREW.ACC[j][1],
    logo: j === 0 ? APPSERVICE.networkLogo : undefined,
    state,
    detail,
    today:
      state === "none"
        ? []
        : CREW.LIMS.filter(l => l[1] === CREW.ACC[j][0]).map(([k, , , name]) => ({
            name,
            n: m.today[k],
            max: CREW.R.lim[k]
          }))
  }));
export const remind = (m: MemberRow) => APP.toast(`Not sent: dry run. The reminder would go to ${m.b.n}`);
/** What a team lead can do to a member of the server; null for the others. */
export function rights(m: MemberRow) {
  const d = CREW.serverTeam(),
    who = d?.members.find(x => x.memberId === m.d.id);
  if (!d || !who || !CREW.leads()) return null;
  /* a person invited who has not signed up leads nobody yet, as the server counts (usecases/team/scope.ts keepsLead) */
  const last = m.d.role === "lead" && !d.members.some(x => x !== who && x.role === "partner" && x.access === "active");
  return {
    who,
    last,
    role: m.d.access !== "ended",
    out: m.d.access !== "active" ? "withdraw" : m.d.me ? null : "remove"
  };
}
export async function change() {
  if (!ui.ask) return;
  CREW.set({ ask: { ...ui.ask, busy: true } });
  await O01TLIST.change(ui.ask.m, ui.ask.ask);
  CREW.set({ ask: null });
}
/** Each change of a member of the team document is saved at once. */
function edit(words: string, to: Partial<DocMember>) {
  const m = CREW.DOC.members[ui.sel ?? -1];
  if (!m) return;
  Object.assign(m, to);
  CREW.saved(words);
}
export const rename = (name: string) => name.trim() && edit("Name saved", { n: name.trim(), i: CREW.ini(name) });
export const setRole = (role: string) =>
  edit(`Role saved: ${APPWORDS.roleOf(role)}`, {
    role,
    target: APPWORDS.roleKey(role) === "lead" ? 0 : CREW.DOC.members[ui.sel ?? -1]?.target || 5
  });
export const setTeam = (team: string) => edit(`Moved to team ${team}. Saved.`, { team });
/** Typed or stepped a digit at a time: saved without a word each time. */
export function setTarget(target: number) {
  Object.assign(CREW.DOC.members[ui.sel ?? -1] ?? {}, { target });
  CREW.keep();
  CREW.set({});
}
export function toggleActive() {
  const active = CREW.DOC.members[ui.sel ?? -1]?.active === false;
  edit(active ? "Active again. Saved." : "Deactivated. Saved: the member sends nothing.", { active });
}
export function newTeam() {
  const name = ui.newTeam.trim();
  ui.newTeam = "";
  if (!name || CREW.DOC.teams.includes(name)) return CREW.set({});
  CREW.DOC.teams.push(name);
  edit(`Team ${name} created; member moved. Saved.`, { team: name });
}

/** Makes an invitation of the team document a member, as the sign-in of the person would. */
export function join(K: App, at: number) {
  const [v] = CREW.DOC.invites.splice(at, 1);
  CREW.DOC.seq = (CREW.DOC.seq || 0) + 1;
  const name = `New member ${CREW.DOC.seq}`;
  CREW.DOC.members.push({
    id: `n${Date.now().toString(36)}`,
    n: name,
    i: `N${CREW.DOC.seq}`,
    role: v.role,
    team: K.T.name,
    active: true,
    target: APPWORDS.roleKey(v.role) === "lead" ? 0 : 5,
    ind: [],
    kit: null
  });
  CREW.share(K, name, v.needs);
  CREW.saved("Added to the team. Saved.", { sel: CREW.DOC.members.length - 1 });
}
export function drop(at: number) {
  CREW.DOC.invites.splice(at, 1);
  CREW.keep();
  CREW.set({});
}
/** The code of an invitation was handed over: it leaves the page. */
export function forgetCode() {
  O01TLIST.state.code = null;
  CREW.set({});
}
export function failed(why: string) {
  O01TLIST.state.err = why;
  CREW.set({});
}
