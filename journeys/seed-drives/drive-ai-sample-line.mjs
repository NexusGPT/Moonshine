// MS_BASE=http://127.0.0.1:<port> RUNNER=canned|direct node drive-ai-sample-line.mjs
// The line of a sample AI answer (public/app/ui/ai-sample-line.js) on New need: a job text read by the step read-need fills two
// cards, the drafted criteria and the search; each shows "Sample answer: ..." beside it when the answer is the canned runner's
// sample, and shows nothing when a model answered (RUNNER=direct, the repository's stub model server/ai/fixtures/chat-stub.mjs,
// sent the input of one of the step's own cases). A server of its own with an empty database; an invented first account.
// Every request that leaves this machine is aborted and counted. PICS=<folder> writes pictures at 1440x900.
import path from "node:path";
const BASE = (process.env.MS_BASE || "http://127.0.0.1:5740").replace(/\/$/, "");
const RUNNER = process.env.RUNNER || "canned";
const PICS = process.env.PICS || "";
/* canned: a text no case of read-need holds (its answer is a sample); direct: the text of the case chat-one-line (the stub
   answers that case's expected answer: a model's answer) */
const TEXT =
  RUNNER === "direct"
    ? "Hi, we need a site manager for a school renovation in Mechelen, start in March."
    : "Invented agency note: we look for a planner for a bridge project near Ghent, French and Dutch, five years at least.";
