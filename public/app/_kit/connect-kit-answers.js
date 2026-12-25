/* What a Connect window shows once the service has answered: the second half of the Connect kit, in a file of its own because
   connect-kit.js is served as it is and has no room left. Loaded right after it (public/app/ui/connector-window.ts).

     failed({ service, steps, boxes, marks, stillMissing })
                    one of four failures, told apart by its icon and by what it marks: a wrong key marks its box, a missing
                    permission its line in the steps; no answer and too many requests are nobody's fault and mark nothing.
                    -> { el, set(answer), clear() }
     connected({ account, testAccount, hidden, group }, { again, choice, hidden })
                    the account that was reached, in place of the steps and the boxes, and "Copy now". A real account has no
                    mark of its own: the service may not say. Above "Copy now", who leaves once it is copied
                    (ctx.state.leaves: former, another CRM's label; sample, whose answer then says told). -> { el, focus() }
                    hidden: the names of what the service keeps from this key, and by name the window's words for it: what it
                    costs and what to do. Said above "Copy now", which stays: the copy works without it.
                    choice: everybody, or one group of the CRM (group: the one in use). The groups are asked for only once one is
                    wanted, and "Copy now" keeps the choice before it asks for the copy. Its words are the window's own.
   The sentences are here and come from the code of the answer, never from the service's own words. */
/**
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").KitTools} Tools
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowKit} WindowKit
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowChoice} Choice
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowGroup} Group
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowAnswer} Answer
 * @typedef {Pick<Window, "document" | "navigator"> & { ConnectKit?: { answers?: (tools: Tools) => Pick<WindowKit, "failed" | "connected"> } }} Page
 */
