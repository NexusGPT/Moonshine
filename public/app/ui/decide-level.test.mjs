// Checks that the decision model (public/app/ui/decide.js) reads a seniority word of the current title only as a whole word or a
// whole phrase, never letters inside a longer word ("International" holds "intern", "Partnerships" holds "partner"). No browser, no network.
// A title with no seniority word reads its level from the years: 8 or more Senior (2), 3 or more Confirmed (1), else Junior (0).
// The level is a job level read from the title, never an age.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AppDecide, start } from "./decide.js";

start();
const D = AppDecide;

test("that the decision model (public/app/ui/decide.js) reads a seniority word of the current title only as a whole word or a", () => {
  /** @param {boolean} ok @param {string} label @param {unknown} [got] */
  const say = (ok, label, got) =>
    assert.ok(ok, String(label) + (got === undefined ? "" : " -> " + JSON.stringify(got)));

  const AT = { now: "2026-12-09" };

  /** @param {string} title @param {number} n */
  const withYears = (title, n) => ({ positions: [{ title, from: 2026 - n, to: null }] });

  /** @param {string} title @param {number} n */
  const lv = (title, n) => D.profile(withYears(title, n), AT).level;

  const byYears = [
    ["International project engineer", "intern"],
    ["Internal auditor", "intern"],
    ["Partnerships officer", "partner"],
    ["Leadership trainer", "lead"],
    ["Head office clerk", "head of"],
    ["Expertise centre coordinator", "expert"],
    ["Assistance desk agent", "assistant"]
  ];

  for (const [t, w] of byYears) {
    say(
      lv(t, 9) === 2,
      `"${t}" with 9 years reads Senior (2) by its years, not by "${w}" inside a longer word`,
      lv(t, 9)
    );
    say(lv(t, 4) === 1, `"${t}" with 4 years reads Confirmed (1) by its years`, lv(t, 4));
  }

  /** @type {Array<[number, string[]]>} */
  const whole = [
    [3, ["Team leader", "Lead developer", "Tech lead", "Principal consultant", "Manager of operations"]],
    [
      4,
      ["Director of sales", "Head of procurement", "Chief buyer", "VP Sales", "Vice president operations", "Partner"]
    ],
    [2, ["Senior buyer", "Sr. buyer", "Expert planner"]],
    [0, ["Junior buyer", "Jr analyst", "Intern", "Marketing intern", "Trainee", "Assistant buyer"]]
  ];

  for (const [want, ts] of whole)
    for (const t of ts) {
      say(lv(t, 9) === want && lv(t, 4) === want, `"${t}" reads ${D.LEVEL[want]} (${want}) with 9 and with 4 years`, [
        lv(t, 9),
        lv(t, 4)
      ]);
    }

  say(lv("Assistant director", 4) === 4, `"Assistant director" reads Director (4)`, lv("Assistant director", 4));

  say(lv("Senior lead engineer", 4) === 3, `"Senior lead engineer" reads Lead (3)`, lv("Senior lead engineer", 4));

  say(
    D.profile({ headline: "International sales engineer", years_total: 9 }, AT).level === 2,
    `headline "International sales engineer", 9 years, no position: Senior (2) by its years`,
    D.profile({ headline: "International sales engineer", years_total: 9 }, AT).level
  );

  say(
    D.profile({ headline: "Marketing intern", years_total: 9 }, AT).level === 0,
    `headline "Marketing intern", no position: Junior (0)`,
    D.profile({ headline: "Marketing intern", years_total: 9 }, AT).level
  );

  say(
    D.profile({ level: 3, headline: "International project engineer" }, AT).level === 3,
    "a level given with the person (3) is kept",
    D.profile({ level: 3, headline: "International project engineer" }, AT).level
  );

  /** @type {Array<[number, string[]]>} */
  const keep = [
    [
      4,
      [
        "SVP Sales",
        "Svp sales",
        "EVP Operations",
        "AVP Finance",
        "Director2",
        "Vice-President",
        "V.P. Sales",
        "Head-of sales"
      ]
    ],
    [3, ["Teamlead", "Teamleader", "Projectleader", "Lead1 engineer", "Lead2", "Co-lead", "team-leader", "Techlead"]],
    [
      2,
      [
        "SeniorConsultant",
        "Seniorconsultant",
        "Senior2",
        "Senior2 planner",
        "Senior3",
        "Senior1st",
        "Sr.Engineer",
        "(Senior) Planner"
      ]
    ],
    [0, ["Intern2", "Juniorconsultant"]]
  ];

  for (const [want, ts] of keep)
    for (const t of ts)
      say(lv(t, 9) === want && lv(t, 4) === want, `round 2: "${t}" reads ${D.LEVEL[want]} (${want})`, [
        lv(t, 9),
        lv(t, 4)
      ]);

  const years2 = [
    "Internship coordinator",
    "Interns supervisor",
    "Leading engineer",
    "Seniority analyst",
    "Juniorate teacher",
    "Pleader",
    /* the reader's 30 corrections */
    "International project engineer",
    "Partnerships officer",
    "Head office clerk",
    "Leadership trainer",
    "Internal auditor",
    "Internet specialist",
    "Seniority analyst",
    "Expertise centre officer",
    "Directorate officer",
    "Directory editor",
    "Chiefly administrative",
    "Mischief analyst",
    "Partnering manager",
    "MVP developer",
    "Leading engineer",
    "Leadership coach",
    "Misleading claims analyst",
    "Pleader",
    "Juniority analyst",
    "Traineeship officer",
    "Principality liaison",
    "Principalship adviser",
    "Overhead officer",
    "Head office manager",
    "Juniorate teacher",
    "Expertly trained planner",
    "Usr admin",
    "Chieftain",
    "Chiefs council member",
    "Vice presidents council"
  ];

  for (const t of years2)
    say(lv(t, 9) === 2 && lv(t, 4) === 1, `round 2: "${t}" reads by its years (9 years 2, 4 years 1)`, [
      lv(t, 9),
      lv(t, 4)
    ]);
});
