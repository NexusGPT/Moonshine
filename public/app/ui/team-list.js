/* O01TLIST.html(K): the Team screen of a signed-in person: ONE list, "People of this team", read from the server's
 own record of members and memberships, GET /api/screens/team (usecases/team/read-team.mjs). Nothing else draws people
 on this screen when a person is signed in (no sample document, no second list).
 A line: the initial, the name ("you" on the signed-in person's own line), the e-mail, the role in the settings' role
 words (APPWORDS, ui/words.js) and the state in words: "Active", "Invited" with the day the code ends,
 "Invitation ended".
 A team lead also gets, on each line: "Withdraw" on an invitation, "Remove" on a member, "Change role" (a recruiter
 becomes a team lead and back; the last team lead of the team keeps the role, and the line says why), and above the
 list the invite control: a name, an e-mail and the role. The invitation's code is drawn once, with what to do with
 it, a quiet "Copy" control and how to get a new one; "Done" drops it from the page's memory.
 Withdraw, Remove and Change role ask first in a popup that names the person (an .o01ov layer: shell.js lifts it into
 the top layer, whose ::backdrop darkens and blurs the whole window, screen.css). A recruiter sees the same list, with
 no action. A team of one: the person's own line, then "Invite your first colleague." beside the invite control. */
/** @import { App } from "../../../src/screen-types.ts" */
import { APPBRAND, APPWORDS } from "./words.js";
import { APP } from "../_kit/app.js";

