// The mark can be set in the Contacts tab and in the Contacts card of the right column; the Teams tab shows it.
// A click in either place must change the three at once, both ways, with no reload, and stay the same after a tab switch.
// In the Contacts tab the word "decides" stays whole beside the longest contact name (the name is cut, never the mark).
// node drive-client-decides.mjs   APP_BASE = the app over the sample database, signed in (real mode: the CRM copy of the sample); VP=1440 or VP=1280 runs one size.
// CAPS=<dir> also writes a picture after each step. The client is reached as a recruiter does: the clients list, a click on a line,
// the panel's expand. The line picked is the client of the list whose copy holds the longest contact name (no name is written here).
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const CAPS = process.env.CAPS || "";
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 300000);
const U = q => APP_BASE + "?" + q + "&nopdl=1";
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0,
  outside = 0;
const errs = [];
async function step(name, act, check) {
  n++;
  try {
    await act();
    const r = await check();
    const ok = r === true;
    if (!ok) bad++;
    console.log(
      (ok ? "OK  " : "BAD ") + String(n).padStart(3) + " " + name + (ok ? "" : " -> " + JSON.stringify(r).slice(0, 600))
    );
  } catch (e) {
    bad++;
    console.log("BAD " + String(n).padStart(3) + " " + name + " -> " + String(e).slice(0, 300).replace(/\n/g, " "));
  }
}
for (const [W, H] of [
  [1440, 900],
  [1280, 800]
].filter(v => !process.env.VP || +process.env.VP === v[0])) {
  const ctx = await b.newContext({ viewport: { width: W, height: H } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  await pg.route(
    u => {
      const h = new URL(u).hostname;
      return h !== "localhost" && h !== "127.0.0.1";
    },
    r => {
      outside++;
      return r.abort();
    }
  );
  const cap = async k => {
    if (CAPS) await pg.screenshot({ path: path.join(CAPS, `${W}-${k}.png`) });
  };
  const view = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "");
  const goTab = async t => {
    await pg.click(`.o01cl2-menu [data-cl2-tab="${t}"]`);
    await pg.waitForTimeout(250);
  };
  let pick = null,
    X = null;
  /* the three places, read from the page as a person sees them; teams is read on the Teams tab, then the Contacts tab is shown again */
  const state = async () => {
    const tab = await pg.evaluate(id => {
      const p = document.querySelector('[data-cl2-panel="contacts"]'),
        btn = p && p.querySelector(`[data-cl2r-decide="${CSS.escape(id)}"]`),
        row = btn && btn.closest("[data-cl2r-crow]");
      const chip = p && p.querySelector('[data-cl2r-cchip="decides"]');
      return {
        mark: row ? row.querySelectorAll(".o01cl2-dec").length : -1,
        pressed: btn ? btn.getAttribute("aria-pressed") : "none",
        chip: chip ? chip.textContent.replace(/\s+/g, " ").trim() : "none"
      };
    }, X.id);
    const right = await pg.evaluate(id => {
      const cd = document.querySelector('[data-cl2-card="contacts"]'),
        btn = cd && cd.querySelector(`[data-cl2-decide="${CSS.escape(id)}"]`),
        row = btn && btn.closest(".o01cl2-r");
      return {
        mark: row ? row.querySelectorAll(".o01cl2-dec").length : -1,
        all: cd ? cd.querySelectorAll(".o01cl2-dec").length : -1,
        pressed: btn ? btn.getAttribute("aria-pressed") : "none"
      };
    }, X.id);
    await goTab("teams");
    const teams = await pg.evaluate(nm => {
      const p = document.querySelector('[data-cl2-panel="teams"]');
      let k = 0,
        seen = 0;
      p.querySelectorAll(".o01cl2r-tcont > *").forEach(r => {
        const t = r.textContent.replace(/\s+/g, " ");
        if (t.includes(nm)) {
          seen++;
          k += r.querySelectorAll(".o01cl2-dec").length;
        }
      });
      return { mark: k, seen };
    }, X.name);
    await goTab("contacts");
    return {
      tabMark: tab.mark,
      tabPressed: tab.pressed,
      chip: tab.chip,
      rightMark: right.mark,
      rightPressed: right.pressed,
      teamsMark: teams.mark,
      teamsSeen: teams.seen
    };
  };
  const want = (s, on) =>
    (s.tabMark === (on ? 1 : 0) &&
      s.tabPressed === String(on) &&
      s.chip === `Decides ${on ? 1 : 0}` &&
      s.rightMark === (on ? 1 : 0) &&
      s.rightPressed === String(on) &&
      s.teamsMark === (on ? 1 : 0) &&
      s.teamsSeen >= 1) ||
    s;
  const clickTab = () =>
    pg.click(`[data-cl2-panel="contacts"] [data-cl2r-decide="${X.id}"]`).then(() => pg.waitForTimeout(300));
  const clickRight = () =>
    pg.click(`[data-cl2-card="contacts"] [data-cl2-decide="${X.id}"]`).then(() => pg.waitForTimeout(300));

  await step(
    `${W}: reach the client as a recruiter: the clients list, a click on a line, the panel's expand`,
    async () => {
      await pg.goto(U("view=o01-clients"), { waitUntil: "load" });
      await pg.waitForFunction(() => document.querySelectorAll(".o01cls-page [data-t-row]").length > 0, null, {
        timeout: 20000
      });
      pick = await pg.evaluate(async () => {
        const rows = [...document.querySelectorAll(".o01cls-page [data-t-row]")].slice(0, 40);
        let best = null;
        for (let i = 0; i < rows.length; i++) {
          const nm = (rows[i].querySelector(".who b") || rows[i]).innerText.trim();
          const a = await window.moonshine.O01COPY.client({ name: nm }).catch(() => null);
          const cs = a && a.contacts ? a.contacts.filter(c => !c.removedAt) : [];
          const L = cs.length ? Math.max(...cs.map(c => c.name.length)) : 0;
          if (cs.length >= 2 && (a.teams || []).length && (!best || L > best.L)) best = { i, L, contacts: cs.length };
        }
        return best;
      });
      await pg.locator(".o01cls-page [data-t-row]").nth(pick.i).click();
      await pg.waitForSelector(".o01cls-pn [data-cls-expand], .o01cls-pn [data-cls-page]", { timeout: 15000 });
      await pg.locator(".o01cls-pn [data-cls-expand], .o01cls-pn [data-cls-page]").first().click();
      await pg.waitForFunction(
        () => {
          const s = document.querySelector("#view .scr.v-o01-client");
          return (
            !!s && !s.querySelector(".o01cl2-load") && !!s.querySelector('[data-cl2-card="contacts"] [data-cl2-decide]')
          );
        },
        null,
        { timeout: 20000 }
      );
      /* the contact under test: the first one of the right column's Contacts card that the Teams tab lists */
      await goTab("teams");
      const teamText = await pg.evaluate(() =>
        document.querySelector('[data-cl2-panel="teams"]').textContent.replace(/\s+/g, " ")
      );
      const cands = await pg.evaluate(() =>
        [...document.querySelectorAll('[data-cl2-card="contacts"] [data-cl2-decide]')].map(btn => ({
          id: btn.dataset.cl2Decide,
          name: btn.getAttribute("aria-label") || ""
        }))
      );
      const names = await pg.evaluate(
        ids =>
          ids.map(id => {
            const r = document
              .querySelector(`[data-cl2-card="contacts"] [data-cl2-decide="${CSS.escape(id)}"]`)
              .closest(".o01cl2-r");
            const bb = r && r.querySelector("b");
            return bb ? bb.childNodes[0].textContent.trim() : "";
          }),
        cands.map(c => c.id)
      );
      X = cands.map((c, i) => ({ id: c.id, name: names[i] })).find(c => c.name && teamText.includes(c.name)) || null;
      await goTab("contacts");
    },
    async () => {
      const v = await view();
      return (v.includes("v-o01-client") && !!X && !!pick) || { v, pick, X: !!X };
    }
  );
  if (!X) {
    console.log(`${W}: no contact to test, stop`);
    await ctx.close();
    continue;
  }
  console.log(
    `${W}: picked list line ${pick.i}, ${pick.contacts} contacts, longest name ${pick.L} characters; the first contact is the test's person`
  );
  await step(
    `${W}: start: no mark anywhere`,
    async () => {},
    async () => want(await state(), false)
  );
  await step(`${W}: 1 set in the Contacts tab: tab, right column and Teams tab show the mark`, clickTab, async () => {
    const s = await state();
    await cap("1-set-tab");
    return want(s, true);
  });
  await step(
    `${W}: 2 unset in the right column: tab, right column and Teams tab show no mark`,
    clickRight,
    async () => {
      const s = await state();
      await cap("2-unset-right");
      return want(s, false);
    }
  );
  await step(`${W}: 3 set in the right column: tab, right column and Teams tab show the mark`, clickRight, async () => {
    const s = await state();
    await cap("3-set-right");
    return want(s, true);
  });
  await step(
    `${W}: 3b after a switch to the Overview and back: still marked in all three`,
    async () => {
      await goTab("overview");
      await goTab("contacts");
    },
    async () => want(await state(), true)
  );
  await step(`${W}: 4 unset in the Contacts tab: tab, right column and Teams tab show no mark`, clickTab, async () => {
    const s = await state();
    await cap("4-unset-tab");
    return want(s, false);
  });
  await step(
    `${W}: 4b after a switch to the Overview and back: no mark in all three`,
    async () => {
      await goTab("overview");
      await goTab("contacts");
    },
    async () => want(await state(), false)
  );
  await step(
    `${W}: 5 the right column twice in a row (set, unset) with the Teams tab open in between`,
    async () => {
      await clickRight();
      await goTab("teams");
      await goTab("contacts");
      await clickRight();
    },
    async () => want(await state(), false)
  );
  /* the word "decides" whole beside the longest contact name of the Contacts tab */
  await step(
    `${W}: 6 the longest name in the Contacts tab: marked, the word "decides" is whole and the name is cut before it`,
    async () => {
      const id = await pg.evaluate(() => {
        let best = null;
        document.querySelectorAll('[data-cl2-panel="contacts"] [data-cl2r-crow]').forEach(r => {
          const nm = r.querySelector(".o01cl2-who b").textContent.trim();
          if (!best || nm.length > best.l) best = { l: nm.length, id: r.dataset.cl2rCrow };
        });
        return best.id;
      });
      await pg.click(`[data-cl2-panel="contacts"] [data-cl2r-decide="${id}"]`);
      await pg.waitForTimeout(300);
      X.long = id;
      await cap("6-longest");
    },
    async () => {
      const r = await pg.evaluate(id => {
        const row = document.querySelector(`[data-cl2-panel="contacts"] [data-cl2r-crow="${CSS.escape(id)}"]`),
          b = row.querySelector(".o01cl2-who b"),
          tag = row.querySelector(".o01cl2-dec");
        if (!tag) return { tag: false };
        const cell = row.querySelector(".o01cl2-who"),
          tr = tag.getBoundingClientRect(),
          br = b.getBoundingClientRect(),
          cr = cell.getBoundingClientRect();
        /* every box between the tag and the cell that clips: the tag must lie inside each of them */
        const clips = [];
        for (let e = tag.parentElement; e && e !== row; e = e.parentElement) {
          const cs = getComputedStyle(e);
          if (cs.overflowX !== "visible") clips.push(e.getBoundingClientRect());
        }
        const inside = clips.every(c => tr.left >= c.left - 0.5 && tr.right <= c.right + 0.5);
        const nameEl = [...b.childNodes].find(x => x !== tag && x.textContent.trim()),
          ne = nameEl && nameEl.nodeType === 1 ? nameEl : null;
        return {
          tag: true,
          text: tag.textContent.trim(),
          tagW: Math.round(tr.width),
          tagSW: tag.scrollWidth,
          inside,
          tagRight: Math.round(tr.right),
          cellRight: Math.round(cr.right),
          bRight: Math.round(br.right),
          nameCut: ne ? ne.scrollWidth > ne.clientWidth + 1 : null,
          nameRightOfTag: ne ? Math.round(ne.getBoundingClientRect().right) <= Math.round(tr.left) + 1 : null
        };
      }, X.long);
      return (
        (r.tag &&
          r.text === "decides" &&
          r.inside &&
          r.tagRight <= r.cellRight + 0.5 &&
          r.tagW >= r.tagSW &&
          r.nameRightOfTag !== false) ||
        r
      );
    }
  );
  await step(
    `${W}: 6b the same mark shows in the right column and the Teams tab, then a click in the tab takes it away`,
    async () => {},
    async () => {
      const before = await pg.evaluate(
        id =>
          !!document.querySelector(
            `[data-cl2-card="contacts"] [data-cl2-decide="${CSS.escape(id)}"][aria-pressed="true"]`
          ) || document.querySelectorAll('[data-cl2-card="contacts"] .o01cl2-dec').length,
        X.long
      );
      await pg.click(`[data-cl2-panel="contacts"] [data-cl2r-decide="${X.long}"]`);
      await pg.waitForTimeout(300);
      const after = await pg.evaluate(
        () =>
          document.querySelectorAll('[data-cl2-panel="contacts"] .o01cl2-dec').length +
          document.querySelectorAll('[data-cl2-card="contacts"] .o01cl2-dec').length
      );
      return (before !== false && before !== 0 && after === 0) || { before, after };
    }
  );
  /* the right column's Contacts pop-up shows the same mark (it has no button of its own); Escape closes it; then the right column takes the mark away */
  await step(
    `${W}: 7 the mark set in the right column shows in its Contacts pop-up, whole; Escape closes; unset in the right column clears all three`,
    async () => {
      await clickRight();
      await pg.click('[data-cl2-expand="contacts"]');
      await pg.waitForSelector(".o01ov[data-cl2-pop]");
      await pg.waitForTimeout(250);
      await cap("7-popup");
    },
    async () => {
      const pop = await pg.evaluate(nm => {
        const p = document.querySelector(".o01ov[data-cl2-pop]");
        if (!p) return { open: false };
        const rows = [...p.querySelectorAll("[data-cl2-prow]")].filter(r => r.textContent.includes(nm)),
          tag = rows[0] && rows[0].querySelector(".o01cl2-dec");
        let inside = !!tag;
        if (tag) {
          const tr = tag.getBoundingClientRect();
          for (let e = tag.parentElement; e && e !== p; e = e.parentElement) {
            if (getComputedStyle(e).overflowX !== "visible") {
              const c = e.getBoundingClientRect();
              if (tr.left < c.left - 0.5 || tr.right > c.right + 0.5) inside = false;
            }
          }
        }
        return {
          open: true,
          rows: rows.length,
          tag: tag ? tag.textContent.trim() : "",
          inside,
          marks: p.querySelectorAll(".o01cl2-dec").length
        };
      }, X.name);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(250);
      const closed = await pg.evaluate(() => !document.querySelector(".o01ov[data-cl2-pop]"));
      const s = await state();
      const on = want(s, true);
      await clickRight();
      const s2 = await state();
      return (
        (pop.open &&
          pop.rows >= 1 &&
          pop.tag === "decides" &&
          pop.inside &&
          pop.marks === 1 &&
          closed &&
          on === true &&
          want(s2, false) === true) || { pop, closed, s, s2 }
      );
    }
  );
  await step(
    `${W}: the page did not reload during the steps`,
    async () => {},
    async () => {
      const nav = await pg.evaluate(() => performance.getEntriesByType("navigation").length);
      return nav === 1 || nav;
    }
  );
  await ctx.close();
}
await b.close();
clearTimeout(kill);
console.log(
  `outside-host requests aborted: ${outside}; page errors: ${errs.length}${errs.length ? " " + errs.join(" | ") : ""}`
);
console.log(`${n - bad} of ${n} steps OK, ${bad} BAD`);
process.exit(bad || errs.length ? 1 : 0);
