// The client page, the tabs Activity, Conversations, Candidates and Needs (lane client-tabs-flow, journey R48 step 2).
// node drive-client-tabs.mjs            walks the four tabs at 1440x900 and 1280x800 on the invented client "Northvale Grid"
// BREAK=1 node drive-client-tabs.mjs    proves the test can fail: it asks for a wrong month, a wrong funnel word and a wrong count
// CAPS=<dir> node drive-client-tabs.mjs also writes one capture per tab and size into <dir>
// Invented clients only. The copy record of "Northvale Grid" (teams, contacts, needs, proposals, actions) is answered by this process through the
// page's sample copy (fixtures/drive-client-records-northvale.mjs). Every address carries nostore=1 and nopdl=1. No network call is allowed on a tab switch.
import "./lib/env.mjs";
import { record, inSample } from "./fixtures/drive-client-records-northvale.mjs";
import path from "node:path";
import os from "node:os";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = process.env.BREAK === "1",
  CAPS = process.env.CAPS || "";
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const b = await chromium.launch({ headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(inSample, record("sample"));
const pg = await ctx.newPage();
pg.setDefaultTimeout(2500);
const errs = [],
  reqs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => {
  if (m.type() === "error") errs.push("CONSOLE " + m.text().slice(0, 200));
});
pg.on("request", r => reqs.push(r.method() + " " + new globalThis.URL(r.url()).pathname));
await pg.route(
  u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new globalThis.URL(u).pathname),
  r => r.abort()
);
let bad = 0,
  n = 0;
const U = q => APP_BASE + "?" + q + "&nostore=1&nopdl=1&chrome=0";
const load = () => os.loadavg()[0].toFixed(1);
async function step(name, act, check) {
  n++;
  try {
    await act();
    await pg.waitForTimeout(260);
    const r = await check();
    const ok = r === true;
    if (!ok) bad++;
    console.log(
      (ok ? "OK  " : "BAD ") + String(n).padStart(3) + " " + name + (ok ? "" : " -> " + JSON.stringify(r).slice(0, 500))
    );
  } catch (e) {
    bad++;
    console.log("BAD " + String(n).padStart(3) + " " + name + " -> " + String(e).slice(0, 240).replace(/\n/g, " "));
  }
}
const viewOf = () =>
  pg.evaluate(() => ((document.querySelector("#view .scr") || {}).className.match(/v-(\S+)/) || [])[1]);
const openClient = (name, extra = "") =>
  pg.goto(U("view=o01-client&client=" + encodeURIComponent(name) + extra), { waitUntil: "load", timeout: 20000 });
const settle = () =>
  pg.waitForFunction(
    () => {
      const s = document.querySelector("#view .scr.v-o01-client");
      return !!s && !s.querySelector(".o01cl2-load");
    },
    null,
    { timeout: 4000 }
  );
