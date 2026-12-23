/* J26 · Read a person's resume and files on the profile (docs/JOURNEYS.md J26.1 and J26.2; rows: docs/test-plan/tests-criteria-people.md).
   Signed in: R1 (L3); current need N1. Planted at the head: P04 (the fourth invented person of sample/roster.json) as a person of the CRM copy,
   with two files kept by the app, @server/person-file.<id> and its pieces: "<first>-<last>-resume.pdf" (2 invented pages) and
   "<first>-<last>-skills.docx" (invented text; its bytes are a plain invented text, only the resume is opened); none for P06. Everything is invented.
   Red first today: J26#1, "J26: expected: the viewer opens" (no person is signed in; the People page draws no planted person).

   Differences from the plan (findings, listed in HANDOFF.md):
     J26#1  "a click on a person, then expand": the Files block is on the full page of the person (class o01pn-main, screen-person.ts), reached from the People page:
            side menu People, a click on the row, then "Full profile" in the panel (screen-people.ts:630). The need page's panel has no Files block.
     J26#1  the file names of the plan carry a name from outside the roster's ten; the planted names use the roster person's name (P04 = the roster's fourth person).
     J26#2  the viewer is the one of need-doc.ts (class o01fl-ov): zoom (data-zi), download (data-vd), full window (data-vx), thumbnails (data-th); "find" has no locator of its own in the code today.

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>|<token>", screen, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.ts";
import { createHash } from "node:crypto";

/*LOC-BEGIN*/
const LOC: { [name: string]: [string, string, string, string, boolean] } = {
  sideMenuPeople: ["css", '.side a[data-go="o01-people"]', "shell.ts:11|o01-people", "home", true],
  row: ["css", ".o01pp-page .o01tb.ppl [data-t-row]", "screen-people.ts:270|o01pp-page", "people", true],
  rowName: ["css", ".who .t", "journeys/seed-drives/drive-people.mjs:47|.who .t", "people", true],
  panel: ["css", "aside.o01pp-pn", "screen-people.ts:533|o01pp-pn", "people-panel", true],
  panelFull: [
    "css",
    'aside.o01pp-pn [aria-label="Full profile"]',
    'screen-people.ts:546,624|aria-label="Full profile"',
    "people-panel",
    true
  ], // an icon button: its words are its label and tip
  main: ["css", ".o01pn-main", "screen-person.ts:239|o01pn-main", "person", true],
  filesWord: ["text", "Files", "screen-person.ts:88|Files", "person", true],
  fileLine: ["css", ".o01pn-main [data-fl-open]", "screen-person.ts:124|data-fl-open", "person", true],
  fileMeta: ["css", ".o01pn-main .o01fl-ln small", "screen-person.ts:124|o01fl-ln", "person", true],
  noFile: ["text", "No file for this person yet.", "screen-person.ts:130|No file for this person yet.", "person", true],
  viewer: ["css", ".o01fl-ov", "screen-person.ts:151|o01fl-ov", "viewer", true],
  pages: ["css", ".o01fl-ov .ned-pages [data-ned-page]", "need-doc.ts:1003|dataset.nedPage", "viewer", true],
  zoomIn: ["css", ".o01fl-ov [data-zi]", "need-doc.ts:994|data-zi", "viewer", true],
  download: ["css", ".o01fl-ov [data-vd]", "need-doc.ts:905|data-vd", "viewer", true],
  fullWindow: ["css", ".o01fl-ov .ned-vh [data-vx]", "need-doc.ts:905|data-vx", "viewer", true],
  findBox: ["css", ".o01fl-ov .ned-vtb .ned-fd", "need-doc.ts:994|ned-fd", "viewer", true]
};
/*LOC-END*/

const M = t => `J26: expected: ${t}`;

