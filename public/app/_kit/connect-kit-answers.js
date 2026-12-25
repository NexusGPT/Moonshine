/* What a Connect window shows once the service has answered: the second half of the Connect kit, in a file of its own because
   connect-kit.js is served as it is and has no room left. Loaded right after it (public/app/ui/connector-window.ts).

     failed({ service, steps, boxes, marks, stillMissing })
                    one of four failures, told apart by its icon and by what it marks: a wrong key marks its box, a missing
                    permission its line in the steps; no answer and too many requests are nobody's fault and mark nothing.
                    -> { el, set(answer), clear() }
     connected({ account, testAccount }, { again })
                    the account that was reached, in place of the steps and the boxes, and "Copy now". A real account has no
                    mark of its own: the service may not say. Above "Copy now", who leaves once it is copied
                    (ctx.state.leaves.former, another CRM's label). -> { el, focus() }
   The sentences are here and come from the code of the answer, never from the service's own words. */
/**
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").KitTools} Tools
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowKit} WindowKit
 * @typedef {Pick<Window, "document"> & { ConnectKit?: { answers?: (tools: Tools) => Pick<WindowKit, "failed" | "connected"> } }} Page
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

    /** @type {WindowKit["connected"]} */
    function connected({ account, testAccount }, { again }) {
      const mine = ctx.services?.find(s => s.name === ctx.name);
      const copy = action("Copy now", () => ctx.done?.({ result: "connected", next: "copy" }), true).el;
      const other = action("Use another key", () => {
        again();
        boxes()
          .find(b => !b.input.value)
          ?.input.focus();
      }).el;
      /* a key that was just accepted needs no other one, nor another service */
      const found = ctx.state?.state === "connected" && !last.passed;
      const actions = ctx.mayType === false ? [] : found ? [copy, other] : [copy];
      const former = actions.length ? ctx.state?.leaves?.former : null;
      const panel = el(
        "div",
        { class: found ? "ck-account" : "ck-account ck-new" },
        el("p", { class: "ck-now", role: "status" }, icon("check"), "Connected"),
        el("div", { class: "ck-face" }, mine?.logo ? logoOf(mine.logo) : letter(mine?.label ?? ctx.name)),
        account ? el("b", { class: "ck-whose", id: "ck-whose", title: account, text: account }) : null,
        testAccount ? el("span", { class: "ck-pill" }, icon("flask"), "Test account") : null,
        former
          ? el("p", {
              class: "ck-leaves",
              id: "ck-leaves",
              text: `The people and clients of ${former} leave once ${mine?.label ?? ctx.name} is copied.`
            })
          : null,
        actions.length ? el("div", { class: "ck-actions" }, ...actions) : null
      );
      const described = [account && "ck-whose", former && "ck-leaves"].filter(Boolean).join(" ");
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
