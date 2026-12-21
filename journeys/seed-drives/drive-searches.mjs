// APP_BASE sets the app address.
// node drive-searches.mjs   Clicks through the searches of a need like a user. One line per step: OK or BAD plus what is on screen.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 150000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
{
  const __goto = pg.goto.bind(pg);
  pg.goto = async (u, o) => {
    const x = new globalThis.URL(u);
    x.searchParams.set("nostore", "1");
    const r = await __goto(x.toString(), o);
    if (!globalThis.__shown) {
      globalThis.__shown = 1;
      console.log(
        "ADDRESS " +
          x.toString() +
          " store-off=" +
          (await pg.evaluate(() => !!(window.moonshine.AppStore && window.moonshine.AppStore.off)))
      );
    }
    return r;
  };
} // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => {
  if (m.type() === "error") errs.push(m.text().slice(0, 200));
});
let bad = 0;
const BASE = APP_BASE + "?view=o01-searches&chrome=0";
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
const txt = sel =>
  pg
    .locator(sel)
    .first()
    .innerText()
    .catch(() => "");
const rows = () =>
  pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].filter(r => !r.hidden).length);
/* The people of a search
   are still all listed (shown + folded out); the rows shown are the ones who pass. */
const listed = () => pg.evaluate(() => document.querySelectorAll(".o01tb.ppl [data-sr-person]").length);
const outN = () => pg.evaluate(() => document.querySelectorAll(".o01tb.ppl [data-sr-person][data-out]").length);
async function step(name, act, check, wait = 350) {
  try {
    await act();
    await pg.waitForTimeout(wait);
    const r = await check();
    const ok = r === true;
    if (!ok) bad++;
    console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r)));
  } catch (e) {
    bad++;
    console.log("BAD " + name + " -> " + String(e).slice(0, 160));
  }
}
await pg.goto(BASE + "&state=loaded", { waitUntil: "load" });
await pg.waitForTimeout(900);
await step(
  "the list shows the 2 searches of the need and 4 key numbers",
  async () => {},
  async () =>
    ((await scr()).includes("v-o01-searches") && (await cnt(".o01sr-row")) === 2 && (await cnt(".o01sr-kp")) === 4) || {
      scr: await scr(),
      rows: await cnt(".o01sr-row"),
      kp: await cnt(".o01sr-kp")
    }
);
await step(
  "the top bar has no Ask AI and no Off button",
  async () => {},
  async () =>
    ((await cnt(".top .o01sr-off")) === 0 && (await cnt(".top .btn.ask")) === 0) || {
      off: await cnt(".top .o01sr-off"),
      kit: await cnt(".top .btn.ask")
    }
);
await step(
  "Pause stops the LinkedIn search",
  () => pg.click('[data-sr-pause="0"]'),
  async () =>
    ((await txt(".o01sr-row >> nth=0")).includes("Paused") && (await cnt(".o01sr-row.off")) === 1) ||
    (await txt(".o01sr-row >> nth=0 >> .o01sr-stc"))
);
await step(
  "Resume schedules it again",
  () => pg.click('[data-sr-pause="0"]'),
  async () =>
    ((await txt(".o01sr-row >> nth=0 >> .o01sr-stc")).includes("Scheduled") && (await cnt(".o01sr-row.off")) === 0) ||
    (await txt(".o01sr-row >> nth=0 >> .o01sr-stc"))
);
await step(
  "the schedule button opens the schedule sheet",
  () => pg.click('[data-sr-sched="0"]'),
  async () =>
    ((await cnt(".o01sr-sh")) === 1 && (await txt(".o01sr-nx .h b")) === "Every weekday at 07:00") || {
      sheet: await cnt(".o01sr-sh"),
      line: await txt(".o01sr-nx .h b")
    }
);
await step(
  "the preset Every 3 months sets a monthly rule with 3 next runs",
  () => pg.click('[data-sr-pre="5"]'),
  async () =>
    ((await txt(".o01sr-nx .h b")) === "Every 3 months on the 1st at 07:00" &&
      (await cnt(".o01sr-nx .r span")) === 3) || {
      line: await txt(".o01sr-nx .h b"),
      next: await cnt(".o01sr-nx .r span")
    }
);
await step(
  "Weekly with Saturday ticked reads in the summary",
  async () => {
    await pg.click('[data-sr-rep="week"]');
    await pg.click('[data-sr-day="5"]');
  },
  async () => (await txt(".o01sr-nx .h b")).includes("Sat") || (await txt(".o01sr-nx .h b"))
);
await step(
  "the hour 12:00 moves every next run to 12:00",
  () => pg.click('[data-sr-at="12:00"]'),
  async () => {
    const r = await pg.locator(".o01sr-nx .r span").allInnerTexts();
    return (r.length === 3 && r.every(x => x.includes("12:00"))) || r;
  }
);
await step(
  "Save closes the sheet and the row shows the new schedule",
  () => pg.click("[data-sr-save]"),
  async () =>
    ((await cnt(".o01sr-sh")) === 0 && (await txt(".o01sr-row >> nth=0 >> .o01sr-sc b")).includes("12:00")) || {
      sheet: await cnt(".o01sr-sh"),
      sched: await txt(".o01sr-row >> nth=0 >> .o01sr-sc b")
    }
);
await step(
  "Run now on a row shows it running",
  () => pg.click('[data-sr-runnow="1"]'),
  async () =>
    (await txt(".o01sr-row >> nth=1 >> .o01sr-stc")).includes("Running") ||
    (await txt(".o01sr-row >> nth=1 >> .o01sr-stc")),
  300
);
await step(
  "the run ends by itself and the row is done again",
  async () => {},
  async () =>
    (await txt(".o01sr-row >> nth=1 >> .o01sr-stc")).includes("Done") ||
    (await txt(".o01sr-row >> nth=1 >> .o01sr-stc")),
  2600
);
await step(
  "a click on the row opens the search with its people, no chat panel",
  () => pg.click(".o01sr-row >> nth=0 >> .o01sr-nm"),
  async () =>
    ((await listed()) === 10 &&
      (await rows()) === 10 - (await outN()) &&
      (await cnt("aside.o01sr-chat")) === 0 &&
      (await cnt(".o01sr-sh1")) === 1) || {
      rows: await rows(),
      listed: await listed(),
      out: await outN(),
      chat: await cnt("aside.o01sr-chat")
    }
);
await step(
  "the criteria line opens its 8 criteria in place as rows, Done folds it",
  async () => {
    await pg.click("[data-crit-line] .o01sr-crl-t");
  },
  async () => {
    const n = await cnt("[data-crit-open] [data-cl-row]"),
      c = await txt("[data-crit-open] .o01sr-crl-t .cntb");
    await pg.click("[data-crit-open] .o01sr-crl-e");
    await pg.waitForTimeout(250);
    return (n === 8 && c === "8" && (await cnt("[data-crit-open]")) === 0) || { n, c };
  }
);
const n1 = await rows();
await step(
  "a click on a person opens the person beside the list",
  () => pg.click(".o01tb.ppl [data-sr-person] >> nth=1 >> .who .t"),
  async () =>
    ((await cnt("aside.o01sr-pp")) === 1 &&
      (await cnt("aside.o01sr-chat")) === 0 &&
      (await cnt(".o01tb.ppl .o01tr.on")) === 1) || {
      panel: await cnt("aside.o01sr-pp"),
      chat: await cnt("aside.o01sr-chat")
    }
);
const p1 = await txt("aside.o01sr-pp header .tt b");
await step(
  "key J moves to the next person",
  () => pg.keyboard.press("j"),
  async () => {
    const n = await txt("aside.o01sr-pp header .tt b");
    return (n && n !== p1) || "same person";
  }
);
await step(
  "expand opens the full profile over the full width",
  () => pg.click("aside.o01sr-pp [data-sr-full]"),
  async () => {
    const w = await pg.evaluate(() => {
      const b = document.querySelector("[data-sr-fullbox]");
      return b ? b.getBoundingClientRect().width / innerWidth : 0;
    });
    return (
      (w >= 0.9 && (await cnt("[data-sr-fullbox] [data-sec]")) === 6) || {
        w,
        sec: await cnt("[data-sr-fullbox] [data-sec]")
      }
    );
  }
);
await step(
  "Escape closes the full profile, the person stays beside the list",
  () => pg.keyboard.press("Escape"),
  async () =>
    ((await cnt("[data-sr-fullbox]")) === 0 && (await cnt("aside.o01sr-pp")) === 1) || {
      full: await cnt("[data-sr-fullbox]"),
      panel: await cnt("aside.o01sr-pp")
    }
);
await step(
  "Escape again shuts the person panel; no chat comes back",
  () => pg.keyboard.press("Escape"),
  async () =>
    ((await cnt("aside.o01sr-pp")) === 0 && (await cnt("aside.o01sr-chat")) === 0) || {
      panel: await cnt("aside.o01sr-pp"),
      chat: await cnt("aside.o01sr-chat")
    }
);
await step(
  "two ticked people go into the need together",
  async () => {
    await pg.check("[data-sr-tick] >> nth=0");
    await pg.check("[data-sr-tick] >> nth=1");
    await pg.click("[data-sr-addsel]");
  },
  async () =>
    ((await txt("#toast")).includes("2 people added") && (await cnt(".o01selb")) === 0) || (await txt("#toast"))
);
await step(
  "Find a person filters the rows as the person types",
  () => pg.fill("[data-sr-find]", "brussels"),
  async () => {
    const v = await rows(),
      c = +(await txt("[data-sr-count]"));
    return (v >= 1 && v <= n1 && c === v) || { v, c };
  }
);
await step(
  "an empty find shows every row again",
  () => pg.fill("[data-sr-find]", ""),
  async () => (await rows()) === n1 || (await rows())
);
await step(
  "Run now reads the profiles with a progress line",
  () => pg.click(".o01sr-sh1 [data-sr-runnow]"),
  async () =>
    ((await cnt(".o01sr-steps")) === 1 && (await cnt(".o01sr-sk")) > 0) || {
      steps: await cnt(".o01sr-steps"),
      sk: await cnt(".o01sr-sk")
    },
  300
);
await step(
  "the run ends by itself: no empty rows, Run now is back",
  async () => {},
  async () =>
    ((await cnt(".o01sr-steps")) === 0 &&
      (await cnt(".o01sr-sk")) === 0 &&
      (await cnt(".o01sr-sh1 [data-sr-runnow]")) === 1) || {
      steps: await cnt(".o01sr-steps"),
      sk: await cnt(".o01sr-sk")
    },
  7600
);
await step(
  "Escape returns to the list of searches",
  () => pg.keyboard.press("Escape"),
  async () => ((await cnt(".o01sr-row")) === 2 && (await cnt("aside.o01sr-chat")) === 0) || (await cnt(".o01sr-row"))
);
await pg.goto(BASE + "&state=empty", { waitUntil: "load" });
await pg.waitForTimeout(700);
await step(
  "a search with no result lists 4 things to loosen, 2 ticked",
  async () => {},
  async () =>
    ((await cnt(".o01sr-lo")) === 4 && (await cnt(".o01sr-lo.on")) === 2 && (await txt("[data-sr-tot]")) === "15") || {
      lo: await cnt(".o01sr-lo"),
      on: await cnt(".o01sr-lo.on"),
      tot: await txt("[data-sr-tot]")
    }
);
await step(
  "unticking one changes the count and the button",
  () => pg.click(".o01sr-lo >> nth=1"),
  async () =>
    ((await txt("[data-sr-tot]")) === "6" && (await txt(".o01sr-emf [data-sr-loosego]")).includes("Loosen 1")) || {
      tot: await txt("[data-sr-tot]"),
      btn: await txt(".o01sr-emf [data-sr-loosego]")
    }
);
await step(
  "Loosen and run finds people and fills the table",
  () => pg.click(".o01sr-emf [data-sr-loosego]"),
  async () =>
    ((await cnt(".o01sr-em")) === 0 &&
      (await listed()) === 7 &&
      (await rows()) === 7 - (await outN()) &&
      (await cnt(".o01sr-sk")) === 0) || {
      em: await cnt(".o01sr-em"),
      rows: await rows(),
      listed: await listed(),
      out: await outN()
    },
  5600
);
/* With the clock frozen at 05:30, then at 17:30,
   a past time of today is never later than the clock and a planned send time is always later (the old fixed "07:00", "09:58", "15:42" fail one of the two). */
{
  const name =
    "CT-searches the Searches screen: no past 'today' run time (list, last run, runs) is later than the page clock, at 05:30 and at 17:30";
  let fail = null;
  try {
    for (const hh of [5, 17]) {
      const p5 = await b.newPage({ viewport: { width: 1440, height: 900 } });
      p5.setDefaultTimeout(5000);
      const pe = [];
      p5.on("pageerror", e => pe.push(String(e).slice(0, 160)));
      const c0 = new Date();
      c0.setHours(hh, 30, 0, 0);
      await p5.clock.setFixedTime(c0);
      const now = hh * 60 + 30,
        seen = [];
      const go5 = async q => {
        await p5.goto(APP_BASE + "?" + q + "&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" });
        await p5.waitForTimeout(900);
      };
      const grab = async w => {
        const t = await p5.evaluate(
          () =>
            document.body.textContent +
            " " +
            [...document.querySelectorAll("[data-tip],[title]")]
              .map(e => (e.getAttribute("data-tip") || "") + " " + (e.getAttribute("title") || ""))
              .join(" ")
        );
        for (const [re, k] of [
          [/\b(?:today,?\s+(?:at\s+)?|signed out at\s+|checked\s+|since\s+)(\d{1,2}):(\d{2})/gi, "past"],
          [
            /\b(?:would go from [^.<"]{0,60}? at|would start [^.<"]{0,80}? at|goes today from|goes from|next at|to you at)\s+(\d{1,2}):(\d{2})/gi,
            "plan"
          ]
        ])
          for (const m of t.matchAll(re)) {
            const v = +m[1] * 60 + +m[2];
            seen.push({ w, k, t: m[0].slice(-36), bad: k === "past" ? v > now : v <= now });
          }
      };
      await go5("view=o01-searches");
      await grab("searches");
      const late = seen.filter(x => x.bad);
      await p5.close();
      if (!seen.some(x => x.k === "past") || late.length || pe.length) {
        fail = {
          clock: hh + ":30",
          late: late.slice(0, 4),
          n: seen.length,
          first: seen.slice(0, 3),
          pe: pe.slice(0, 2)
        };
        break;
      }
    }
  } catch (e) {
    fail = String(e).slice(0, 160);
  }
  if (fail) bad++;
  console.log((fail ? "BAD " : "OK  ") + name + (fail ? " -> " + JSON.stringify(fail) : ""));
}
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad || errs.length ? 1 : 0);
