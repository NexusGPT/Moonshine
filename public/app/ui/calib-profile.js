/* Fed by the app's own person records: a section the record lacks is left out, no line is invented. Blind by default: "Candidate A".
     O01CALPROF.render(el, person, opts) -> { el, setBlind(bool), setAssessment(weights), openAssessment(bool), destroy() }
     O01CALPROF.pair(elA, elB, pa, pb, opts) -> { a, b, setBlind, setAssessment, openAssessment, level(), destroy() }
   person: { id, name, title, place, years, about, roles: [{ t, c, y, d }], edu: [text], langs: [text], skills: [text],
             scores: { C: 0..10 }, musts: { M: bool }, proof: { C|M: [the line the AI quoted] }, unread: the AI has not read them }
   opts: { blind, label, criteria: [{ id, name }], musts: [{ id, name }], weights: { C: w }, open, onToggle(open) }
   The match of "Current assessment" is CalibEngine.score(person, weights) (calib-engine.js), each criterion's percent its reading times 10. */
export let O01CALPROF;

import { CalibEngine } from "./calib-engine.js";

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const esc = t =>
      String(t == null ? "" : t).replace(
        /[&<>"]/g,
        c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]
      );
    const SHAPE =
      '<svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" fill="#e7e2dc"/><circle cx="36" cy="28" r="13" fill="#c9c1b8"/><path d="M12 68c2-14 12-22 24-22s22 8 24 22" fill="#c9c1b8"/></svg>';
    const CHEV =
      '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const MARK =
      '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#0078d7"/><path d="M5 8.4l2 2 4-4.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const initials = t =>
      String(t || "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0])
        .join("")
        .toUpperCase() || "·";
    const TONES = ["#5b6b7c", "#6a5d7b", "#4f7366", "#7a6250", "#4d6585", "#6b6f45"];
    const tone = t => TONES[[...String(t || "")].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
    const score = (p, w) => (CalibEngine && w ? Math.round(CalibEngine.score(p, w)) : 0);

    function card(sec, title, body) {
      return body
        ? `<section class="pk-card" data-section="${sec}">${title ? `<h2 class="pk-title">${title}</h2>` : ""}${body}</section>`
        : "";
    }
    function asmHtml(p, o, open) {
      if (p.unread)
        return `<div class="pk-asm" data-asm><div class="pk-asm-row"><span class="pk-asm-app">${MARK}</span><span class="pk-asm-word" data-unread>Not read by the AI yet: judge on the profile</span></div></div>`;
      const w = o.weights || {},
        m = score(p, w),
        crit = o.criteria || [],
        musts = o.musts || [];
      const msg = musts
        .map(x => {
          const ok = !p.musts || p.musts[x.id] !== false;
          return `<span class="pk-asm-must ${ok ? "is-yes" : "is-no"}" title="${esc(x.name)}: ${ok ? "yes" : "no"}">${ok ? "✓" : "–"}</span>`;
        })
        .join("");
      const proof = (id, low) => {
        const ws = (p.proof && p.proof[id]) || [];
        return ws.length
          ? `<div class="pk-asm-proof">${ws
              .slice(0, 4)
              .map(x => `“${esc(x)}”`)
              .join(", ")}</div>`
          : low
            ? `<div class="pk-asm-abs">Nothing in this profile names it</div>`
            : "";
      };
      const body = `<div class="pk-asm-body" ${open ? "" : "hidden"}>
      ${musts
        .map(x => {
          const ok = !p.musts || p.musts[x.id] !== false;
          return `<div class="pk-asm-mline" data-must="${esc(x.id)}"><span class="pk-asm-mname">${esc(x.name)}: ${ok ? "yes" : "no"}</span>${proof(x.id, !ok)}</div>`;
        })
        .join("")}
      ${crit
        .map(c => {
          const v = p.scores && p.scores[c.id] != null ? p.scores[c.id] : 0,
            nr = (o.unread || []).includes(c.id);
          return `<div class="pk-asm-crit" data-crit="${esc(c.id)}"><div class="pk-asm-ctop"><span class="pk-asm-cname">${esc(c.name)}</span>${nr ? `<span class="pk-asm-nr" data-unread>not read yet</span>` : `<span class="pk-asm-pct" data-pct="${v * 10}">${v * 10}%</span>`}<span class="pk-asm-counts" data-counts="${w[c.id] != null ? w[c.id] : 0}">counts for ${w[c.id] != null ? w[c.id] : 0}%</span></div>${nr ? "" : proof(c.id, !v)}</div>`;
        })
        .join("")}
      <p class="pk-asm-foot">The match is each criterion's percent times what it counts for. ${o.single ? "Only approved changes affect your weights." : "It changes with every answer."}</p></div>`;
      return `<div class="pk-asm ${open ? "is-open" : ""}" data-asm><div class="pk-asm-row" role="button" tabindex="0" aria-expanded="${open}" data-asm-row><span class="pk-asm-app">${MARK}</span><span class="pk-asm-word">Current assessment</span><span class="pk-asm-match"><span class="pk-asm-num" data-match="${m}">${m}%</span> match</span><span class="pk-asm-bar"><span class="pk-asm-fill" style="width:${Math.max(0, Math.min(100, m))}%"></span></span>${msg ? `<span class="pk-asm-musts">${msg}</span>` : ""}<span class="pk-asm-chev">${CHEV}</span></div>${body}</div>`;
    }
    function html(p, o, blind, open) {
      const who = blind ? o.label || "Candidate" : p.name || o.label || "Candidate";
      const cur = (p.roles || [])[0],
        school = (p.edu || [])[0];
      const orgs = [
        cur && cur.c
          ? `<span class="pk-org"><i class="pk-logo pk-s20" style="background:${tone(cur.c)}">${esc(initials(cur.c))}</i><span title="${esc(cur.c)}">${esc(cur.c)}</span></span>`
          : "",
        school
          ? `<span class="pk-org"><i class="pk-logo pk-s20 pk-cert">${esc(initials(school))}</i><span title="${esc(school)}">${esc(school)}</span></span>`
          : ""
      ]
        .filter(Boolean)
        .join("");
      const where = [p.place, p.years].filter(Boolean).map(esc).join(" · ");
      const top = `<section class="pk-card pk-top" data-section="top"><div class="pk-banner pk-b${(String(p.id).length + (p.roles || []).length) % 8}"></div><div class="pk-topbody"><div class="pk-photo ${blind ? "pk-blur" : ""}">${SHAPE}</div>
      <div class="pk-who"><h1 class="pk-name" data-pk-name>${esc(who)}</h1>${p.title ? `<p class="pk-headline" title="${esc(p.title)}">${esc(p.title)}</p>` : ""}${where ? `<p class="pk-where pk-muted">${where}</p>` : ""}${orgs ? `<div class="pk-orgs-line">${orgs}</div>` : ""}</div></div>
      ${asmHtml(p, o, open)}</section>`;
      const roles = (p.roles || []).filter(r => r.t || r.c);
      const exp = roles.length
        ? `<ul class="pk-list">${roles.map(r => `<li class="pk-item"><i class="pk-logo" style="background:${tone(r.c || r.t)}">${esc(initials(r.c || r.t))}</i><div class="pk-body"><p class="pk-h">${esc(r.t || r.c)}</p>${r.t && r.c ? `<p class="pk-line">${esc(r.c)}</p>` : ""}${r.y ? `<p class="pk-line pk-muted">${esc(r.y)}</p>` : ""}${r.d ? `<p class="pk-line pk-text pk-clamp2">${esc(r.d)}</p>` : ""}</div></li>`).join("")}</ul>`
        : "";
      const edu = (p.edu || []).length
        ? `<ul class="pk-list">${p.edu.map(t => `<li class="pk-item"><i class="pk-logo pk-cert">${esc(initials(t))}</i><div class="pk-body"><p class="pk-h">${esc(t)}</p></div></li>`).join("")}</ul>`
        : "";
      const sk = (p.skills || []).length
        ? `<ul class="pk-list pk-nologo">${p.skills
            .slice(0, 3)
            .map(t => `<li class="pk-item"><div class="pk-body"><p class="pk-h">${esc(t)}</p></div></li>`)
            .join(
              ""
            )}</ul>${p.skills.length > 3 ? `<p class="pk-foot pk-muted">and ${p.skills.length - 3} more skill${p.skills.length - 3 === 1 ? "" : "s"}: ${esc(p.skills.slice(3, 9).join(" · "))}${p.skills.length > 9 ? " …" : ""}</p>` : ""}`
        : "";
      const lang = (p.langs || []).length
        ? `<ul class="pk-list pk-nologo">${p.langs.map(t => `<li class="pk-item"><div class="pk-body"><p class="pk-h">${esc(t)}</p></div></li>`).join("")}</ul>`
        : "";
      /* blind: an About that names the person is left out (it would show the name) */
      const named = String(p.name || "")
        .toLowerCase()
        .split(/[^a-z\u00c0-\u024f]+/)
        .filter(x => x.length > 2)
        .some(x =>
          String(p.about || "")
            .toLowerCase()
            .includes(x)
        );
      const about =
        p.about && !(blind && named)
          ? `<div class="pk-aboutb"><p class="pk-text pk-clamp3" title="${esc(p.about)}">${esc(p.about)}</p></div>`
          : "";
      return (
        top +
        card("about", "About", about) +
        card("exp", "Experience", exp) +
        card("edu", "Education", edu) +
        card("skills", "Skills", sk) +
        card("lang", "Languages", lang)
      );
    }
    function render(el, p, o) {
      o = o || {};
      let blind = o.blind !== false,
        open = !!o.open;
      const root = document.createElement("div");
      root.className = "pk-profile pk-page";
      root.dataset.person = p.id;
      const draw = () => {
        root.innerHTML = html(p, o, blind, open);
        root.setAttribute("aria-label", blind ? o.label || "Candidate" : p.name || o.label || "");
      };
      draw();
      el.innerHTML = "";
      el.appendChild(root);
      el.classList.add("pk-col");
      const toggle = () => {
        open = !open;
        const a = root.querySelector("[data-asm]");
        a.classList.toggle("is-open", open);
        a.querySelector("[data-asm-row]").setAttribute("aria-expanded", open);
        a.querySelector(".pk-asm-body").hidden = !open;
        if (o.onToggle) o.onToggle(open);
      };
      root.addEventListener("click", e => {
        if (e.target.closest("[data-asm-row]")) toggle();
      });
      root.addEventListener("keydown", e => {
        if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-asm-row]")) {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }
      });
      return {
        el: root,
        person: p,
        setBlind(v) {
          blind = !!v;
          const n = root.querySelector("[data-pk-name]");
          if (n) n.textContent = blind ? o.label || "Candidate" : p.name || o.label || "";
          const ph = root.querySelector(".pk-photo");
          if (ph) ph.classList.toggle("pk-blur", blind);
          root.setAttribute("aria-label", n ? n.textContent : "");
        },
        setAssessment(w) {
          o.weights = w;
          const a = root.querySelector("[data-asm]");
          const t = document.createElement("div");
          t.innerHTML = asmHtml(p, o, open);
          a.replaceWith(t.firstElementChild);
        },
        openAssessment(v) {
          if (!!v !== open) toggle();
        },
        isOpen: () => open,
        destroy() {
          root.remove();
        }
      };
    }
    /* the two columns: cards with the same section are made level (the taller sets both), a missing section leaves a gap of the other's height */
    function pair(elA, elB, pa, pb, o) {
      o = o || {};
      const L = o.labels || ["Candidate A", "Candidate B"];
      let a, b;
      const level = () => {
        [a, b].forEach(x => x.el.querySelectorAll(".pk-gap").forEach(g => g.remove()));
        [a, b].forEach(x =>
          x.el.querySelectorAll(".pk-card, .pk-asm-row").forEach(c => {
            c.style.minHeight = "";
            c.style.marginTop = "";
          })
        );
        const order = ["top", "about", "exp", "edu", "skills", "lang"];
        order.forEach(s => {
          const ca = a.el.querySelector(`[data-section="${s}"]`),
            cb = b.el.querySelector(`[data-section="${s}"]`);
          if (s === "top" && ca && cb) {
            const ra = ca.querySelector("[data-asm]"),
              rb = cb.querySelector("[data-asm]");
            const ta = ra.getBoundingClientRect().top - ca.getBoundingClientRect().top,
              tb = rb.getBoundingClientRect().top - cb.getBoundingClientRect().top;
            if (Math.abs(ta - tb) > 0.5) (ta < tb ? ra : rb).style.marginTop = Math.abs(ta - tb) + "px";
          }
          if (ca && cb) {
            const h = Math.max(ca.offsetHeight, cb.offsetHeight);
            ca.style.minHeight = cb.style.minHeight = h + "px";
          } else if (ca || cb) {
            const has = ca || cb,
              other = ca ? b : a,
              g = document.createElement("div");
            g.className = "pk-gap";
            g.setAttribute("aria-hidden", "true");
            g.style.height = has.offsetHeight + "px";
            /* calib-end: a profile with no About text beside one that has it shows one quiet line in the empty cell, top-aligned;
             an About hidden while blind (it names the person) keeps the plain gap: the line would not be true */
            if (s === "about" && !String(other.person.about || "").trim()) {
              g.className = "pk-gap pk-card pk-noabout";
              g.removeAttribute("aria-hidden");
              g.dataset.noabout = "";
              g.innerHTML = '<p class="pk-noab">No About in this profile</p>';
            }
            const after = order
              .slice(0, order.indexOf(s))
              .reverse()
              .map(x => other.el.querySelector(`[data-section="${x}"]`))
              .find(Boolean);
            if (after) after.after(g);
            else other.el.prepend(g);
          }
        });
      };
      const tog = () => {
        level();
        if (o.onToggle) o.onToggle();
      };
      a = render(elA, pa, { ...o, label: L[0], onToggle: tog });
      b = render(elB, pb, { ...o, label: L[1], onToggle: tog });
      level();
      return {
        a,
        b,
        level,
        setBlind(v) {
          a.setBlind(v);
          b.setBlind(v);
          level();
        },
        setAssessment(w) {
          a.setAssessment(w);
          b.setAssessment(w);
          level();
        },
        openAssessment(v) {
          a.openAssessment(v);
          b.openAssessment(v);
          level();
        },
        destroy() {
          a.destroy();
          b.destroy();
        }
      };
    }
    O01CALPROF = { render, pair, version: "1" };
  })();
}