/** @typedef {{ memberId: string, name: string, role: string, access?: string, email?: string, inviteEndsAt?: string, week?: { interviewTarget?: number }, industries?: { industry: string }[] }} TeamMember */
/** @typedef {{ team: { name: string }, viewer: { teamId: string, memberId: string, role: string, canEdit?: boolean }, members: TeamMember[] }} TeamRead */
/** @typedef {{ code?: string, days: number, name: string, mail: string, sent: string | null }} Once */
/** @typedef {{ ok?: boolean, once?: { code?: string, days?: number, mail?: string | null }, error?: { message?: string } }} Acted */
/** @type {{ html(K: App): string, state(): { data: TeamRead | null, code: Once | null }, reread(): Promise<void>, invite(who: { name: string, email: string, role: string }): Promise<string | null>, codeBox(K: App): string, mailToast(): string | null }} */
export let O01TLIST;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    /** @type {{ asked: boolean, data: TeamRead | null, failed: boolean, busy: boolean, err: string, name: string, mail: string, role: string, code: Once | null, popup: { el: HTMLElement, from: HTMLElement | null, onKey(e: KeyboardEvent): void } | null, copied: boolean, copyT: ReturnType<typeof setTimeout> | 0 }} */
    const S = {
      asked: false,
      data: null,
      failed: false,
      busy: false,
      err: "",
      name: "",
      mail: "",
      role: "member",
      code: null,
      popup: null,
      copied: false,
      copyT: 0
    };
    const redraw = () => {
      const K = APP;
      if (K && K.redraw) K.redraw();
    };
    const words = () => APPWORDS;
    const roleWord = (/** @type {string} */ role) => {
      const W = words();
      return W ? W.roleOf(role === "partner" ? "lead" : "recruiter") || "" : "";
    };
    /* a role word inside a sentence: its first letter in lower case */
    const inText = (/** @type {string} */ w) => (w ? w.charAt(0).toLowerCase() + w.slice(1) : w);
    const dayOf = (/** @type {string | undefined} */ iso) => {
      const t = Date.parse(iso || "");
      return isNaN(t) ? "" : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    };
    async function read() {
      try {
        const r = await fetch("/api/screens/team", {
          credentials: "same-origin",
          headers: { accept: "application/json" }
        });
        const j = await r.json().catch(() => null);
        S.data = r.ok && j && j.data ? j.data : null;
        S.failed = !S.data;
      } catch (e) {
        S.data = null;
        S.failed = true;
      }
      redraw();
    }
    /**
     * @param {string} name
     * @param {{ [field: string]: string | string[] }} body
     * @returns {Promise<Acted>}
     */
    async function act(name, body) {
      const r = await fetch("/api/actions/" + name, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.ok !== true)
        throw new Error((j && j.error && j.error.message) || "The server answered " + r.status + ". Nothing changed.");
      return j;
    }
    /* The words of an invitation's code, by its e-mail (once.mail of add-member): none (e-mail is off: the team lead hands
     the code over), "sent", or "failed" (the invitation exists; the e-mail did not go). The code is shown once in each case. */
    function codeWords(/** @type {App} */ K) {
      const c = S.code;
      if (!c) return "";
      const app = K.esc(APPBRAND.name),
        who = K.esc(c.name),
        mail = K.esc(c.mail);
      if (c.sent === "sent")
        return `<b data-ta-mailed="sent">The code was sent by e-mail to ${who}</b>
      <small>It went to ${mail}; they type it when they sign up with that e-mail. It works once, for ${c.days} days. ${app} shows it here only now.</small>`;
      if (c.sent === "failed")
        return `<b data-ta-mailed="failed">The e-mail could not be sent: give this code to ${who} yourself</b>
      <small>${app} tried to send it to ${mail} and could not. The invitation is made: they type the code when they sign up with that e-mail. It works once, for ${c.days} days. ${app} shows it only now.</small>`;
      return `<b>Give this code to ${who}</b>
      <small>They type it when they sign up with ${mail}. It works once, for ${c.days} days. ${app} shows it only now and sends no e-mail.</small>`;
    }
    /* The toast after an invitation of the full screen when e-mail is on; null when it is off (the screen's own toast stands). */
    const mailToast = () =>
      !S.code || !S.code.sent
        ? null
        : S.code.sent === "sent"
          ? `The code was sent by e-mail to ${S.code.mail}.`
          : `The e-mail could not be sent: give ${S.code.mail} the code shown once.`;
    const okMail = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(S.mail.trim());
    const leads = () => (S.data ? S.data.members.filter(m => m.role === "partner" && m.access !== "ended").length : 0);
    async function invite() {
      if (S.busy || !S.name.trim() || !okMail() || !S.data) return;
      S.busy = true;
      S.err = "";
      redraw();
      try {
        const j = await act("add-member", {
          name: S.name.trim(),
          email: S.mail.trim(),
          teamId: S.data.viewer.teamId,
          industries: [],
          role: S.role
        });
        S.code = {
          code: j.once && j.once.code,
          days: (j.once && j.once.days) || 7,
          name: S.name.trim(),
          mail: S.mail.trim().toLowerCase(),
          sent: (j.once && j.once.mail) || null
        };
        S.name = "";
        S.mail = "";
        S.role = "member";
        S.copied = false;
      } catch (e) {
        S.err = e instanceof Error ? e.message : String(e);
      }
      S.busy = false;
      await read();
    }
    function closePopup() {
      const o = S.popup;
      if (!o) return;
      S.popup = null;
      document.removeEventListener("keydown", o.onKey, true);
      try {
        if (o.el.matches(":popover-open")) o.el.hidePopover();
      } catch (e) {
        /* not in the top layer */
      }
      o.el.remove();
      if (o.from && o.from.isConnected) o.from.focus({ preventScroll: true });
    }
    /* kind: "withdraw" | "remove" | "role" */
    /**
     * @param {App} K
     * @param {HTMLElement | null} from
     * @param {TeamMember} m
     * @param {string} kind
     */
    function confirmPopup(K, from, m, kind) {
      closePopup();
      const esc = K.esc,
        to = m.role === "partner" ? "member" : "partner";
      const el = document.createElement("div");
      el.className = "o01ov e29-ov";
      el.dataset.ta = kind;
      const T = {
        withdraw: [
          `Withdraw the invitation of ${m.name}?`,
          `The code you gave ${m.name} stops working now. You can invite the same e-mail again later.`,
          "Withdraw the invitation",
          "mail-x"
        ],
        remove: [
          `Remove ${m.name} from ${APPBRAND.name}?`,
          `${m.name} is signed out at once and cannot sign in again. Their records stay, with their name on them. You can invite them again later.`,
          `Remove ${m.name}`,
          "user-x"
        ],
        role: [
          `Make ${m.name} ${inText(roleWord(to))}?`,
          `Role today: ${inText(roleWord(m.role))}. As ${inText(roleWord(to))}, ${to === "partner" ? "they can invite, remove and change the role of the people of this team" : "they keep their own work and no longer change the team"}.`,
          `Make ${inText(roleWord(to))}`,
          "user-cog"
        ]
      }[kind];
      if (!T) return;
      el.innerHTML = `<div class="e29-pop" role="dialog" aria-modal="true" aria-labelledby="ta-pt" style="width:min(460px,100%)"><div class="e29-ph"><span class="tile">${K.ic(T[3])}</span><div class="t"><h3 id="ta-pt">${esc(T[0])}</h3><p>${esc(T[1])}</p></div></div>
      <div class="e29-pf"><small></small><button class="btn" data-ta-x>Cancel</button><button class="btn pri" data-ta-go>${esc(T[2])}</button></div></div>`;
      document.body.appendChild(el);
      if (K.icons) K.icons();
      /* into the top layer at once, as shell.js does for every .o01ov (its ::backdrop darkens and blurs the whole window) */
      try {
        if ("showPopover" in HTMLElement.prototype && !el.matches(":popover-open")) {
          el.setAttribute("popover", "manual");
          el.showPopover();
        }
      } catch (e) {
        el.removeAttribute("popover");
      }
      const onKey = (/** @type {KeyboardEvent} */ e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          closePopup();
        }
      };
      document.addEventListener("keydown", onKey, true);
      let down = false;
      el.addEventListener("mousedown", e => {
        down = e.target === el;
      });
      el.addEventListener("click", async e => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        if (t.closest("[data-ta-x]") || (t === el && down)) {
          e.preventDefault();
          return closePopup();
        }
        const go = t.closest("[data-ta-go]");
        if (!(go instanceof HTMLButtonElement)) return;
        go.disabled = true;
        try {
          if (kind === "withdraw") await act("withdraw-invitation", { memberId: m.memberId });
          else if (kind === "remove") await act("remove-member", { memberId: m.memberId });
          else await act("change-role", { memberId: m.memberId, role: to });
          S.err = "";
        } catch (err) {
          S.err = err instanceof Error ? err.message : String(err);
        }
        closePopup();
        await read();
      });
      S.popup = { el, from, onKey };
      const go = el.querySelector("[data-ta-go]");
      if (go instanceof HTMLElement) go.focus({ preventScroll: true });
    }
    const stateOf = (/** @type {TeamMember} */ m) =>
      m.access === "invited"
        ? `Invited, the code ends on ${dayOf(m.inviteEndsAt)}`
        : m.access === "ended"
          ? "Invitation ended"
          : "Active";
    /**
     * @param {App} K
     * @param {TeamMember} m
     * @param {TeamRead} d
     * @param {boolean} canEdit
     */
    function line(K, m, d, canEdit) {
      const me = m.memberId === d.viewer.memberId;
      const lastLead = m.role === "partner" && leads() <= 1;
      const acts = !canEdit
        ? ""
        : `<span class="o01ta-acts">
        ${m.access === "active" ? (me ? "" : `<button class="btn sm" data-ta-remove="${K.esc(m.memberId)}">Remove</button>`) : `<button class="btn sm" data-ta-withdraw="${K.esc(m.memberId)}">Withdraw</button>`}
        ${m.access === "ended" ? "" : `<button class="btn sm" data-ta-role="${K.esc(m.memberId)}" ${lastLead ? `disabled aria-describedby="ta-last-${K.esc(m.memberId)}"` : ""}>Change role</button>`}</span>`;
      return `<div class="o01ta-tr" data-ta-row="${K.esc(m.memberId)}"><span class="av" style="--s:30px">${K.esc(String(m.name || "?")[0].toUpperCase())}</span>
      <span class="t"><b>${K.esc(m.name)}${me ? "<em>you</em>" : ""}</b><small>${K.esc(m.email || "")}</small></span>
      <span class="o01ta-role" data-ta-rolew>${K.esc(roleWord(m.role))}</span>
      <span class="o01ta-st ${m.access === "active" ? "" : "muted"}" data-ta-state="${K.esc(m.access || "active")}">${K.esc(stateOf(m))}${lastLead && canEdit ? `<small id="ta-last-${K.esc(m.memberId)}">The only ${K.esc(inText(roleWord("partner")))} of this team: make someone else ${K.esc(inText(roleWord("partner")))} first.</small>` : ""}</span>
      ${acts}</div>`;
    }
    function html(/** @type {App} */ K) {
      if (!S.asked) {
        S.asked = true;
        setTimeout(read, 0);
      }
      const d = S.data;
      const head = `<header class="o01rt-hd"><h1>Team</h1><span class="muted" data-ta-team>${d && d.team ? K.esc(d.team.name) : ""}</span></header>`;
      if (!d)
        return `${head}<section class="card o01ta" data-ta><p class="muted o01ta-none">${S.failed ? "The team could not be read. Try again in a moment." : "Reading the team"}</p></section>`;
      const canEdit = d.viewer.role === "partner" && d.viewer.canEdit === true;
      const ms = d.members;
      const alone = ms.length <= 1;
      const roleSeg = `<span class="o01seg o01ta-rolepick" role="group" aria-label="Role">${["member", "partner"].map(r => `<button type="button" class="${S.role === r ? "on" : ""}" data-ta-pick="${r}" aria-pressed="${S.role === r}">${K.esc(roleWord(r))}</button>`).join("")}</span>`;
      const inviteRow = !canEdit
        ? ""
        : `<div class="o01ta-inv">${alone ? `<span class="o01ta-first" data-ta-first>Invite your first colleague.</span>` : ""}
      <label class="e29-in">${K.ic("user")}<input data-ta-name placeholder="First and last name" value="${K.esc(S.name)}" autocomplete="off"></label>
      <label class="e29-in">${K.ic("mail")}<input data-ta-mail type="email" placeholder="Their e-mail" value="${K.esc(S.mail)}" autocomplete="off"></label>
      ${roleSeg}
      <button class="btn pri" data-ta-invite ${S.name.trim() && okMail() && !S.busy ? "" : "disabled"}>${K.ic("user-plus")}${S.busy ? "Inviting..." : "Invite"}</button></div>`;
      const code = S.code
        ? `<div class="o01ta-code" data-ta-code><div class="t">${codeWords(K)}
      <small data-ta-lost>Lost it? Invite the same e-mail again: a new code replaces this one.</small></div>
      <code data-ta-codev>${K.esc(S.code.code || "")}</code><button class="btn sm o01ta-copy" data-ta-copy aria-live="polite">${S.copied ? "Copied" : "Copy"}</button><button class="btn sm" data-ta-done>Done</button></div>`
        : "";
      return `${head}<section class="card o01ta ${canEdit ? "" : "o01ta-ro"}" data-ta><div class="mh"><h3>People of this team</h3><span class="cntb">${ms.length}</span></div>
      ${inviteRow}${S.err ? `<p class="o01ta-err" data-ta-err>${K.ic("circle-alert")}<span>${K.esc(S.err)}</span></p>` : ""}${code}
      <div class="o01ta-tb">${ms.map(m => line(K, m, d, canEdit)).join("")}</div></section>`;
    }
    document.addEventListener("click", e => {
      const K = APP;
      const t = e.target instanceof Element ? e.target : null;
      if (!K || !S.data || !t) return;
      if (t.closest("[data-ta-invite]")) return invite();
      const pick = t.closest("[data-ta-pick]");
      if (pick instanceof HTMLElement) {
        S.role = pick.dataset.taPick ?? S.role;
        return redraw();
      }
      if (t.closest("[data-ta-done]")) {
        S.code = null;
        S.copied = false;
        return redraw();
      }
      if (t.closest("[data-ta-copy]") && S.code && S.code.code) {
        const done = () => {
          S.copied = true;
          redraw();
          clearTimeout(S.copyT);
          S.copyT = setTimeout(() => {
            S.copied = false;
            redraw();
          }, 2000);
        };
        try {
          navigator.clipboard.writeText(S.code.code).then(done, () => {
            S.err = "The code could not be copied: select it and copy it by hand.";
            redraw();
          });
        } catch (err) {
          S.err = "The code could not be copied: select it and copy it by hand.";
          redraw();
        }
        return;
      }
      const b = t.closest("[data-ta-withdraw],[data-ta-remove],[data-ta-role]");
      if (!(b instanceof HTMLButtonElement) || b.disabled) return;
      const id = b.dataset.taWithdraw || b.dataset.taRemove || b.dataset.taRole,
        m = S.data.members.find(x => x.memberId === id);
      if (m) confirmPopup(K, b, m, b.dataset.taWithdraw ? "withdraw" : b.dataset.taRemove ? "remove" : "role");
    });
    document.addEventListener("input", e => {
      const t = e.target;
      if (!(t instanceof HTMLInputElement)) return;
      if (t.matches("[data-ta-name]")) S.name = t.value;
      else if (t.matches("[data-ta-mail]")) S.mail = t.value;
      else return;
      const b = document.querySelector("[data-ta-invite]");
      if (b instanceof HTMLButtonElement) b.disabled = !(S.name.trim() && okMail()) || S.busy;
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Enter" && e.target instanceof Element && e.target.matches("[data-ta-name],[data-ta-mail]")) {
        e.preventDefault();
        invite();
      }
    });
    /** The full screen's invitation: the server's add-member; the code is kept for codeBox. Answers null, or the refusal in words. */
    /** @param {{ name: string, email: string, role: string }} who */
    async function inviteWith({ name, email, role }) {
      if (!S.data) await read();
      if (!S.data) return "The team could not be read. Try again in a moment.";
      try {
        const j = await act("add-member", { name, email, teamId: S.data.viewer.teamId, industries: [], role });
        S.code = {
          code: j.once && j.once.code,
          days: (j.once && j.once.days) || 7,
          name,
          mail: String(email).toLowerCase(),
          sent: (j.once && j.once.mail) || null
        };
        S.copied = false;
        await read();
        return null;
      } catch (e) {
        await read();
        return e instanceof Error ? e.message : String(e);
      }
    }
    const codeBox = (/** @type {App} */ K) =>
      S.code
        ? `<div class="card o01ta-code o01tm-code" data-ta-code><div class="t">${codeWords(K)}
      <small data-ta-lost>Lost it? Invite the same e-mail again: a new code replaces this one.</small></div>
      <code data-ta-codev>${K.esc(S.code.code || "")}</code><button class="btn sm o01ta-copy" data-ta-copy aria-live="polite">${S.copied ? "Copied" : "Copy"}</button><button class="btn sm" data-ta-done>Done</button></div>`
        : "";
    O01TLIST = {
      html,
      state: () => ({ data: S.data, code: S.code }),
      reread: read,
      invite: inviteWith,
      codeBox,
      mailToast
    };
  })();
}
