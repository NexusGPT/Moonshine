/* The people of a signed-in person's team, read from the server's own record of members and memberships (GET
   /api/screens/team, usecases/team/read-team.ts), and what a team lead does to them: invite, withdraw an invitation,
   remove, change a role (POST /api/actions/<name>). The Team screen draws them (ui/team/*.tsx).
   The code of an invitation is held here until "Done" and drawn only then: the server keeps its hash and cannot show it again. */
import { APPBRAND, APPWORDS } from "./words.ts";
import { APP } from "../_kit/app.ts";

export type TeamMember = {
  memberId: string;
  name: string;
  role: string;
  access?: string;
  userId?: string | null;
  email?: string;
  inviteEndsAt?: string;
  week?: { interviewTarget?: number };
  industries?: { industry: string }[];
};
export type TeamRead = {
  team: { name: string };
  viewer: { teamId: string; memberId: string; role: string; canEdit?: boolean };
  members: TeamMember[];
};
type Once = { code?: string; days: number; name: string; mail: string; sent: string | null };
type Acted = { once?: { code?: string; days?: number; mail?: string | null } };
export type Ask = "withdraw" | "remove" | "role";
export let O01TLIST: ReturnType<typeof model>;

const UNREAD = "The team could not be read. Try again in a moment.";
/* a role word inside a sentence: its first letter in lower case */
const inText = (w: string) => w.charAt(0).toLowerCase() + w.slice(1);
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

function model() {
  const S: { data: TeamRead | null; failed: boolean; code: Once | null; err: string } = {
    data: null,
    failed: false,
    code: null,
    err: ""
  };
  const roleWord = (role: string) => APPWORDS.roleOf(role === "partner" ? "lead" : "recruiter");

  async function read() {
    try {
      const r = await fetch("/api/screens/team", {
        credentials: "same-origin",
        headers: { accept: "application/json" }
      });
      const j = await r.json().catch(() => null);
      S.data = r.ok && j && j.data ? j.data : null;
    } catch {
      S.data = null;
    }
    S.failed = !S.data;
    APP?.redraw?.();
  }
  async function act(name: string, body: { [field: string]: string | string[] }): Promise<Acted> {
    const r = await fetch(`/api/actions/${name}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.ok !== true)
      throw new Error((j && j.error && j.error.message) || `The server answered ${r.status}. Nothing changed.`);
    return j;
  }

  /** Invites a person into the team; the code is kept for codeWords. Answers null, or the refusal in words. */
  async function invite({ name, email, role }: { name: string; email: string; role: string }) {
    if (!S.data) await read();
    if (!S.data) return UNREAD;
    let refused: string | null = null;
    try {
      const { once } = await act("add-member", { name, email, teamId: S.data.viewer.teamId, industries: [], role });
      S.code = {
        code: once?.code,
        days: once?.days || 7,
        name,
        mail: email.toLowerCase(),
        sent: once?.mail || null
      };
    } catch (e) {
      refused = said(e);
    }
    await read();
    return refused;
  }

  /** The words of an invitation's code, by its e-mail (once.mail of add-member): none (e-mail is off: the team lead hands
      the code over), "sent", or "failed" (the invitation exists; the e-mail did not go). */
  function codeWords() {
    const c = S.code,
      app = APPBRAND.name;
    if (!c) return null;
    const works = `It works once, for ${c.days} days.`;
    if (c.sent === "sent")
      return {
        code: c.code || "",
        title: `The code was sent by e-mail to ${c.name}`,
        text: `It went to ${c.mail}; they type it when they sign up with that e-mail. ${works} ${app} shows it here only now.`
      };
    if (c.sent === "failed")
      return {
        code: c.code || "",
        title: `The e-mail could not be sent: give this code to ${c.name} yourself`,
        text: `${app} tried to send it to ${c.mail} and could not. The invitation is made: they type the code when they sign up with that e-mail. ${works} ${app} shows it only now.`
      };
    return {
      code: c.code || "",
      title: `Give this code to ${c.name}`,
      text: `They type it when they sign up with ${c.mail}. ${works} ${app} shows it only now and sends no e-mail.`
    };
  }
  /** The toast after an invitation when e-mail is on; null when it is off (the screen's own toast stands). */
  const mailToast = () =>
    !S.code?.sent
      ? null
      : S.code.sent === "sent"
        ? `The code was sent by e-mail to ${S.code.mail}.`
        : `The e-mail could not be sent: give ${S.code.mail} the code shown once.`;

  /** The question asked before a person is withdrawn, removed or given another role. */
  function question(m: TeamMember, ask: Ask) {
    if (ask === "withdraw")
      return {
        title: `Withdraw the invitation of ${m.name}?`,
        text: `The code you gave ${m.name} stops working now. You can invite the same e-mail again later.`,
        does: "Withdraw the invitation"
      };
    if (ask === "remove")
      return {
        title: `Remove ${m.name} from ${APPBRAND.name}?`,
        text: `${m.name} is signed out at once and cannot sign in again. Their records stay, with their name on them. You can invite them again later.`,
        does: `Remove ${m.name}`
      };
    const lead = m.role !== "partner",
      to = inText(roleWord(lead ? "partner" : "member"));
    return {
      title: `Make ${m.name} ${to}?`,
      text: `Role today: ${inText(roleWord(m.role))}. As ${to}, ${lead ? "they can invite, remove and change the role of the people of this team" : "they keep their own work and no longer change the team"}.`,
      does: `Make ${to}`
    };
  }
  /** Does what question() asked; a refusal stays on the screen in words. */
  async function change({ memberId, role }: TeamMember, ask: Ask) {
    try {
      if (ask === "withdraw") await act("withdraw-invitation", { memberId });
      else if (ask === "remove") await act("remove-member", { memberId });
      else await act("change-role", { memberId, role: role === "partner" ? "member" : "partner" });
      S.err = "";
    } catch (e) {
      S.err = said(e);
    }
    await read();
  }
  return { state: S, reread: read, invite, codeWords, mailToast, question, change };
}

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  O01TLIST = model();
}