/** A two-page invented PDF (the page texts say they are invented). */
function pdf2() {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 7 0 R >> >> >>",
    null,
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>",
    null,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  const stream = t => {
    const s = `BT /F1 24 Tf 72 760 Td (${t}) Tj ET`;
    return `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  };
  objs[3] = stream("Invented resume, page 1 of an invented person");
  objs[5] = stream("Invented resume, page 2 of an invented person");
  let out = "%PDF-1.4\n";
  const off: number[] = [];
  objs.forEach((o, i) => {
    off.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next(),
    crm4 = ids.next(),
    fileA = ids.next(),
    fileB = ids.next();
  const p4 = people[3];
  const crit = (id, name, w) => ({
    id,
    name,
    must: false,
    w,
    def: `${name} (invented definition)`,
    assess: [`Read ${name} (invented rule)`],
    keys: []
  });
  await plant.doc("x.needs", [
    {
      id: n1,
      need: "Data engineer",
      client: "Brivane Group",
      clientTeam: "Data platform",
      invented: true,
      crit: [crit("c1", "Python", 100)]
    }
  ]);
  await plant.data({
    invented: true,
    people: people.map(p => ({ id: p.id, name: p.name, headline: p.headline, email: p.email, stage: "Sourced" }))
  });
  await plant.rows("crm_person", [
    {
      id: `candidate:${crm4}`,
      kind: "candidate",
      crm_id: String(crm4),
      first_name: p4.firstName,
      last_name: p4.lastName,
      title: p4.headline,
      // an address of their own: with the sample agency's one, this line would stand for that found person until the two are merged
      emails: [`crm.${p4.email}`],
      name_search: p4.name.toLowerCase()
    }
  ]);
  const hex = n => n.toString(16).padStart(16, "0");
  const files = [
    {
      id: hex(fileA),
      name: `${p4.firstName.toLowerCase()}-${p4.lastName.toLowerCase()}-resume.pdf`,
      type: "pdf",
      bytes: pdf2(),
      at: "2026-11-03T09:00:00Z"
    },
    {
      id: hex(fileB),
      name: `${p4.firstName.toLowerCase()}-${p4.lastName.toLowerCase()}-skills.docx`,
      type: "docx",
      bytes: Buffer.from("Invented skills of an invented person."),
      at: "2026-11-04T09:00:00Z"
    }
  ];
  for (const f of files) {
    const b64 = f.bytes.toString("base64");
    // the server gives a file only when its bytes match its size and sha256 (server/app/files/person-files.ts readPersonFile)
    await plant.state(`@server/person-file.${f.id}`, {
      person: `candidate:${crm4}`,
      name: f.name,
      type: f.type,
      size: f.bytes.length,
      sha: createHash("sha256").update(f.bytes).digest("hex"),
      at: f.at,
      pieces: 1
    });
    await plant.state(`@server/person-file.${f.id}.p0`, { d: b64 });
  }
  return { n1, p4, crm4, files };
}

test("J26: Read a person's resume and files on the profile", async ({ page, app, ids, plant }) => {
  const head = await plantHead({ plant, ids });
  const L = k => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1], { exact: true }));
  const requested: string[] = [];
  page.on("request", r => requested.push(r.url()));

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J26#1", async () => {
    const m = M("the viewer opens");
    await expect(L("sideMenuPeople"), m).toBeVisible();
    await L("sideMenuPeople").click();
    // the CRM copy's line of P04 (its files are the CRM's); the sample agency's searches list a person of the same name on lines of their own
    const row = L("row").and(page.locator(`[data-t-row="candidate:${head.crm4}"]`));
    await expect(row, m).toBeVisible();
    await expect(L("main"), m).toHaveCount(0);
    await row.locator(LOC.rowName[1]).first().click(); // a click on the person
    await expect(L("panel"), m).toContainText(head.p4.name);
    await expect(L("panelFull"), m).toHaveAttribute("title", "Full profile"); // signed J26.1: "Full profile" in the panel; the files are on the full page
    await L("panelFull").click();
    await expect(L("main"), m).toBeVisible();
    await expect(L("fileLine"), m).toHaveCount(2); // the block "Files" with the two files
    const metas = await L("fileMeta").allInnerTexts();
    expect(metas.length, m).toBe(2);
    for (const t of metas) expect(t, m).toMatch(/\d/); // kind, size and date on each line
    const names = (await L("fileLine").evaluateAll(els => els.map(e => e.getAttribute("aria-label") ?? ""))).join(
      " | "
    );
    for (const f of head.files) expect(names, m).toContain(f.name);
    await expect(L("viewer"), m).toHaveCount(0); // absent before the click
    await L("fileLine")
      .filter({ has: page.locator(`xpath=self::*[contains(@aria-label, "resume.pdf")]`) })
      .first()
      .click()
      .catch(async () => {
        await L("fileLine").first().click();
      });
    await expect(L("viewer"), m).toBeVisible(); // the resume opens the viewer
  });

  await step("J26#2", async () => {
    const m = M(
      "the profile again; the bytes came through the server with the installation's CRM access, never a public address"
    );
    await expect(L("viewer"), m).toBeVisible();
    await expect(L("pages"), m).toHaveCount(2); // 2 pages
    await expect(L("zoomIn"), m).toBeVisible();
    await expect(L("download"), m).toBeVisible();
    await expect(L("fullWindow"), m).toBeVisible();
    await expect(L("findBox"), m).toBeVisible(); // find
    const own = new URL(app.url).origin;
    const outside = requested.filter(u => /^https?:/.test(u) && new URL(u).origin !== own);
    expect(outside, m).toEqual([]); // every request went to the app's own address
    expect(
      requested.some(u => u.startsWith(own) && /file|person/.test(u)),
      m
    ).toBe(true); // the bytes came through the server
    await page.keyboard.press("Escape");
    await expect(L("viewer"), m).toHaveCount(0);
    await expect(L("fileLine"), m).toHaveCount(2); // the profile again
  });
});