((/** @type {Page} */ root) => {
  if (!root.ConnectKit) return;
  root.ConnectKit.answers = ({ ctx, el, icon, logoOf, letter, action, boxes, last }) => {
    /** @type {WindowKit["failed"]} */
    function failed({ service, steps, boxes: asked, marks = {}, stillMissing }) {
      const place = el("div", { class: "ck-failed" });
      const mine = () => boxes().filter(b => asked.el.contains(b.input));
      /** the permissions the last failure of this kind named. @type {string[]} */
      let before = [];

      /** bad: something of the person's to fix. wait: nothing of theirs, press again.
       * @param {Parameters<Tools["icon"]>[0]} shape @param {"bad" | "wait"} tone @param {(string | Node)[]} words */
      const say = (shape, tone, ...words) =>
        place.replaceChildren(
          el("p", { role: "alert", "data-tone": tone }, icon(shape), el("span", { class: "ck-says" }, ...words))
        );
      /** Marks a box by its name; with none, the secret one. The sentence is drawn first: it takes its room, and the box is then
       * brought into view beside it. @param {string} [name] @param {boolean} [empty] */
      const point = (name, empty) => {
        const all = mine(),
          secret = all.filter(b => b.input.type === "password"),
          named = all.filter(b => b.name === name);
        const wrong = [named, secret, all].find(some => some.length) ?? [];
        for (const { input } of wrong) {
          input.setAttribute("aria-invalid", "true");
          if (empty) input.value = "";
        }
        last.box = wrong[0]?.input ?? null;
        last.box?.focus();
        last.box?.select();
        /* a box that had the focus already does not come back into view by itself */
        last.box?.scrollIntoView?.({ block: "nearest" });
      };
      const lines = () => [...(steps?.el.querySelectorAll(".ck-perm code") ?? [])].map(n => n.textContent ?? "");
      /** The permissions with their lines, in the order of the steps. "Contact: Title" is on the line "Contact: Read, Create".
       * @param {string[]} names */
      const placed = names => {
        const all = lines(),
          first = (/** @type {string} */ name) => name.split(":")[0];
        return [...new Set(names)]
          .map(name => ({ name, line: all.find(l => l === name) ?? all.find(l => first(l) === first(name)) }))
          .sort((a, b) => (a.line ? all.indexOf(a.line) : all.length) - (b.line ? all.indexOf(b.line) : all.length));
      };
      /** @param {ReturnType<typeof placed>} missing @param {string[]} read */
      const lack = (missing, read) => {
        for (const { line } of missing) {
          const step = line && steps?.stepOf(line);
          if (step) steps?.mark(step, line);
        }
        steps?.read(read.filter(name => !missing.some(m => m.line === name)));
        const same = missing.every(m => before.includes(m.name));
        before = missing.map(m => m.name);
        if (same && stillMissing) return say("lock", "bad", stillMissing);
        const more = missing.length > 1 ? ` +${missing.length - 1}` : "";
        say("lock", "bad", "Missing: ", el("code", { text: missing[0].name }), more);
      };

      const clear = () => {
        place.replaceChildren();
        steps?.mark();
        for (const { input } of mine()) input.removeAttribute("aria-invalid");
        last.box = null;
      };
      last.clear = clear;
      /** @type {ReturnType<WindowKit["failed"]>["set"]} */
      const set = answer => {
        clear();
        if (answer.state !== "failed") return;
        const { code, error, mark = "" } = answer,
          refused = `${service} refused this key.`,
          declared = Object.hasOwn(marks, mark) ? marks[mark] : null,
          missing = !error && (!code || code === "refused") ? placed(answer.missing ?? []) : [];
        if (declared) {
          say(declared.box ? "key" : "lock", "bad", declared.words ?? refused);
          if (declared.step) steps?.mark(declared.step, declared.item);
          if (declared.box) point(declared.box);
        } else if (mark === "saved-key") {
          say("key", "bad", "The saved key cannot be read.");
          point("", true);
        } else if (answer.field === "key") {
          say("key", "bad", "This is not a key.");
          point();
        } else if (missing.length) lack(missing, answer.read ?? []);
        else if (code === "refused" && !error) {
          say("key", "bad", refused);
          point();
        } else if (code === "unavailable")
          say("cloud", "wait", `${error ? (ctx.brand?.name ?? "The server") : service} did not answer.`);
        else if (code === "rate-limited") say("clock", "wait", `${service} asks to wait.`);
        else say("alert", "wait", "The test did not finish.");
        last.failed = true;
        last.label();
      };
      return { el: place, set, clear };
    }

    /** A permission as the service writes it, with its copy button; where there is no clipboard it is selected. @param {string} name */
    function permission(name) {
      const words = el("code", { text: name });
      const copy = el("button", { type: "button", class: "ck-copy", "aria-label": `Copy ${name}` }, icon("copy"));
      copy.addEventListener("click", async () => {
        try {
          await root.navigator.clipboard.writeText(name);
          copy.classList.add("ck-copied");
          copy.replaceChildren(icon("check"));
        } catch {
          root.document.getSelection()?.selectAllChildren(words);
        }
      });
      return [words, copy];
    }

    /** Everybody, or one group. @param {Choice} words @param {Group | null} inUse @param {string} service */
    function choose(words, inUse, service) {
      const way = (/** @type {string} */ value) => el("input", { type: "radio", name: "ck-choice", value });
      const all = way("all"),
        one = way("one"),
        select = el("select", { class: "ck-list", "aria-label": words.one }),
        place = el("div", { class: "ck-failed" }),
        leaves = el("p", { class: "ck-narrower", id: "ck-narrower", role: "status" });
      /** @type {HTMLElement | null} */
      let tryAgain = null;
      let known = false,
        reading = false,
        unread = false;
      /** @param {(Group & { people?: number | null })[]} groups @param {string} picked */
      const fill = (groups, picked) => {
        select.replaceChildren(
          ...groups.map(({ id, label, people }) =>
            el("option", { value: id, text: people == null ? label : `${label} (${people.toLocaleString("en")})` })
          )
        );
        select.value = picked;
      };
      const draw = () => {
        /* the group in use stays in sight when its name is all that is known */
        select.hidden = all.checked || (unread && !select.value);
        const other = one.checked && select.value && select.value !== inUse?.id;
        leaves.textContent = other && ctx.state?.copied !== false ? words.narrower : "";
      };
      /** @param {Answer} answer @param {() => void} [again] */
      const fail = (answer, again) => {
        const lacks = answer.code === "refused" ? answer.missing?.[0] : undefined,
          refused = answer.code === "refused" && !lacks && !answer.error;
        const line = (/** @type {"lock" | "key" | "cloud"} */ shape, /** @type {(string | Node)[]} */ ...says) =>
          el(
            "p",
            { role: "alert", "data-tone": shape === "cloud" ? "wait" : "bad" },
            icon(shape),
            el("span", { class: "ck-says" }, ...says)
          );
        if (lacks)
          place.replaceChildren(
            line("lock", "Missing: ", ...permission(lacks)),
            el("p", { class: "ck-hint", text: words.permissionHint })
          );
        else if (refused) place.replaceChildren(line("key", `${service} refused this key.`));
        else
          place.replaceChildren(
            line("cloud", answer.error ? `${ctx.brand?.name ?? "The server"} did not answer.` : words.noAnswer)
          );
        tryAgain = again ? action("Try again", again).el : null;
        if (tryAgain) place.append(tryAgain);
      };
      async function read(alone = true) {
        if (reading) return;
        reading = true;
        unread = false;
        place.replaceChildren();
        if (!select.value) fill([{ id: "", label: words.reading }], "");
        draw();
        const answer = await words.read(),
          groups = answer.state === "connected" ? answer.groups : undefined;
        reading = false;
        known = !!groups?.length;
        if (groups?.length) {
          const was = select.value || (alone && groups.length === 1 && !inUse ? groups[0].id : ""),
            picked = groups.some(g => g.id === was) ? was : "";
          fill(picked ? groups : [{ id: "", label: words.pick }, ...groups], picked);
        } else if (one.checked) {
          unread = !groups;
          if (groups) {
            all.checked = true;
            place.replaceChildren(el("p", { class: "ck-hint", role: "status", text: words.none }));
          } else fail(answer, retry);
        }
        draw();
      }
      /** The button that asks again goes with its sentence: the focus goes to what came in its place. */
      async function retry() {
        await read();
        (unread && tryAgain ? tryAgain : select.hidden ? all : select).focus();
      }
      /** Nothing is picked: the box says it. */
      const mark = () => {
        if (select.hidden) return tryAgain?.focus();
        select.setAttribute("aria-invalid", "true");
        select.focus();
      };
      for (const radio of [all, one])
        radio.addEventListener("change", () => {
          place.replaceChildren();
          unread = false;
          select.removeAttribute("aria-invalid");
          if (one.checked && !known) void read();
          draw();
        });
      select.addEventListener("change", () => {
        select.removeAttribute("aria-invalid");
        draw();
      });
      /** Keeps the choice; false when it could not, or when nothing is picked. */
      async function save() {
        const id = one.checked ? select.value : null;
        if (id === "") {
          mark();
          return false;
        }
        if (id === (inUse?.id ?? null)) return true;
        const answer = await words.save(id);
        if (answer.state === "connected") return true;
        if (answer.error?.code === "not-found") {
          /* deleted since the groups were read */
          select.value = "";
          await read(false);
          mark();
        } else fail(answer);
        return false;
      }
      (inUse ? one : all).checked = true;
      if (inUse) {
        fill([inUse], inUse.id);
        void read();
      }
      draw();
      const box = el(
        "fieldset",
        { class: "ck-choice" },
        el("legend", { text: words.title }),
        el("label", { class: "ck-way" }, all, words.all),
        el("div", { class: "ck-one" }, el("label", { class: "ck-way" }, one, words.one), select),
        place,
        el("p", { class: "ck-hint", text: words.hint })
      );
      return { el: box, leaves, save };
    }

    /** @type {WindowKit["connected"]} */
    function connected({ account, testAccount, group, hidden = [] }, { again, choice, hidden: words = {} }) {
      const mine = ctx.services?.find(s => s.name === ctx.name);
      const chosen =
        choice && ctx.mayType !== false ? choose(choice, group ?? null, mine?.label ?? ctx.name) : undefined;
      const kept =
        ctx.mayType === false
          ? []
          : hidden.map(name =>
              Object.hasOwn(words, name) ? words[name] : `${mine?.label ?? ctx.name} hides ${name} from this key.`
            );
      /* a member copies nothing, and is told nothing */
      const gone = ctx.mayType === false ? undefined : ctx.state?.leaves;
      const leaving = [
        gone?.sample ? "The sample people, clients and need leave once your CRM is copied." : "",
        gone?.former ? `The people and clients of ${gone.former} leave once ${mine?.label ?? ctx.name} is copied.` : ""
      ].filter(Boolean);
      const copy = action(
        "Copy now",
        async () => {
          if (!chosen || (await chosen.save()))
            ctx.done?.({ result: "connected", next: "copy", ...(gone?.sample ? { told: true } : {}) });
        },
        true
      ).el;
      const other = action("Use another key", () => {
        again();
        boxes()
          .find(b => !b.input.value)
          ?.input.focus();
      }).el;
      /* a key that was just accepted needs no other one, nor another service */
      const found = ctx.state?.state === "connected" && !last.passed;
      const actions = ctx.mayType === false ? [] : found ? [copy, other] : [copy];
      const panel = el(
        "div",
        { class: found ? "ck-account" : "ck-account ck-new" },
        el("p", { class: "ck-now", role: "status" }, icon("check"), "Connected"),
        el("div", { class: "ck-face" }, mine?.logo ? logoOf(mine.logo) : letter(mine?.label ?? ctx.name)),
        account ? el("b", { class: "ck-whose", id: "ck-whose", title: account, text: account }) : null,
        testAccount ? el("span", { class: "ck-pill" }, icon("flask"), "Test account") : null,
        chosen?.el ?? null,
        kept.length
          ? el("p", { class: "ck-hidden", id: "ck-hidden" }, icon("alert"), el("span", { text: kept.join(" ") }))
          : null,
        leaving.length ? el("p", { class: "ck-leaves", id: "ck-leaves", text: leaving.join(" ") }) : null,
        chosen?.leaves ?? null,
        actions.length ? el("div", { class: "ck-actions" }, ...actions) : null
      );
      const described = [
        account && "ck-whose",
        kept.length && "ck-hidden",
        leaving.length && "ck-leaves",
        chosen && "ck-narrower"
      ]
        .filter(Boolean)
        .join(" ");
      if (described) copy.setAttribute("aria-describedby", described);
      const focus = () => {
        const to = actions[0] ?? panel.closest(".ck-card")?.querySelector(".ck-close");
        if (to && "focus" in to && typeof to.focus === "function") to.focus();
      };
      return { el: panel, focus };
    }
    return { failed, connected };
  };
})(window);