const { chromium } = await import("@playwright/test");
const { existsSync: _ex, readdirSync: _rd } = await import("node:fs");
const _os = await import("node:os");
const EXE = (() => {
  if (process.env.JOURNEYS_CHROMIUM) return process.env.JOURNEYS_CHROMIUM;
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(_os.homedir(), "Library", "Caches", "ms-playwright");
  if (!_ex(cache)) return undefined;
  for (const d of _rd(cache)
    .filter(x => x.startsWith("chromium_headless_shell-"))
    .sort()
    .reverse())
    for (const a of [
      "chrome-headless-shell-mac-arm64",
      "chrome-headless-shell-mac-x64",
      "chrome-headless-shell-linux"
    ]) {
      const e = path.join(cache, d, a, "chrome-headless-shell");
      if (_ex(e)) return e;
    }
  return undefined;
})();
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 180000);
const b = await chromium.launch({ headless: true, ...(EXE ? { executablePath: EXE } : {}) });
let bad = 0,
  outside = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500)));
};
const P = { name: "Ysolde Vantreck", email: "ysolde.vantreck@agency.example", password: "invented-jar-0421" };
try {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      outside++;
      return r.abort();
    }
  );
  const p = await c.newPage();
  const errs = [];
  p.on("pageerror", e =>
    errs.push(
      String(e.stack || e)
        .split("\n")
        .slice(0, 2)
        .join(" | ")
        .slice(0, 300)
    )
  );
  await p.goto(BASE + "/app/welcome/index.html", { waitUntil: "load" });
  const made = await p.evaluate(async P => {
    const j = (u, body) =>
      fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(
        r => r.status
      );
    return [await j("/api/auth/sign-up/email", P), await j("/api/welcome/first-team", { teamName: "Brivane team" })];
  }, P);
  say(made[0] === 200 && made[1] === 200, "an invented first account and its team", made);
  let answers = [];
  const allAi = [];
  p.on("response", async r => {
    const m = /\/api\/v3\/(ai\/[a-z-]+|ai-[a-z-]+)$/.exec(r.url());
    if (!m) return;
    let s = null;
    try {
      s = (await r.json()).sample;
    } catch (e) {
      s = "unreadable";
    }
    allAi.push(m[1] + " " + r.status() + " sample=" + s);
  });
  p.on("response", async r => {
    if (/\/api\/v3\/ai\/read-need$/.test(r.url())) {
      try {
        const j = await r.json();
        answers.push({
          status: r.status(),
          sample: j.sample,
          criteria: Array.isArray(j.criteria) ? j.criteria.length : null,
          search: !!j.search
        });
      } catch (e) {
        answers.push({ status: r.status() });
      }
    }
  });
  await p.goto(BASE + "/app/ui/index.html?view=o01-newneed", { waitUntil: "load" });
  await p.waitForTimeout(1500);
  /* step Client: "No client" (people for the pool), then "Next: job description" */
  if (!(await p.$("[data-s-jd]"))) {
    await p
      .getByText("No client", { exact: true })
      .first()
      .click()
      .catch(() => {});
    await p.waitForTimeout(400);
    await p.click("[data-s-next]").catch(() => {});
    await p.waitForTimeout(800);
  }
  await p.fill("[data-s-jd]", TEXT);
  await p.waitForTimeout(400);
  const rb = await p.$("[data-s-read]:not([disabled])");
  if (rb) await rb.click();
  for (let i = 0; i < 60 && !answers.length; i++) await p.waitForTimeout(250);
  await p.waitForTimeout(2500); /* the writer's scene hands over to the cards */
  const jdLine = await p.evaluate(() => {
    const r = document.querySelector("#view .o01nn-rd2");
    const n = r && r.nextElementSibling;
    return n && n.hasAttribute("data-ai-sample") ? 1 : 0;
  });
  if (PICS) await p.screenshot({ path: path.join(PICS, `newneed-jd-${RUNNER}-1440x900.png`) });
  await p.click("[data-s-next]").catch(() => {});
  await p.waitForTimeout(2500); /* step Criteria: the drafted criteria and the search */
  const seen = await p.evaluate(() => {
    const crit = [...document.querySelectorAll("#view section.card")].find(s =>
        /Assessment criteria/.test(s.textContent)
      ),
      scard = document.querySelector("#view [data-s-scard]");
    const line = el => (el ? el.querySelectorAll("[data-ai-sample]").length : null);
    return {
      critLine: line(crit),
      searchLine: line(scard),
      critText: crit ? (crit.querySelector(".o01nn-sync") || {}).textContent : null,
      words: (document.querySelector("[data-ai-sample] span") || {}).textContent || "",
      link: !!document.querySelector("[data-ai-sample] a[data-go=o01-connections]")
    };
  });
  seen.jdLine = jdLine;
  console.log("ANSWERS " + JSON.stringify(answers) + " SEEN " + JSON.stringify(seen));
  const a = answers[0] || {};
  if (RUNNER === "canned") {
    say(
      a.status === 200 && a.sample === true,
      "the canned runner answers read-need with sample: true, and the route passes it to the page",
      a
    );
    say(seen.jdLine === 1, "the job description's reading note shows the sample line once", seen);
    say(
      seen.critLine === 1 && /Drafted by Moonshine/.test(seen.critText || ""),
      "the drafted criteria show the sample line once",
      seen
    );
    say(seen.searchLine === 1, "the search written from the text shows the sample line once", seen);
    say(
      /^Sample answer:/.test(seen.words) && seen.link,
      "the line starts 'Sample answer:' and leads to Connections",
      seen
    );
  } else {
    say(
      a.status === 200 && a.sample === false,
      "a model (the stub, direct runner) answers read-need with sample: false",
      a
    );
    say(
      seen.jdLine === 0 && seen.critLine === 0 && seen.searchLine === 0 && a.criteria > 0,
      "with a model's answer no sample line is drawn beside the criteria or the search",
      seen
    );
  }
  if (PICS) {
    await p.screenshot({ path: path.join(PICS, `newneed-${RUNNER}-1440x900.png`) });
    await p.evaluate(() => {
      const c = [...document.querySelectorAll("#view section.card")].find(s =>
        /Assessment criteria/.test(s.textContent)
      );
      if (c) c.scrollIntoView({ block: "center" });
    });
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(PICS, `newneed-criteria-${RUNNER}-1440x900.png`) });
  }
  /* the need is created (the last step's "Create the need and run the search"); then three more places of the line:
     the need document's "Add a criterion" (write-formula), the reasons of five choices (ai-reasons), Criteria's rule builder (write-formula) */
  for (let i = 0; i < 4 && !(await p.$("#view [data-s-jd]")) && /o01-newneed/.test(p.url()); i++) {
    await p.click("[data-s-next]:not([disabled])").catch(() => {});
    await p.waitForTimeout(1500);
  }
  await p.goto(BASE + "/app/ui/index.html?view=o01-need", { waitUntil: "load" });
  await p.waitForTimeout(2000);
  const more = {};
  const lineIn = sel =>
    p.evaluate(s => {
      const n = document.querySelector(s);
      return n ? n.querySelectorAll("[data-ai-sample]").length : null;
    }, sel);
  {
    const first = await p.$("[data-ned-first]");
    if (first) {
      await first.click();
      await p.waitForTimeout(300);
    }
    const edit = !(await p.$("[data-ned-newc]")) && (await p.$("[data-ned-edit]"));
    if (edit) {
      await edit.click();
      await p.waitForTimeout(300);
    }
    if (await p.$("[data-ned-newc]")) {
      await p.fill("[data-ned-newc]", "At least 6 years in rail, ideally 10");
      await p.click("[data-ned-addc]").catch(() => {});
      await p.waitForTimeout(3000);
    }
    /* this text is one of write-rule's own cases: the canned runner answers it with sample: false, so no line */
    more.needDocAdd = await lineIn(".ned-addc");
    await p.click("[data-ned-done]").catch(() => {});
    await p.waitForTimeout(500);
  }
  more.choices = await p.evaluate(async () => {
    const X = window.moonshine.O01X,
      R = window.moonshine.O01REASON;
    if (!X || !X.open || !R) return "no open need";
    const ppl = [1, 2, 3, 4, 5].map(i => ({ id: "inv-" + i, name: "Invented person " + i, short: "Invented " + i }));
    try {
      ppl.forEach((q, i) =>
        R.save(X.open, q, i % 2 ? "no" : "yes", {
          good: [],
          weak: [],
          new: [],
          text: "Invented reason number " + (i + 1)
        })
      );
      return R.choices(X.open).length;
    } catch (e) {
      return String(e).slice(0, 200);
    }
  });
  await p.waitForTimeout(4000);
  more.reasons = await lineIn(".ned-sug");
  more.reasonState = await p.evaluate(() => {
    const X = window.moonshine.O01X;
    try {
      const r = window.moonshine.O01REASON.proposals(X.open);
      return { state: r.state, sample: r.sample, n: r.n, aiLines: r.texts.length + r.added.length };
    } catch (e) {
      return String(e).slice(0, 200);
    }
  });
  if (PICS) {
    await p.evaluate(() => {
      const n = document.querySelector(".ned-sug");
      if (n) n.scrollIntoView({ block: "center" });
    });
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(PICS, `reasons-${RUNNER}-1440x900.png`) });
  }
  /* the need document's "Draft again from the job text" (read-need): its dialog */
  await p.click("[data-ned-edit]").catch(() => {});
  await p.waitForTimeout(500);
  await p.click("[data-o01cc-redraft]").catch(() => {});
  await p.waitForTimeout(3000);
  more.needDoc = await lineIn(".o01cc-dlg");
  if (PICS) await p.screenshot({ path: path.join(PICS, `needdoc-${RUNNER}-1440x900.png`) });
  await p.click("[data-o01cc-keep]").catch(() => {});
  await p.waitForTimeout(300);
  /* Criteria's rule builder, sent a text no case of write-rule holds */
  await p.goto(
    BASE +
      "/app/ui/index.html?view=o01-criteria&cwq=" +
      encodeURIComponent("Invented ask: has led bridge works near a river"),
    { waitUntil: "load" }
  );
  await p.waitForTimeout(2000);
  await p.click("[data-rb-propose]").catch(() => {});
  await p.waitForTimeout(3500);
  more.criteria = await lineIn("[data-rb-win]");
  more.rbState = await p.evaluate(() =>
    (document.querySelector("[data-rb-win]") || {}).dataset
      ? document.querySelector("[data-rb-win]").dataset.state
      : null
  );
  if (PICS) await p.screenshot({ path: path.join(PICS, `criteria-rules-${RUNNER}-1440x900.png`) });
  console.log("MORE " + JSON.stringify(more) + " AI " + JSON.stringify(allAi));
  if (RUNNER === "canned") {
    say(
      more.needDoc === 1 && more.criteria === 1 && (more.reasonState.aiLines ? more.reasons === 1 : !more.reasons),
      "the need document and Criteria show the line once; the reasons show it once only when a line of the AI shows",
      more
    );
    say(
      more.needDocAdd === 0 && allAi.includes("ai/write-formula 200 sample=false"),
      "a criterion added from an answer with sample: false shows no line",
      more
    );
  } else
    say(
      !more.needDoc && !more.reasons && !more.criteria && !more.needDocAdd,
      "with the direct runner none of these places shows the line",
      more
    );
  say(!errs.filter(e => !/data\.js/.test(e)).length, "no page error from the changed files", errs);
  say(outside === 0, "no request left this machine", outside);
  await c.close();
} catch (e) {
  bad++;
  console.log("BAD crashed -> " + String(e).slice(0, 400));
}
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
