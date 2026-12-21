/* Welcome: the sign-in page of Moonshine (design/welcome/index.html, version 1; the states are docs/surfaces/welcome.md "Built states").
   Plain script, no library, no file of the app's kit: it draws before any session exists.

   What it reads, all on this server:
     GET /api/welcome         which state: firstAccountOpen, signUpCode ("setup" | "invitation" | null), signIn.start.kind, signUpClosed
     GET /api/auth/get-session  a visitor who is signed in: to the app (here, in go() below), or to "Name your team" while the first team is missing
     GET /api/v3/boot/app     the brand of the settings file (name, logo)
     GET /api/healthz         the version of this installation
   What it sends: POST /api/auth/sign-in/email, POST /api/auth/sign-up/email, POST /api/welcome/first-team.
   After a success the browser loads the app's first page again (/app/ui/index.html), so the app starts with the person's session. */
(function () {
  "use strict";
  const APP = "/app/ui/index.html";
  const NO_ANSWER = () => W.product + "'s server does not answer. Check that it runs, then try again.";
  const WRONG = "The e-mail or the password is wrong.";
  const RULES = {
    name: { ok: v => v.trim().length > 1, why: "Type your name." },
    email: { ok: v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim()), why: "Type a full e-mail address." },
    password: { ok: v => v.length >= 10, why: "Use at least 10 characters." },
    code: { ok: v => v.trim().length > 0, why: "Type the code." },
    team: { ok: v => v.trim().length > 0, why: "Type a team name." }
  };
  const ARROW = '<path d="M5 12h14M13 6l6 6-6 6"/>',
    TURN = '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>';
  const W = { state: null, info: null, busy: false, refusal: "", product: "Moonshine", lead: "team lead" };
  /* the lead's role word of the settings (words.roles.lead of the boot read), with its article: "a team lead", "an account lead" */
  const aLead = () => (/^[aeiou]/i.test(W.lead) ? "an " : "a ") + W.lead;
  window.MSWELCOME = W; /* read by the page test */
  const $ = id => document.getElementById(id);
  const esc = s =>
    String(s == null ? "" : s).replace(
      /[&<>"']/g,
      c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );

  /* ---- the left half: as drawn ---- */
  const mark = fill =>
    '<svg viewBox="-6.42 192.115 128 128" aria-hidden="true"><path d="m110.5 223.8-60.32 38.34v-14.11l50.01-31.41c0.1249-0.1873 0.06244-0.4371-0.1249-0.562l-39.4-21.6-57.13 31.78v60l54.51 31.53 53.57-34.65v-58.88c0-0.3746-0.6868-0.6244-1.124-0.4371zm-66.37 78.74-34.22-19.67v-52.95l50.64-29.6 29.72 16.61-46.14 28.35v57.26z" fill="' +
    fill +
    '"/></svg>';
  $("mark").innerHTML = mark("#ffffff");
  $("mark").style.display = "inline-flex";
  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still) {
    const M = $("motes");
    for (let i = 0; i < 9; i++) {
      const m = document.createElement("i");
      m.className = "mote";
      m.style.left = 46 + Math.random() * 44 + "%";
      m.style.top = 34 + Math.random() * 34 + "%";
      m.style.setProperty("--dx", Math.random() * 60 - 30 + "px");
      m.style.animationDuration = 9 + Math.random() * 9 + "s";
      m.style.animationDelay = -Math.random() * 14 + "s";
      const s = 3 + Math.random() * 4;
      m.style.width = m.style.height = s + "px";
      M.appendChild(m);
    }
    const L = document.querySelector(".l"),
      cards = [...document.querySelectorAll(".card")],
      glasses = [...document.querySelectorAll(".glass")];
    L.addEventListener("pointermove", e => {
      const r = L.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width - 0.5,
        y = (e.clientY - r.top) / r.height - 0.5;
      cards.forEach((c, i) => {
        c.style.setProperty("--ry", x * (7 + i * 2) + "deg");
        c.style.setProperty("--rx", -y * (6 + i * 2) + "deg");
      });
      glasses.forEach(g => {
        const b = g.getBoundingClientRect();
        g.style.setProperty("--mx", e.clientX - b.left + "px");
        g.style.setProperty("--my", e.clientY - b.top + "px");
      });
    });
    L.addEventListener("pointerleave", () =>
      cards.forEach(c => {
        c.style.setProperty("--ry", "0deg");
        c.style.setProperty("--rx", "0deg");
      })
    );
  }

  /* ---- the five states (STATES.md): title, sentence, fields, one button, one quiet line, one link top right ---- */
  const F = {
    name: { label: "Your name", type: "text", auto: "name", ph: "Mara Lindqvist" },
    email: { label: "E-mail", type: "email", auto: "email", ph: "you@agency.example" },
    password: { label: "Password", type: "password", auto: "new-password", ph: "At least 10 characters" },
    signinPassword: { key: "password", label: "Password", type: "password", auto: "current-password", ph: "" },
    setup: {
      key: "code",
      label: "Setup code",
      type: "text",
      auto: "off",
      ph: "",
      help: "Shown once in the server's console when it started."
    },
    invite: {
      key: "code",
      label: "Invitation code",
      type: "text",
      auto: "off",
      ph: "",
      get help() {
        return "Your " + W.lead + " has it. It works once, for 7 days.";
      }
    },
    team: { label: "Team name", type: "text", auto: "organization", ph: "" }
  };
  const STATES = {
    first: () => ({
      title: "Create the first account",
      sub: "You become the administrator and " + aLead() + ".",
      fields: ["name", "email", "password"].concat(W.info && W.info.signUpCode === "setup" ? ["setup"] : []),
      button: "Create the first account",
      note: "No API key needed to start.",
      top: null
    }),
    signin: () => ({
      title: "Sign in",
      sub: "Welcome back.",
      fields: ["email", "signinPassword"],
      button: "Sign in",
      note: "",
      top: { text: "Invited by your " + W.lead + "?", link: "Create your account", to: "invited" }
    }),
    invited: () => ({
      title: "Create your account",
      sub: "Your " + W.lead + " invited this e-mail.",
      fields: ["name", "email", "password", "invite"],
      button: "Create my account",
      note: "",
      top: { text: "Already have an account?", link: "Sign in", to: "signin" }
    }),
    team: () => ({
      title: "Name your team",
      sub: "You can change it later on the Team screen.",
      fields: ["team"],
      button: "Open " + W.product,
      note: "",
      top: null
    }),
    elsewhere: () => ({
      title: "Sign in",
      sub: "Welcome back.",
      fields: [],
      button: "Continue with " + wayLabel(),
      note: "",
      top: null
    })
  };
  /* the sign-in's own declared label (signIn.label of GET /api/welcome) when the answer carries it, else the way's name with a capital */
  function wayLabel() {
    const lb = W.info && W.info.signIn && W.info.signIn.label;
    if (typeof lb === "string" && lb.trim()) return lb.trim();
    const w = String((W.info && W.info.signIn && W.info.signIn.way) || "")
      .replace(/[-_]+/g, " ")
      .trim();
    return w ? w.charAt(0).toUpperCase() + w.slice(1) : "your sign-in";
  }
  const keyOf = f => F[f].key || f;

  function field(f, i) {
    const d = F[f],
      k = keyOf(f),
      id = "x-" + k,
      pw = d.type === "password";
    const input =
      '<input id="' +
      id +
      '" name="' +
      k +
      '" type="' +
      d.type +
      '" autocomplete="' +
      d.auto +
      '"' +
      (d.ph ? ' placeholder="' + esc(d.ph) + '"' : "") +
      (d.help ? ' aria-describedby="' + id + '-help"' : "") +
      ' aria-errormessage="' +
      id +
      '-why" spellcheck="false">';
    return (
      '<label class="in" style="animation-delay:' +
      (0.44 + i * 0.06).toFixed(2) +
      's" id="l-' +
      k +
      '" for="' +
      id +
      '">' +
      esc(d.label) +
      (pw
        ? '<span class="pw">' +
          input +
          '<button type="button" class="show" tabindex="-1" aria-label="Show the password" data-show>Show</button></span>'
        : input) +
      (d.help ? '<span class="help" id="' + id + '-help">' + esc(d.help) + "</span>" : "") +
      '<span class="why" id="' +
      id +
      '-why" aria-live="polite">' +
      esc(RULES[k === "team" ? "team" : k].why) +
      "</span></label>"
    );
  }

  function draw(state) {
    W.state = state;
    W.busy = false;
    const s = STATES[state](),
      f = $("f");
    document.body.dataset.state = state;
    f.innerHTML =
      '<h1 class="in" style="animation-delay:.3s" id="h">' +
      esc(s.title) +
      "</h1>" +
      (s.sub ? '<p class="sub in" style="animation-delay:.36s">' + esc(s.sub) + "</p>" : "") +
      s.fields.map(field).join("") +
      '<p class="refused" id="refused" role="alert" aria-live="assertive">' +
      esc(W.refusal) +
      "</p>" +
      '<button class="in" style="animation-delay:' +
      (0.5 + s.fields.length * 0.06).toFixed(2) +
      's" id="go" type="submit"><span>' +
      esc(s.button) +
      '</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      ARROW +
      "</svg></button>" +
      (s.note
        ? '<div class="note in" style="animation-delay:' +
          (0.6 + s.fields.length * 0.06).toFixed(2) +
          's"><i></i>' +
          esc(s.note) +
          "</div>"
        : "");
    $("top").innerHTML = s.top
      ? esc(s.top.text) + '<a href="#' + s.top.to + '" data-to="' + s.top.to + '">' + esc(s.top.link) + "</a>"
      : "";
    W.refusal = "";
  }

  /* ---- what the person types ---- */
  const form = () => $("f");
  function check(k, show) {
    const inp = form().elements[k];
    if (!inp || !RULES[k]) return true;
    const good = RULES[k].ok(inp.value),
      lab = $("l-" + k);
    if (show || good) {
      lab.classList.toggle("bad", !good);
      inp.setAttribute("aria-invalid", good ? "false" : "true");
    }
    return good;
  }
  document.addEventListener("input", e => {
    const k = e.target && e.target.name;
    if (k && RULES[k] && RULES[k].ok(e.target.value)) check(k, false);
  });
  document.addEventListener("focusout", e => {
    const k = e.target && e.target.name;
    if (k && RULES[k] && e.target.value !== "") check(k, true);
  });
  document.addEventListener("click", e => {
    const sh = e.target.closest("[data-show]");
    if (sh) {
      e.preventDefault();
      if (W.busy) return;
      const inp = sh.parentNode.querySelector("input"),
        on = inp.type === "password";
      inp.type = on ? "text" : "password";
      sh.textContent = on ? "Hide" : "Show";
      sh.setAttribute("aria-label", on ? "Hide the password" : "Show the password");
      inp.focus();
      return;
    }
    const to = e.target.closest("[data-to]");
    if (to) {
      e.preventDefault();
      if (W.busy) return;
      history.replaceState(null, "", to.dataset.to === "invited" ? "#invited" : location.pathname);
      draw(to.dataset.to);
      focusFirst();
    }
  });
  function focusFirst() {
    const i = form().querySelector("input");
    (i || $("go")).focus();
  }

  function refuse(text) {
    W.refusal = "";
    const r = $("refused");
    if (r) r.textContent = text;
  }
  function busy(on) {
    W.busy = on;
    const go = $("go");
    if (!go) return;
    go.classList.toggle("busy", on);
    go.setAttribute("aria-busy", on ? "true" : "false");
    go.querySelector("svg").innerHTML = on ? TURN : ARROW;
    [...form().querySelectorAll("input")].forEach(i => {
      i.readOnly = on;
    });
  }

  async function post(url, body) {
    let r;
    try {
      r = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body)
      });
    } catch (e) {
      return { status: 0, body: null };
    }
    let j = null;
    try {
      j = await r.json();
    } catch (e) {
      j = null;
    }
    return { status: r.status, body: j, retry: r.headers.get("x-retry-after") || r.headers.get("retry-after") };
  }
  const message = b => (b && (b.message || (b.error && b.error.message))) || "";
  function later(retry) {
    const s = Number(retry);
    if (!(s > 0)) return "Try again in 15 minutes.";
    if (s < 60) return "Try again in " + Math.ceil(s) + (Math.ceil(s) === 1 ? " second." : " seconds.");
    const m = Math.ceil(s / 60);
    return "Try again in " + m + (m === 1 ? " minute." : " minutes.");
  }
  /* the sentence of a refusal or a fault, by the server's own words (STATES.md "What every state does") */
  function sentence(kind, a) {
    if (a.status === 0 || (a.status >= 500 && !message(a.body))) return NO_ANSWER();
    if (a.status === 429)
      return (message(a.body) || "Too many requests. Please try again later.") + " " + later(a.retry);
    if (kind === "signin" && a.status === 401) return WRONG;
    return message(a.body) || NO_ANSWER();
  }

  form().addEventListener("submit", async e => {
    e.preventDefault();
    if (W.busy) return;
    const s = W.state;
    if (s === "elsewhere") {
      const u = W.info && W.info.signIn && W.info.signIn.start && W.info.signIn.start.url;
      if (u) {
        busy(true);
        location.assign(u);
      }
      return;
    }
    if (s === "boot") {
      busy(true);
      return start();
    }
    const keys = [...form().querySelectorAll("input")].map(i => i.name);
    let first = null;
    for (const k of keys) {
      if (!check(k, true) && !first) first = k;
    }
    if (first) {
      form().elements[first].focus();
      return;
    }
    const v = k => form().elements[k].value,
      body = {};
    refuse("");
    busy(true);
    let a;
    if (s === "signin")
      a = await post("/api/auth/sign-in/email", { email: v("email").trim(), password: v("password") });
    else if (s === "first" || s === "invited") {
      body.name = v("name").trim();
      body.email = v("email").trim();
      body.password = v("password");
      if (keys.indexOf("code") >= 0) body.code = v("code").trim();
      a = await post("/api/auth/sign-up/email", body);
    } else if (s === "team") a = await post("/api/welcome/first-team", { teamName: v("team").trim() });
    if (a.status === 200) {
      if (s === "first") {
        draw("team");
        focusFirst();
        return;
      }
      return go();
    }
    busy(false);
    refuse(sentence(s === "signin" ? "signin" : "other", a));
    if (s === "team" && a.status === 409) return go(); /* the first team exists already: the app opens */
  });

  /* the one place where a signed-in visitor is sent to the app */
  function go() {
    location.replace(APP);
  }

  /* ---- which state: the server decides (GET /api/welcome), never a guess of the page ---- */
  async function read(url) {
    try {
      const r = await fetch(url, { credentials: "same-origin", headers: { accept: "application/json" } });
      return { status: r.status, body: r.ok ? await r.json() : null };
    } catch (e) {
      return { status: 0, body: null };
    }
  }
  async function start() {
    const [wel, ses, app, hz] = await Promise.all([
      read("/api/welcome"),
      read("/api/auth/get-session"),
      read("/api/v3/boot/app"),
      read("/api/healthz")
    ]);
    const brand = app.body && app.body.brand;
    const lead = app.body && app.body.words && app.body.words.roles && app.body.words.roles.lead;
    if (lead) W.lead = String(lead).toLowerCase();
    if (brand && brand.name) {
      W.product = brand.name;
      $("pname").textContent = brand.name;
      document.title = brand.name + " · Welcome";
    }
    /* the accent of the settings file colours what the design draws in the moon colour (the words "your own.", the dots, the bars, the ring) */
    if (brand && /^#[0-9a-fA-F]{6}$/.test(String(brand.accent || "")))
      document.documentElement.style.setProperty("--moon", brand.accent);
    if (brand && brand.logo) $("mark").innerHTML = '<img src="' + esc(brand.logo) + '" alt="">';
    /* the product's own name with no logo of the settings: the whole logo of brand/lockup.svg (the mark and the word), white on the photograph */
    if (brand && !brand.logo && brand.name === "Moonshine") {
      try {
        const r = await fetch("/brand/lockup.svg");
        if (r.ok) {
          $("mark").innerHTML = (await r.text()).split('fill="#000"').join('fill="#fff"');
          $("mark").classList.add("lockup");
          $("pname").hidden = true;
        }
      } catch (e) {
        /* the mark and the name stay */
      }
    }
    $("ver").textContent = hz.body && hz.body.version ? "Version " + hz.body.version : "Version";
    if (wel.status !== 200 || !wel.body) {
      W.info = null;
      W.refusal = NO_ANSWER();
      draw("signin");
      W.state = "boot";
      return;
    }
    W.info = wel.body;
    const signedIn = ses.status === 200 && ses.body && ses.body.user;
    /* a session with no team, sent here by the app's gate (#team): Name your team. Never back to the app from #team, so the two
       pages never send each other round; the server's own sentence answers a person who may not make the first team */
    if (signedIn) {
      if (wel.body.firstAccountOpen || location.hash === "#team") {
        draw("team");
        return;
      }
      return go();
    }
    const kind = wel.body.signIn && wel.body.signIn.start && wel.body.signIn.start.kind;
    if (kind && kind !== "form") return draw("elsewhere");
    if (wel.body.firstAccountOpen && wel.body.signUpCode !== "invitation") return draw("first");
    draw(location.hash === "#invited" ? "invited" : "signin");
  }
  start();
})();