const rec = name => pg.evaluate(async nm => window.moonshine.O01COPY.client({ name: nm }), name);
const goTab = async t => {
  await pg.evaluate(t => document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"]`).click(), t);
  await pg.waitForTimeout(220);
};
const menuN = t =>
  pg.evaluate(t => {
    const e = document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"] .n`);
    return e ? +e.textContent.replace(/\D/g, "") : null;
  }, t);
const CRM_WORDS = ["Idea", "CF Sent", "QM", "GO"];

for (const [W, H] of [
  [1440, 900],
  [1280, 800]
]) {
  console.log(`--- ${W}x${H}, load average ${load()}`);
  await pg.setViewportSize({ width: W, height: H });
  await openClient("Northvale Grid");
  await settle().catch(() => {});
  await pg.waitForTimeout(300);
  const R = await rec("Northvale Grid");

  /* ============ Activity ============ */
  await goTab("activity");
  await step(
    `${W}: Activity: Upcoming first (future actions and the answer due of each open request), then one card per month`,
    async () => {},
    async () =>
      pg.evaluate(R => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="activity"]');
        if (!p || /not built yet/.test(p.innerText)) return "not built";
        const up = p.querySelector('[data-o01cl2t-card="upcoming"]'),
          months = [...p.querySelectorAll("[data-o01cl2t-month]")];
        const t0 = new Date();
        const today = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate()).toISOString().slice(0, 10);
        const dueNeeds = R.needs.filter(n => n.open && n.answerDue && n.answerDue >= today).length,
          futureActs = R.activity.rows.filter(a => Date.parse(a.at) > Date.now()).length;
        const upLines = up ? [...up.querySelectorAll("[data-o01cl2t-act],[data-o01cl2t-due]")] : [];
        const order = [...p.querySelectorAll("[data-o01cl2t-card]")].map(e => e.dataset.o01cl2tCard);
        const firstUp = !up || order[0] === "upcoming";
        const wrong = [];
        months.forEach(m =>
          m.querySelectorAll("[data-o01cl2t-act]").forEach(l => {
            if ((l.dataset.at || "").slice(0, 7) !== m.dataset.o01cl2tMonth)
              wrong.push([l.dataset.at, m.dataset.o01cl2tMonth]);
          })
        );
        const early = [];
        months.forEach(m =>
          m.querySelectorAll("[data-o01cl2t-act]").forEach(l => {
            if (Date.parse(l.dataset.at) > Date.now()) early.push(l.dataset.at);
          })
        );
        const sorted = months.map(m => m.dataset.o01cl2tMonth).every((v, i, a) => !i || a[i - 1] > v);
        const upOk = dueNeeds + futureActs === 0 ? !up : !!up && upLines.length === dueNeeds + futureActs;
        return (
          (months.length >= 1 && !wrong.length && !early.length && sorted && firstUp && upOk) || {
            months: months.length,
            wrong: wrong.slice(0, 3),
            early: early.slice(0, 3),
            sorted,
            firstUp,
            upLines: upLines.length,
            dueNeeds,
            futureActs
          }
        );
      }, R)
  );
  await step(
    `${W}: Activity: the menu number is the lines under All; each chip's number equals its lines when pressed; the chips All, Proposals, Answers, Notes, Messages, Needs are there`,
    async () => {},
    async () => {
      const out = await pg.evaluate(async () => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="activity"]'),
          vis = () => p.querySelectorAll("[data-o01cl2t-line]").length;
        const find = id => [...p.querySelectorAll("[data-cl2-chip]")].find(x => x.dataset.cl2Chip === id),
          ids = [...p.querySelectorAll("[data-cl2-chip]")].map(x => x.dataset.cl2Chip),
          res = [];
        for (const id of ids) {
          find(id).click();
          await new Promise(r => setTimeout(r, 50));
          res.push({
            id,
            n: +((find(id).querySelector(".n") || {}).textContent || "").replace(/\D/g, ""),
            lines: vis()
          });
        }
        find("all").click();
        await new Promise(r => setTimeout(r, 50));
        const menu = +(
          (document.querySelector('.o01cl2-menu [data-cl2-tab="activity"] .n') || {}).textContent || ""
        ).replace(/\D/g, "");
        return { res, ids, menu, all: vis() };
      });
      const bad2 = out.res.filter(r => r.n !== r.lines),
        need = ["all", "prop", "ans", "note", "message", "need"].filter(k => !out.ids.includes(k));
      return (
        (!need.length && !bad2.length && out.menu === (BREAK ? -1 : out.all) && out.all > R.activity.total) || {
          out,
          bad2,
          need,
          total: R.activity.total
        }
      );
    }
  );
  await step(
    `${W}: Activity: the whole timeline: "N people proposed" with a chip per person, "Refused" with the reason as a red pill, "Need opened", "Need closed", and a waiting conversation with its last line and "Your turn" in Upcoming`,
    async () => {},
    async () =>
      pg.evaluate(() => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="activity"]'),
          L = k => [...p.querySelectorAll(`[data-o01cl2t-line][data-k="${k}"]`)],
          tx = e => e.innerText.replace(/\s+/g, " ");
        const prop = L("prop").find(e => /people proposed to|person proposed to/.test(tx(e))),
          ref = L("ans").find(e => /^Refused: /.test(tx(e).trim()) || /Refused: /.test(tx(e))),
          op = L("need").find(e => /Need opened: /.test(tx(e))),
          cl = L("need").find(e => /Need closed: .*(won|lost)/.test(tx(e)));
        const conv = p.querySelector('[data-o01cl2t-card="upcoming"] [data-o01cl2t-inb]');
        const acc = L("ans").find(e => /Accepted: /.test(tx(e)));
        return (
          (prop &&
            prop.querySelectorAll(".o01cl2t-pp").length >= 1 &&
            ref &&
            ref.querySelector(".o01cl2t-why") &&
            /reason written in the CRM/.test(tx(ref)) &&
            op &&
            cl &&
            acc &&
            conv &&
            conv.querySelector(".o01cl2t-q") &&
            /Your turn/.test(tx(conv)) &&
            /Message from .*, by /.test(tx(conv))) || {
            prop: !!prop,
            ref: !!ref,
            why: ref && !!ref.querySelector(".o01cl2t-why"),
            op: !!op,
            cl: !!cl,
            acc: !!acc,
            conv: !!conv
          }
        );
      })
  );
  await step(
    `${W}: Activity: a line is under the month of its date (every kind), dates newest first inside a month`,
    async () => {},
    async () =>
      pg.evaluate(() => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="activity"]'),
          wrong = [],
          un = [];
        p.querySelectorAll("[data-o01cl2t-month]").forEach(m => {
          let last = Infinity;
          m.querySelectorAll("[data-o01cl2t-line]").forEach(l => {
            const at = l.dataset.at;
            if (at.slice(0, 7) !== m.dataset.o01cl2tMonth) wrong.push([at, m.dataset.o01cl2tMonth]);
            const t = Date.parse(at.length === 10 ? at + "T00:00:00" : at);
            if (t > last + 1) un.push(at);
            last = t;
          });
        });
        return (!wrong.length && !un.length) || { wrong: wrong.slice(0, 3), un: un.slice(0, 3) };
      })
  );
  await step(
    `${W}: Activity: with today fixed at 6 Dec 2026 no line of a month card is dated after today, and every line dated after today is under Upcoming (the counts still equal all lines)`,
    async () => {
      await pg.clock.setFixedTime(new Date("2026-12-06T10:00:00"));
      await openClient("Northvale Grid");
      await settle().catch(() => {});
      await goTab("activity");
      await pg.waitForTimeout(300);
    },
    async () => {
      const r = await pg.evaluate(() => {
        const p = document.querySelector('[data-cl2-panel="activity"]'),
          T = "2026-12-06",
          day = l => (l.dataset.at || "").slice(0, 10);
        const inMonth = [...p.querySelectorAll("[data-o01cl2t-month] [data-o01cl2t-line]")],
          futureInMonth = inMonth.filter(l => day(l) > T).map(day),
          up = p.querySelector('[data-o01cl2t-card="upcoming"]');
        const futureOutside = [...p.querySelectorAll("[data-o01cl2t-line]")]
          .filter(l => day(l) > T && !(up && up.contains(l)))
          .map(day);
        const futureUp = up ? [...up.querySelectorAll("[data-o01cl2t-line]")].filter(l => day(l) > T).length : 0,
          all = p.querySelectorAll("[data-o01cl2t-line]").length,
          cnt = up ? +up.querySelector(".o01nt-ch .cnt").textContent : 0;
        const menu = +(
            (document.querySelector('.o01cl2-menu [data-cl2-tab="activity"] .n') || {}).textContent || ""
          ).replace(/\D/g, ""),
          allChip = +((p.querySelector('[data-cl2-chip="all"] .n') || {}).textContent || "").replace(/\D/g, "");
        return { futureInMonth, futureOutside, futureUp, all, menu, allChip, cnt };
      });
      return (
        (!r.futureInMonth.length &&
          !r.futureOutside.length &&
          r.futureUp >= 3 &&
          r.menu === r.all &&
          r.allChip === r.all) ||
        r
      );
    }
  );
  await step(
    `${W}: Activity: the Find box narrows the lines with the count found; Escape empties it; no call`,
    async () => {
      await pg.evaluate(() => {
        window.__nreq = performance.getEntriesByType("resource").length;
      });
      await pg.locator('.o01cl2-panel[data-cl2-panel="activity"] [data-o01cl2t-find]').fill("refused");
      await pg.waitForTimeout(150);
    },
    async () => {
      const r = await pg.evaluate(() => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="activity"]'),
          L = [...p.querySelectorAll("[data-o01cl2t-line]")];
        return {
          n: L.length,
          all: L.every(l => /refused/i.test(l.innerText)),
          f: p.querySelector("[data-o01cl2t-found]").textContent,
          net: performance.getEntriesByType("resource").length - window.__nreq
        };
      });
      await pg.locator('.o01cl2-panel[data-cl2-panel="activity"] [data-o01cl2t-find]').press("Escape");
      await pg.waitForTimeout(150);
      const b2 = await pg.evaluate(() => ({
        v: document.querySelector('.o01cl2-panel[data-cl2-panel="activity"] [data-o01cl2t-find]').value,
        f: document.querySelector('.o01cl2-panel[data-cl2-panel="activity"] [data-o01cl2t-found]').textContent,
        n: document.querySelectorAll('.o01cl2-panel[data-cl2-panel="activity"] [data-o01cl2t-line]').length
      }));
      return (
        (r.n >= 1 && r.all && r.f === `${r.n} found` && r.net === 0 && b2.v === "" && b2.f === "" && b2.n > r.n) || {
          r,
          b2
        }
      );
    }
  );
  await step(
    `${W}: Activity: a line shows the kind (note, call, mail, meeting), who wrote it, about whom, the text and the day`,
    async () => {},
    async () =>
      pg.evaluate(() => {
        const l = document.querySelector('.o01cl2-panel[data-cl2-panel="activity"] [data-o01cl2t-act]');
        if (!l) return "no line";
        return (
          (l.querySelector(".o01cl2-ib") &&
            l.querySelector(".o01cl2-when") &&
            l.querySelector(".o01cl2-t b").textContent.trim().length > 2 &&
            l.querySelector(".o01cl2-t small").textContent.trim().length > 2) ||
          l.innerText
        );
      })
  );

  await step(
    `${W}: Activity and Conversations: the Find box is on the same line as the last row of chips, at the right, never alone on a row`,
    async () => {},
    async () => {
      const out = [];
      for (const t of ["activity", "conversations"]) {
        await goTab(t);
        await pg.waitForTimeout(300);
        out.push(
          await pg.evaluate(t => {
            const p = document.querySelector(`[data-cl2-panel="${t}"]`),
              bar = p.querySelector(".o01cl2t-bar"),
              f = p.querySelector(".o01cl2t-find"),
              ch = [...bar.querySelectorAll("[data-cl2-chip]")];
            const fr = f.getBoundingClientRect(),
              br = bar.getBoundingClientRect(),
              last = ch[ch.length - 1].getBoundingClientRect();
            const rows = new Set(ch.map(c => Math.round(c.getBoundingClientRect().top))).size;
            return {
              t,
              rows,
              sameLine: fr.top < last.bottom - 2 && fr.bottom > last.top + 2,
              atRight: Math.abs(fr.right - br.right) <= 2
            };
          }, t)
        );
      }
      const badr = out.filter(o => !o.sameLine || !o.atRight);
      return !badr.length || { out };
    }
  );
  await step(
    `${W}: Activity: Upcoming shows the answers due and at most three waiting messages; "See the N others" unfolds the rest in place; the counts still equal all lines`,
    async () => {
      await goTab("activity");
      await pg.waitForTimeout(250);
    },
    async () => {
      const r = await pg.evaluate(async () => {
        const p = document.querySelector('[data-cl2-panel="activity"]'),
          up = p.querySelector('[data-o01cl2t-card="upcoming"]'),
          all = () => up.querySelectorAll("[data-o01cl2t-line]"),
          vis = () => [...all()].filter(l => !l.closest(".o01cl2-xtra:not(.open)"));
        const conv = l => !!l.querySelector(".o01cl2t-q"),
          cnt = +up.querySelector(".o01nt-ch .cnt").textContent,
          b = up.querySelector("[data-o01cl2t-fold]"),
          lab = b && b.textContent;
        const a = {
          total: all().length,
          cnt,
          visConv: vis().filter(conv).length,
          visDue: vis().filter(l => l.hasAttribute("data-o01cl2t-due")).length,
          dues: [...all()].filter(l => l.hasAttribute("data-o01cl2t-due")).length,
          lab
        };
        if (b) {
          b.click();
          await new Promise(r => setTimeout(r, 80));
          a.afterVis = vis().length;
          a.afterLab = b.textContent;
          b.click();
          await new Promise(r => setTimeout(r, 80));
          a.back = vis().length - 0;
        }
        const find = p.querySelector("[data-o01cl2t-find]");
        find.value = "Hennebert";
        find.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise(r => setTimeout(r, 80));
        const u2 = p.querySelector('[data-o01cl2t-card="upcoming"]');
        a.found = u2
          ? [...u2.querySelectorAll("[data-o01cl2t-line]")].filter(l => !l.closest(".o01cl2-xtra:not(.open)")).length
          : 0;
        find.value = "";
        find.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise(r => setTimeout(r, 80));
        return a;
      });
      const nconv = r.total - r.dues - (r.total - r.dues - r.visConv > 0 ? 0 : 0);
      return (
        (r.cnt === r.total &&
          r.visConv === 3 &&
          r.visDue === r.dues &&
          /^See the \d+ others?$/.test(r.lab || "") &&
          r.afterVis === r.total &&
          r.afterLab === "Show less" &&
          r.back < r.total &&
          r.found >= 1) ||
        r
      );
    }
  );

  /* ============ Conversations ============ */
  await goTab("conversations");
  const TH = await pg.evaluate(() => {
    const c = window.moonshine.O01CLIENT.ctx();
    return {
      threads: c
        .threads({ closed: true })
        .map(t => ({ id: t.id, name: t.name, need: t.need.need, wait: t.wait, mine: t.mine, closed: t.closed })),
      needs: c.needs.map(x => x.need)
    };
  });
  const convN = () =>
    pg.evaluate(() => {
      const p = document.querySelector('.o01cl2-panel[data-cl2-panel="conversations"]');
      return [...p.querySelectorAll("[data-o01cl2t-thread]")].length;
    });
  await step(
    `${W}: Conversations: one card per need of Moonshine; a line reads "name · channel", the last line, the pill and the time; no thread of another client`,
    async () => {},
    async () =>
      pg.evaluate(TH => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="conversations"]');
        if (!p || /not built yet/.test(p.innerText)) return "not built";
        const cards = [...p.querySelectorAll("[data-o01cl2t-need]")],
          lines = [...p.querySelectorAll("[data-o01cl2t-thread]")];
        const strange = cards.filter(c => !TH.needs.includes(c.dataset.o01cl2tNeed)).map(c => c.dataset.o01cl2tNeed);
        const ids = lines
            .map(l => l.dataset.o01cl2tThread)
            .sort()
            .join(),
          want = TH.threads
            .map(t => t.id)
            .sort()
            .join();
        const shape =
          lines.every(
            l =>
              l.querySelector(".o01cl2t-ch") &&
              /\w/.test(l.querySelector(".o01cl2-t small").textContent) &&
              l.querySelector(".pill") &&
              /Your turn|Waiting|Closed/.test(l.querySelector(".pill").textContent)
          ) && lines.some(l => l.querySelector(".o01cl2-when"));
        const you = lines.some(l => /^(You|[A-Z][a-z]+): /.test(l.querySelector(".o01cl2-t small").textContent));
        return (
          (cards.length === TH.needs.length && !strange.length && ids === want && shape && you && lines.length > 0) || {
            cards: cards.length,
            strange,
            ids,
            want,
            shape,
            you
          }
        );
      }, TH)
  );
  await step(
    `${W}: Conversations: a card shows four lines, then "See the N others" unfolds the rest in place and "Show less" folds it`,
    async () => {},
    async () =>
      pg.evaluate(async () => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="conversations"]'),
          card = [...p.querySelectorAll("[data-o01cl2t-need]")].find(c => c.querySelector("[data-o01cl2t-fold]"));
        if (!card) return "no card with more than four";
        const total = card.querySelectorAll("[data-o01cl2t-thread]").length,
          vis = () =>
            [...card.querySelectorAll("[data-o01cl2t-thread]")].filter(l => !l.closest(".o01cl2-xtra:not(.open)"))
              .length,
          b = card.querySelector("[data-o01cl2t-fold]"),
          lab = b.textContent;
        const a = vis();
        b.click();
        await new Promise(r => setTimeout(r, 60));
        const o = vis(),
          l2 = b.textContent;
        b.click();
        await new Promise(r => setTimeout(r, 60));
        return (
          (a === 4 && o === total && /^See the \d+ others?$/.test(lab) && l2 === "Show less" && vis() === 4) || {
            a,
            o,
            total,
            lab,
            l2
          }
        );
      })
  );
  await step(
    `${W}: Conversations: chips All, Your turn, Waiting (and Closed) carry the number of their lines; the menu count is the number of threads`,
    async () => {},
    async () => {
      const out = await pg.evaluate(async () => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="conversations"]'),
          vis = () => p.querySelectorAll("[data-o01cl2t-thread]").length,
          res = [];
        const find = id => [...p.querySelectorAll("[data-cl2-chip]")].find(x => x.dataset.cl2Chip === id);
        for (const id of [...p.querySelectorAll("[data-cl2-chip]")].map(x => x.dataset.cl2Chip)) {
          find(id).click();
          await new Promise(r => setTimeout(r, 50));
          res.push({
            id,
            n: +((find(id).querySelector(".n") || {}).textContent || "").replace(/\D/g, ""),
            lines: vis(),
            closedPills: [...p.querySelectorAll("[data-o01cl2t-thread] .pill")].filter(x =>
              /Closed/.test(x.textContent)
            ).length
          });
        }
        find("all").click();
        await new Promise(r => setTimeout(r, 50));
        return {
          res,
          all: vis(),
          menu: +(
            (document.querySelector('.o01cl2-menu [data-cl2-tab="conversations"] .n') || {}).textContent || ""
          ).replace(/\D/g, "")
        };
      });
      const bad2 = out.res.filter(r => r.n !== r.lines);
      return (
        (out.res.length >= 3 &&
          !bad2.length &&
          out.menu === out.all &&
          out.all === TH.threads.length &&
          out.res.every(r => r.id === "closed" || r.id === "all" || r.closedPills === 0)) || {
          out,
          bad2,
          want: TH.threads.length
        }
      );
    }
  );
  await step(
    `${W}: Conversations: a closed conversation shows only under Closed and under All, with a "Closed" pill, never under Your turn or Waiting`,
    async () => {
      await pg.evaluate(() => {
        const c = window.moonshine.O01CLIENT.ctx(),
          t = c.threads()[0];
        window.__closedId = t.id;
        const D = window.moonshine.AppStore.get("x.inbox", () => ({ c: {} }), 1);
        D.c[t.id].archived = true;
        c.redraw();
      });
      await pg.waitForTimeout(500);
      await goTab("conversations");
      await pg.waitForTimeout(250);
    },
    async () => {
      const r = await pg.evaluate(async () => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="conversations"]'),
          id = window.__closedId,
          find = k => [...p.querySelectorAll("[data-cl2-chip]")].find(x => x.dataset.cl2Chip === k),
          has = () => !!p.querySelector(`[data-o01cl2t-thread="${id}"]`),
          o = {};
        for (const k of ["all", "turn", "wait", "closed"]) {
          const ch = find(k);
          if (!ch) {
            o[k] = "no chip";
            continue;
          }
          ch.click();
          await new Promise(r => setTimeout(r, 50));
          o[k] = has();
        }
        find("all").click();
        await new Promise(r => setTimeout(r, 50));
        const pill = (p.querySelector(`[data-o01cl2t-thread="${id}"] .pill`) || {}).textContent;
        const c = window.moonshine.O01CLIENT.ctx(),
          D = window.moonshine.AppStore.get("x.inbox", () => ({ c: {} }), 1);
        D.c[id].archived = false;
        return {
          o,
          pill,
          closedN: +(
            (
              find("closed") || {
                querySelector() {
                  return {};
                }
              }
            ).querySelector(".n") || {}
          ).textContent
        };
      });
      return (
        (r.o.all === true &&
          r.o.turn === false &&
          r.o.wait === false &&
          r.o.closed === true &&
          /Closed/.test(r.pill) &&
          r.closedN === 1) ||
        r
      );
    }
  );
  await step(
    `${W}: Conversations: the Find box narrows the lines with the count found; Escape empties it`,
    async () => {
      await pg.evaluate(() => window.moonshine.O01CLIENT.ctx().redraw());
      await pg.waitForTimeout(500);
      await goTab("conversations");
      await pg.waitForTimeout(250);
      await pg.locator('.o01cl2-panel[data-cl2-panel="conversations"] [data-o01cl2t-find]').fill("selin");
      await pg.waitForTimeout(150);
    },
    async () => {
      const r = await pg.evaluate(() => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="conversations"]'),
          L = [...p.querySelectorAll("[data-o01cl2t-thread]")];
        return {
          n: L.length,
          all: L.every(l => /selin/i.test(l.innerText)),
          f: p.querySelector("[data-o01cl2t-found]").textContent
        };
      });
      await pg.locator('.o01cl2-panel[data-cl2-panel="conversations"] [data-o01cl2t-find]').press("Escape");
      await pg.waitForTimeout(150);
      const n2 = await convN();
      return (r.n >= 1 && r.all && r.f === `${r.n} found` && n2 === TH.threads.length) || { r, n2 };
    }
  );
  await step(
    `${W}: Conversations: a click on a conversation opens the Inbox on that need`,
    async () => {
      await pg.evaluate(() => {
        window.__inb = [];
        let v = window.moonshine.O01INBOXNEED;
        Object.defineProperty(window, "O01INBOXNEED", {
          configurable: true,
          get() {
            return v;
          },
          set(x) {
            if (x != null) window.__inb.push(x);
            v = x;
          }
        });
      });
      await pg.locator(".o01cl2-panel.on [data-o01cl2t-thread]").first().click();
      await pg.waitForTimeout(500);
    },
    async () => {
      const v = await viewOf(),
        set = await pg.evaluate(() => window.__inb.slice());
      return (v === "o01-inbox" && set.length >= 1 && +set[0] >= 0) || { v, set };
    }
  );

  /* ============ Candidates ============ */
  await openClient("Northvale Grid");
  await settle().catch(() => {});
  await goTab("candidates");
  const reach = o => {
    const t = ["idea", "sent", "meeting", "go", "declined-client", "declined-person"].reduce(
      (a, k) => a + (o[k] || 0),
      0
    );
    return [
      t,
      (o.sent || 0) + (o.meeting || 0) + (o.go || 0) + (o["declined-client"] || 0),
      (o.meeting || 0) + (o.go || 0),
      o.go || 0
    ];
  };
  const sumO = list => list.reduce((a, o) => a.map((v, i) => v + reach(o)[i]), [0, 0, 0, 0]);
  await step(
    `${W}: Candidates: the funnel of the app (same markup as the need page) with CRM's own steps, by team`,
    async () => {},
    async () =>
      pg.evaluate(
        ({ R, WORDS, want }) => {
          const p = document.querySelector('.o01cl2-panel[data-cl2-panel="candidates"]');
          if (!p || /not built yet/.test(p.innerText)) return "not built";
          const f = p.querySelector("section.card.o01flow"),
            cols = f ? [...f.querySelectorAll(".o01fcs > a.o01fc")] : [];
          const words = cols.map(c => c.querySelector(".l").textContent.trim()),
            nums = cols.map(c => +c.querySelector(".v b").textContent.replace(/\D/g, ""));
          const teams = new Set(R.needs.filter(n => n.proposals).map(n => n.team || "No team stated")),
            paths = f ? f.querySelectorAll("svg.o01fsvg path").length : 0,
            leg = f ? f.querySelectorAll(".o01fleg span").length : 0;
          return (
            (!!f &&
              !!f.querySelector("svg.o01fsvg") &&
              JSON.stringify(words) === JSON.stringify(WORDS) &&
              JSON.stringify(nums) === JSON.stringify(want) &&
              paths === teams.size + 1 &&
              leg === teams.size) || { words, nums, want, paths, teams: [...teams], leg }
          );
        },
        {
          R,
          WORDS: BREAK ? ["Shortlist", "Interview", "QM", "GO"] : CRM_WORDS,
          want: sumO(R.needs.map(x => x.byOutcome))
        }
      )
  );
  await step(
    `${W}: Candidates: the two declines beside the steps, with their counts`,
    async () => {},
    async () =>
      pg.evaluate(R => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="candidates"]'),
          g = k => p.querySelector(`[data-o01cl2t-decl="${k}"]`);
        const c = R.proposals.rows.filter(r => r.outcome.class === "declined-client").length,
          d = R.proposals.rows.filter(r => r.outcome.class === "declined-person").length;
        if (!g("client") || !g("person")) return "missing";
        return (
          (/Declined by client/.test(g("client").innerText) &&
            +g("client").querySelector("b").textContent.replace(/\D/g, "") === c &&
            /Declined by candidate/.test(g("person").innerText) &&
            +g("person").querySelector("b").textContent.replace(/\D/g, "") === d) || {
            c,
            d,
            a: g("client").innerText,
            b: g("person").innerText
          }
        );
      }, R)
  );
  await step(
    `${W}: Candidates: "Why they say no" counts the declines by the client by reason; a second list counts the declines by the person; the accepted share is accepted over sent`,
    async () => {},
    async () =>
      pg.evaluate(R => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="candidates"]');
        const count = cls => {
          const m = {};
          R.proposals.rows
            .filter(r => r.outcome.class === cls)
            .forEach(r => {
              const k = r.reason || "No reason written";
              m[k] = (m[k] || 0) + 1;
            });
          return m;
        };
        const read = k => {
          const c = p.querySelector(`[data-o01cl2t-card="${k}"]`);
          if (!c) return null;
          const m = {};
          c.querySelectorAll(".o01cl2-bar").forEach(r => {
            m[r.querySelector("span").textContent.trim()] = +r.querySelector("b").textContent;
          });
          return m;
        };
        const S = o => JSON.stringify(Object.entries(o || {}).sort()),
          no = read("no"),
          per = read("noperson"),
          wantNo = count("declined-client"),
          wantPer = count("declined-person");
        const cl = p.querySelector('[data-o01cl2t-card="no"] .o01nt-ch .cnt'),
          share = p.querySelector("[data-o01cl2t-share]");
        const pct = R.client.sent ? Math.round((100 * R.client.accepted) / R.client.sent) : null;
        return (
          (S(no) === S(wantNo) &&
            S(per) === S(wantPer) &&
            cl &&
            +cl.textContent === Object.values(wantNo).reduce((a, v) => a + v, 0) &&
            share &&
            share.innerText.includes(pct + "%") &&
            share.innerText.includes(`${R.client.accepted} of ${R.client.sent}`)) || {
            no,
            wantNo,
            per,
            wantPer,
            share: share && share.innerText
          }
        );
      }, R)
  );
  await step(
    `${W}: Candidates: "Why they say yes" is left out when Moonshine holds no Select reason`,
    async () => {},
    async () =>
      pg.evaluate(() => !document.querySelector('.o01cl2-panel[data-cl2-panel="candidates"] [data-o01cl2t-card="yes"]'))
  );
  await step(
    `${W}: Candidates: everyone proposed: person, need, outcome in CRM's words, reason; 50 lines then more; the menu count equals ${R.proposals.total}`,
    async () => {},
    async () =>
      pg.evaluate(
        async ({ R, WORDS }) => {
          const p = document.querySelector('.o01cl2-panel[data-cl2-panel="candidates"]'),
            L = () => [...p.querySelectorAll("[data-o01cl2t-prop]")].filter(e => e.getClientRects().length);
          const six = [...WORDS, "Declined by client", "Declined by candidate"],
            lines = L();
          const pills = lines.map(l => (l.querySelector(".pill") || {}).textContent),
            off = pills.filter(x => !six.includes((x || "").trim()));
          const more = p.querySelector("[data-o01cl2t-more]"),
            first = Math.min(50, R.proposals.total);
          const menu = +(
            (document.querySelector('.o01cl2-menu [data-cl2-tab="candidates"] .n') || {}).textContent || ""
          ).replace(/\D/g, "");
          const dn = lines
            .filter(l => /Declined by client/.test(l.innerText))
            .every(l => l.innerText.replace(/\s+/g, " ").length > 30);
          return (
            (lines.length === first &&
              !off.length &&
              menu === R.proposals.total &&
              (R.proposals.total > 50 ? !!more : !more) &&
              dn) || { n: lines.length, first, off, menu, more: !!more }
          );
        },
        { R, WORDS: CRM_WORDS }
      )
  );
  await step(
    `${W}: Candidates: a GO line says "placed until <day>" (end day), "placed since <day>" (start day only), the dash only with neither`,
    async () => {},
    async () =>
      pg.evaluate(R => {
        const T = window.moonshine.O01CLIENTTABS,
          base = window.moonshine.O01CLIENT.ctx(),
          fab = JSON.parse(JSON.stringify(R)),
          go = fab.proposals.rows.filter(r => r.outcome.class === "go");
        if (go.length < 3) return "fewer than 3 GO lines";
        go[0].end = "2027-03-31";
        go[0].start = "2026-09-01";
        go[1].end = null;
        go[1].start = "2026-10-05";
        go[2].end = null;
        go[2].start = null;
        const d = document.createElement("div");
        d.innerHTML = T.html("candidates", Object.assign({}, base, { rec: fab }));
        const line = r =>
            [...d.querySelectorAll("[data-o01cl2t-prop]")].find(
              l => l.textContent.includes(r.person.name) && l.textContent.includes(r.need.title)
            ),
          tx = r => line(r).querySelector(".o01cl2t-rs").textContent.replace(/\s+/g, " ").trim();
        const a = tx(go[0]),
          b = tx(go[1]),
          c = tx(go[2]);
        return (/^placed until 31 Mar 2027$/.test(a) && /^placed since 5 Oct$/.test(b) && c === "–") || { a, b, c };
      }, R)
  );
  await step(
    `${W}: Candidates: "Declined by candidate" on the page (tile, chip, pill) with CRM's full words as the tip; the pill stays on one line`,
    async () => {},
    async () =>
      pg.evaluate(() => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="candidates"]'),
          tile = p.querySelector('[data-o01cl2t-decl="person"]'),
          chip = p.querySelector('[data-o01cl2t-prop-chips] [data-cl2-chip="declined-person"]'),
          pill = [...p.querySelectorAll('[data-o01cl2t-prop][data-cls="declined-person"] .pill')][0];
        const full = e => e && /Declined by candidate \/ resource/.test(e.getAttribute("data-tip") || "");
        if (!tile || !chip || !pill) return { tile: !!tile, chip: !!chip, pill: !!pill };
        const txt = e => e.textContent.replace(/\s+/g, " ");
        return (
          (/Declined by candidate/.test(txt(tile)) &&
            !/resource/.test(txt(tile)) &&
            !/resource/.test(txt(chip)) &&
            !/resource/.test(txt(pill)) &&
            txt(chip).includes("Declined by candidate") &&
            full(tile) &&
            full(chip) &&
            full(pill) &&
            pill.getBoundingClientRect().height < 24) || {
            tile: txt(tile),
            chip: txt(chip),
            pill: txt(pill),
            tips: [full(tile), full(chip), full(pill)],
            h: pill.getBoundingClientRect().height
          }
        );
      })
  );
  await step(
    `${W}: Candidates: the third tile's label takes one line at 1440 and at most two at 1280; the three numbers are on one line`,
    async () => {},
    async () =>
      pg.evaluate(W => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="candidates"]'),
          ts = [...p.querySelectorAll(".o01cl2-stats > .o01cl2-stat")],
          lab = ts[2].querySelector("label"),
          lh = parseFloat(getComputedStyle(lab).lineHeight) || 15,
          lines = Math.round(lab.getBoundingClientRect().height / lh);
        const tops = ts.map(t => Math.round(t.querySelector("b").getBoundingClientRect().top));
        return (lines <= (W >= 1400 ? 1 : 2) && Math.max(...tops) - Math.min(...tops) <= 1) || { lines, tops };
      }, W)
  );
  await step(
    `${W}: Candidates: a CRM reason is marked "written in CRM"; a chip narrows the lines and its number is the lines`,
    async () => {},
    async () => {
      const out = await pg.evaluate(async () => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="candidates"]'),
          L = () => [...p.querySelectorAll("[data-o01cl2t-prop]")].filter(e => e.getClientRects().length),
          res = [];
        const crm = [...p.querySelectorAll("[data-o01cl2t-prop]")]
          .filter(l => /Declined/.test(l.innerText))
          .every(l => /written in the CRM/.test(l.innerText));
        const find = id =>
          [...p.querySelectorAll("[data-o01cl2t-prop-chips] [data-cl2-chip]")].find(x => x.dataset.cl2Chip === id);
        for (const id of [...p.querySelectorAll("[data-o01cl2t-prop-chips] [data-cl2-chip]")].map(
          x => x.dataset.cl2Chip
        )) {
          find(id).click();
          await new Promise(r => setTimeout(r, 40));
          const cur = find(id);
          res.push({
            id,
            n: +((cur.querySelector(".n") || {}).textContent || "").replace(/\D/g, ""),
            lines: Math.min(50, L().length)
          });
        }
        [...p.querySelectorAll("[data-o01cl2t-prop-chips] [data-cl2-chip]")][0].click();
        await new Promise(r => setTimeout(r, 40));
        return { crm, res };
      });
      const bad2 = out.res.filter(r => Math.min(50, r.n) !== r.lines);
      return (out.crm && out.res.length >= 3 && !bad2.length) || { out, bad2 };
    }
  );
  await step(
    `${W}: Candidates: over 50 proposals show 50 lines, "Show 50 more" adds the next ones (a client of 130 proposals made in the page: the invented copy holds at most ${31})`,
    async () => {},
    async () => {
      const r = await pg.evaluate(async R => {
        const T = window.moonshine.O01CLIENTTABS,
          base = window.moonshine.O01CLIENT.ctx(),
          fab = JSON.parse(JSON.stringify(R));
        fab.client.id = "company:fab130";
        const rows = [];
        for (let i = 0; i < 130; i++) {
          const r0 = JSON.parse(JSON.stringify(R.proposals.rows[i % R.proposals.rows.length]));
          r0.id = "positioning:f" + i;
          r0.at = new Date(Date.now() - i * 864e5).toISOString();
          rows.push(r0);
        }
        fab.proposals = { total: 130, offset: 0, limit: 200, rows };
        const host = document.createElement("div");
        host.id = "fabhost";
        host.innerHTML = T.html("candidates", Object.assign({}, base, { rec: fab }));
        document.body.appendChild(host);
        T.mount("candidates", host, Object.assign({}, base, { rec: fab }));
        const L = () => host.querySelectorAll("[data-o01cl2t-prop]").length,
          out = [L()];
        host.querySelector("[data-o01cl2t-more]").click();
        out.push(L());
        host.querySelector("[data-o01cl2t-more]").click();
        out.push(L());
        out.push(!!host.querySelector("[data-o01cl2t-more]"));
        host.remove();
        return out;
      }, R);
      return (r[0] === 50 && r[1] === 100 && r[2] === 130 && r[3] === false) || r;
    }
  );
  await step(
    `${W}: Candidates: with every outcome "unknown" no funnel is drawn; a reason of Moonshine reads "in Moonshine", never "written in CRM"`,
    async () => {},
    async () =>
      pg.evaluate(R => {
        const T = window.moonshine.O01CLIENTTABS;
        if (!T) return "no test entry";
        const base = window.moonshine.O01CLIENT.ctx(),
          unk = JSON.parse(JSON.stringify(R));
        unk.proposals.rows.forEach(r => {
          r.outcome = { code: 99, label: null, class: "unknown" };
          r.reason = null;
        });
        unk.needs.forEach(n => {
          n.byOutcome = {
            idea: 0,
            sent: 0,
            meeting: 0,
            go: 0,
            "declined-client": 0,
            "declined-person": 0,
            unknown: n.proposals
          };
        });
        const h1 = T.html("candidates", Object.assign({}, base, { rec: unk })),
          d1 = document.createElement("div");
        d1.innerHTML = h1;
        const name = R.proposals.rows[0].person.name;
        T.choices = () => [{ name, kind: "no", text: "Too far from the site", at: "2026-12-01" }];
        const d2 = document.createElement("div");
        d2.innerHTML = T.html("candidates", base);
        T.choices = null;
        const line = [...d2.querySelectorAll("[data-o01cl2t-prop]")].find(
          l => l.innerText !== undefined && l.textContent.includes(name)
        );
        return (
          (!d1.querySelector(".o01flow") &&
            /not known/.test(d1.textContent) &&
            !!line &&
            /Too far from the site/.test(line.textContent) &&
            /in Moonshine/.test(line.textContent) &&
            !/written in the CRM/.test(line.textContent)) || {
            flow: !!d1.querySelector(".o01flow"),
            line: line && line.textContent.slice(0, 300)
          }
        );
      }, R)
  );

  await openClient("Northvale Grid");
  await settle().catch(() => {});
  await goTab("candidates");
  await step(
    `${W}: Candidates: a click on a person line of Everyone proposed opens the person's panel beside the client's list (the client page stays, the People view is not opened)`,
    async () => {
      await pg.evaluate(() => {
        window.__pn = document.querySelector("[data-o01cl2t-person]")
          ? document.querySelector("[data-o01cl2t-person] .o01cl2-who b").textContent.trim()
          : null;
      });
      await pg.locator("[data-o01cl2t-person]").first().click();
      await pg.waitForTimeout(900);
    },
    async () => {
      /* the owner's side-panel rule (journeys/v3/drive-client-review3.mjs C6): the panel docks beside the client's own list; its expand opens the person's page */
      const v = await viewOf(),
        nm = await pg.evaluate(() => window.__pn),
        pn = await pg.evaluate(() => {
          const e = document.querySelector("#view aside.o01pn, #view [data-cl2-person]");
          return !!e && e.getBoundingClientRect().width > 100;
        });
      return (v === "o01-client" && v !== "o01-people" && nm && pn) || { v, nm, pn };
    }
  );
  await openClient("Northvale Grid");
  await settle().catch(() => {});
  await goTab("candidates");
  /* ============ Needs ============ */
  await goTab("needs");
  await step(
    `${W}: Needs: open needs (a need of Moonshine, a CRM request not yet a need) then past needs with Won or Lost only; the menu count is ${R.needs.length}`,
    async () => {},
    async () =>
      pg.evaluate(R => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="needs"]');
        if (!p || /not built yet/.test(p.innerText)) return "not built";
        const open = [...p.querySelectorAll('[data-o01cl2t-card="open"] [data-o01cl2t-need]')],
          past = [...p.querySelectorAll('[data-o01cl2t-card="past"] [data-o01cl2t-need]')];
        const wantOpen = R.needs.filter(n => n.open).length,
          wantPast = R.needs.filter(n => !n.open).length;
        const won = R.needs.filter(n => !n.open && n.state.code === 1).length,
          lost = wantPast - won;
        const pw = past.filter(l => /\bWon\b/.test((l.querySelector(".pill") || {}).textContent || "")).length,
          pl = past.filter(l => /\bLost\b/.test((l.querySelector(".pill") || {}).textContent || "")).length;
        const menu = +(
          (document.querySelector('.o01cl2-menu [data-cl2-tab="needs"] .n') || {}).textContent || ""
        ).replace(/\D/g, "");
        const noWhy = past.every(l => !/price|internal hire|cancelled/i.test(l.innerText));
        return (
          (open.length >= wantOpen &&
            past.length === wantPast &&
            pw === won &&
            pl === lost &&
            menu === R.needs.length &&
            noWhy &&
            open.every(l => !!l.querySelector(".o01fsvg"))) || {
            open: open.length,
            wantOpen,
            past: past.length,
            wantPast,
            pw,
            won,
            pl,
            lost,
            menu,
            noWhy
          }
        );
      }, R)
  );
  await step(
    `${W}: Needs: each open CRM request that is not a need of Moonshine has "Create the need"; each need of Moonshine offers its page`,
    async () => {},
    async () =>
      pg.evaluate(R => {
        const p = document.querySelector('.o01cl2-panel[data-cl2-panel="needs"]'),
          c = window.moonshine.O01CLIENT.ctx();
        const mine = R.needs.filter(
          n =>
            n.open &&
            !c.needs.some(
              a =>
                (String(a.boId || (a.bo && a.bo.id) || "") &&
                  [n.id, String(n.id).replace(/^\D+/, ""), n.reference]
                    .map(String)
                    .includes(String(a.boId || (a.bo && a.bo.id)))) ||
                a.need.toLowerCase() === n.title.toLowerCase()
            )
        );
        const btn = [...p.querySelectorAll("[data-o01cl2t-create]")].map(b => b.dataset.o01cl2tCreate),
          pages = p.querySelectorAll("[data-o01cl2t-openneed]").length;
        return (
          (JSON.stringify(btn.sort()) === JSON.stringify(mine.map(n => n.id).sort()) &&
            mine.length >= 1 &&
            pages >= 1) || { btn, mine: mine.map(n => n.id), pages }
        );
      }, R)
  );
  await step(
    `${W}: Needs: "Create the need" opens New need with that request picked (the request, its client, its title)`,
    async () => {
      await pg.evaluate(() => {
        window.__nn = [];
        let v = window.moonshine.O01NNPICK;
        Object.defineProperty(window, "O01NNPICK", {
          configurable: true,
          get() {
            return v;
          },
          set(x) {
            if (x) window.__nn.push(JSON.parse(JSON.stringify(x)));
            v = x;
          }
        });
      });
      await pg.locator("[data-o01cl2t-create]").first().click();
      await pg.waitForTimeout(600);
    },
    async () => {
      const v = await viewOf(),
        set = await pg.evaluate(() => window.__nn.slice()),
        last = set[set.length - 1] || {};
      const shown = await pg.evaluate(
        () =>
          /Site HSE Lead/.test(document.querySelector("#view").innerText) &&
          /Northvale Grid/.test(document.querySelector("#view").innerText)
      );
      return (
        (v === "o01-newneed" &&
          last.client === "Northvale Grid" &&
          last.t === "Site HSE Lead" &&
          /^\d+$/.test(String(last.id)) &&
          last.c === "Northvale Grid" &&
          shown) || { v, last, shown }
      );
    }
  );
  await openClient("Northvale Grid");
  await settle().catch(() => {});
  await goTab("needs");
  await step(
    `${W}: Needs: a need of Moonshine opens its page from its line`,
    async () => {
      await pg.locator("[data-o01cl2t-openneed]").first().click();
      await pg.waitForTimeout(500);
    },
    async () => (await viewOf()) === "o01-need" || (await viewOf())
  );

  /* ============ the four tabs together ============ */
  await openClient("Northvale Grid");
  await settle().catch(() => {});
  await pg.waitForTimeout(300);
  await step(
    `${W}: a switch to each of my four tabs takes under 150 ms and makes no network call (load ${load()})`,
    async () => {},
    async () => {
      const res = [],
        before = reqs.length;
      for (const t of ["activity", "conversations", "candidates", "needs"]) {
        const r = await pg.evaluate(async t => {
          const btn = document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"]`);
          const t0 = performance.now();
          btn.click();
          const sync = performance.now() - t0;
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const paint = performance.now() - t0;
          const p = document.querySelector(`[data-cl2-panel="${t}"]`);
          return {
            t,
            sync: Math.round(sync),
            paint: Math.round(paint),
            built: !/not built yet/.test(p.innerText) && p.innerText.length > 20
          };
        }, t);
        res.push(r);
        await pg.waitForTimeout(60);
      }
      const again = [];
      for (const t of ["activity", "conversations", "candidates", "needs"]) {
        const r = await pg.evaluate(async t => {
          const btn = document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"]`);
          const t0 = performance.now();
          btn.click();
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          return { t, paint: Math.round(performance.now() - t0) };
        }, t);
        again.push(r);
      }
      const net = reqs.slice(before).filter(x => !/^GET data:/.test(x)),
        slow = res.concat(again).filter(r => r.paint > 150 || (r.sync || 0) > 150),
        unbuilt = res.filter(r => !r.built);
      if (slow.length)
        console.log(
          `    note: ${slow.length} switch(es) over 150 ms ${JSON.stringify(slow)} at load average ${load()}`
        );
      return (
        (!net.length &&
          !unbuilt.length &&
          (!slow.length || (os.loadavg()[0] > 15 && slow.every(r => r.paint <= 450 && (r.sync || 0) <= 150)))) || {
          net,
          unbuilt,
          slow
        }
      );
    }
  );
  await step(
    `${W}: no part of my four tabs overlaps another, no text is cut without a mark, no sideways scroll`,
    async () => {},
    async () => {
      const out = [];
      for (const t of ["activity", "conversations", "candidates", "needs"]) {
        await goTab(t);
        await pg.waitForTimeout(450);
        const r = await pg.evaluate(t => {
          const p = document.querySelector(`[data-cl2-panel="${t}"]`),
            o = { t, cut: [], overlap: [], sideways: document.documentElement.scrollWidth > innerWidth + 1, kids: 0 };
          const kids = [...p.children].filter(e => e.getBoundingClientRect().height > 0);
          o.kids = kids.length;
          const rs = kids.map(e => e.getBoundingClientRect());
          for (let i = 0; i < rs.length; i++)
            for (let j = i + 1; j < rs.length; j++) {
              const a = rs[i],
                c = rs[j];
              if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)
                o.overlap.push([kids[i].className.slice(0, 30), kids[j].className.slice(0, 30)]);
            }
          p.querySelectorAll("*").forEach(e => {
            const cs = getComputedStyle(e);
            if (cs.visibility === "hidden" || !e.clientWidth || e.closest("[hidden]")) return;
            if (
              (cs.overflowX === "hidden" || cs.overflowX === "clip") &&
              e.scrollWidth > e.clientWidth + 1 &&
              cs.textOverflow !== "ellipsis" &&
              e.textContent.trim() &&
              !e.closest(".o01fsvg") &&
              !e.classList.contains("o01flow")
            )
              o.cut.push((e.className || e.tagName).toString().slice(0, 40));
          });
          return o;
        }, t);
        if (r.cut.length || r.overlap.length || r.sideways || r.kids < 2) out.push(r);
        if (CAPS) await pg.screenshot({ path: path.join(CAPS, `built-${t}-${W}.png`) });
      }
      return !out.length || out;
    }
  );
}
await pg.evaluate(() => 0);
await step(
  "0 page errors on the whole run",
  async () => {},
  async () => errs.length === 0 || errs.slice(0, 5)
);
console.log(`\n${n - bad} of ${n} steps OK, ${bad} BAD, ${errs.length} page errors, load average ${load()}`);
await b.close();
clearTimeout(kill);
process.exit(bad || errs.length ? 1 : 0);
