/* Self-test of plant.doc(key, value): a document planted through it is in the envelope the page reads, so the page
   draws it; the old shapes ({ v: 1, d }, a bare value) of a page document are refused with a plain message; a key the
   page does not read is refused by name. Must PASS. Invented data only. */

import { test, expect, step } from "../journey.mjs";

const NEED = {
  uid: "need-self-plant-1",
  need: "Invented plant check",
  client: "Brivane Group",
  clientTeam: "Data platform",
  own: ["Ilse Marvent"],
  closes: "2027-03-31",
  state: "searching",
  mine: true,
  found: 2,
  note: "invented record of the runner's self-test"
};

test("self-test: plant.doc writes the page's own envelope", async ({ app, page, plant }) => {
  await step("SELF#1", "the runner offers plant.doc", async () => {
    expect(typeof plant.doc, "self-test: plant.doc is a function").toBe("function");
  });
  await step("SELF#2", "a need planted through plant.doc is drawn on Home and in the side bar", async () => {
    await plant.doc("x.needs", [NEED]);
    await app.signIn(page, "R1");
    await expect(
      page.locator('[data-sb-n="Brivane Group|Invented plant check"]'),
      "self-test: the side bar draws the planted need"
    ).toHaveCount(1);
    await expect(
      page.locator('.list a.li[data-go="o01-need"]').filter({ hasText: "Invented plant check" }).first(),
      "self-test: Home lists the planted need"
    ).toBeVisible();
  });
  await step("SELF#3", "the old shapes of a page document are refused, with what to do", async () => {
    const said = async f => {
      try {
        await f();
        return "accepted";
      } catch (e) {
        return String(e.message);
      }
    };
    expect(await said(() => plant.state("x.needs", { v: 1, d: [NEED] })), "self-test: {v:1} refused").toMatch(
      /x\.needs.*the page reads.*plant\.doc/
    );
    expect(await said(() => plant.state("x.needs", [NEED])), "self-test: a bare list refused").toMatch(
      /x\.needs.*the page reads.*plant\.doc/
    );
    expect(await said(() => plant.state("data", { v: 1, d: {} })), "self-test: data at {v:1} refused").toMatch(
      /"data".*the page reads.*plant\.doc/
    );
    expect(
      await said(() => plant.doc("x.no-such-document", [])),
      "self-test: a key the page does not read is refused by name"
    ).toMatch(/x\.no-such-document/);
    expect(
      await said(() => plant.doc("x.needs", { v: "1.2", d: [NEED] })),
      "self-test: an envelope given to plant.doc is refused"
    ).toMatch(/envelope/);
  });
});

test("self-test: plant.data writes a whole people document in the page's own shape", async ({ app, page, plant }) => {
  const people = [
    {
      id: "self-p1",
      name: "Invented Orlen Quarry",
      headline: "Data engineer",
      email: "orlen.quarry@example.com",
      score: 81,
      stage: "Sourced"
    },
    {
      id: "self-p2",
      name: "Invented Wesla Tarn",
      headline: "Data engineer",
      email: "wesla.tarn@example.com",
      score: 77,
      stage: "Sourced"
    }
  ];
  await step(
    "SELF#5",
    "the runner offers plant.data; a partial people document given to plant.doc is refused",
    async () => {
      expect(typeof plant.data, "self-test: plant.data is a function").toBe("function");
      let said = "accepted";
      try {
        await plant.doc("data", { invented: true, people });
      } catch (e) {
        said = String(e.message);
      }
      expect(said, "self-test: a partial data document is refused, naming what it lacks").toMatch(
        /"data".*lacks.*plant\.data/
      );
    }
  );
  await step("SELF#6", "Home draws and the People table lists the planted people", async () => {
    await plant.data({ invented: true, people });
    await app.signIn(page, "R1");
    await expect(
      page.locator("#view [data-o01hf]").first(),
      "self-test: Home draws with the planted people document"
    ).toBeVisible();
    // the People table lists the CRM copy (screen-people.js:175-176, its sample in sample mode); copy=0 in the address gives
    // the people of the people document back: that is where a planted person is drawn today
    await page.goto(`${app.url}/app/ui/index.html?copy=0`);
    await page.locator('.side a[data-go="o01-people"]').click();
    // one row per planted person (the table draws the people document's people; its name cell is not text of the row today)
    await expect(
      page.locator(".o01pp-page .o01tb.ppl [data-t-row]"),
      "self-test: the People table has one row per planted person"
    ).toHaveCount(2);
  });
});

test("self-test: a partial page document is completed from the page's own seed", async ({ app, page, plant }) => {
  await step(
    "SELF#7",
    "a partial x.model (the parts J6 plants) is completed with the page's parts, and Home draws",
    async () => {
      const r = await plant.doc("x.model", {
        teams: [{ client: "Brivane Group", team: "Data platform", weights: { "Data pipelines": 50 } }]
      });
      expect(r && r.completed, "self-test: plant.doc names the parts it completed").toEqual(
        expect.arrayContaining(["neutral", "w", "from"])
      );
      await app.signIn(page, "R1");
      await expect(
        page.locator("#view [data-o01hf]").first(),
        "self-test: Home draws with the completed x.model"
      ).toBeVisible();
    }
  );
});

test("self-test: planted needs and people carry the fields the page's own writers store", async ({ plant }) => {
  await step("SELF#8", "a planted need gets a uid and every key of the page's need template", async () => {
    await plant.doc("x.needs", [{ id: 1001, need: "Invented need of the template check", client: "Brivane Group" }]);
    const d = (await plant.sql("select value from app_state where key = 'x.needs'"))[0].value.d[0];
    expect(
      typeof d.uid === "string" && d.uid.length > 0,
      "self-test: the planted need has a uid (screen-need.js:121)"
    ).toBe(true);
    for (const k of ["found", "state", "own", "kept", "new", "last_run", "mine"])
      expect(k in d, `self-test: the planted need has the template key ${k} (screen-need.js:119)`).toBe(true);
  });
});

test("self-test: planted people carry the short name and initials the page's writer stores", async ({ plant }) => {
  await step("SELF#9", "a planted person gets the short name and the initials the page's writer stores", async () => {
    await plant.data({ invented: true, people: [{ id: "self-p9", name: "Invented Corla Venmoor" }] });
    const p = (await plant.sql("select value from app_state where key = 'data'"))[0].value.d.people[0];
    expect(
      [p.short, p.initials],
      "self-test: short and initials as the page writes them (screen-people.js:709)"
    ).toEqual(["Invented Corla Venmoor", "IC"]);
  });
});

test("self-test: a test starts with none of the page documents another test planted", async ({ plant }) => {
  await step("SELF#4", "the page documents planted by the test before are gone", async () => {
    const left = await plant.sql("select key from app_state where key = any($1::text[]) order by key", [
      ["x.needs", "data"]
    ]);
    expect(
      left.map(r => r.key),
      "self-test: no page document of the test before (rule T3: a journey plants what it reads)"
    ).toEqual([]);
  });
});
