/* The sample team: its members and the needs each one owns. */
import type { Counts, Member } from "../../../src/screen-types.ts";
import { dayAhead, dayWords } from "../ui/need-dates.ts";
import { shared } from "../ui/shared.ts";

export type TeamNeed = Counts & { need: string; client: string; closes: string; state?: string };
export type TeamExtra = TeamNeed & { owners: number[] };
export type TeamOther = TeamNeed & { team: string; own: Member[] };
export type Team = {
  name: string;
  partner: { n: string; i: string; none?: boolean };
  members: Member[];
  owners: number[][];
  extra: TeamExtra[];
  other: TeamOther[];
};
export let TEAM: Team;
const closing = (days: number) => dayWords(dayAhead(days));

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  /* the first need closes some days after the demo is opened, as the others do */
  if (shared.DATA?.need) shared.DATA.need.deadline = closing(10);
  TEAM = {
    name: "Projects unit",
    partner: { n: "Marc L.", i: "ML" },
    members: [
      { n: "Aline Dorsaert", i: "AD", me: true, ind: ["Energy", "Infrastructure"], rev: 5, rep: 1, int: 1 },
      { n: "Camille Rostavane", i: "CR", ind: ["Utilities", "Rail"], rev: 3, rep: 0, int: 2 },
      { n: "Thomas Delvorst", i: "TD", ind: ["Retail", "Consumer"], rev: 0, rep: 2, int: 1 },
      { n: "Nora Bexmont", i: "NB", ind: ["Pharma", "Biotech"], rev: 0, rep: 1, int: 0 },
      { n: "Lucas Vantriel", i: "LV", ind: ["Construction"], rev: 0, rep: 0, int: 3 }
    ],
    owners: [
      [0, 1],
      [2, 0],
      [3, 0]
    ],
    extra: [
      {
        need: "Bid Manager",
        client: "Grid operator",
        owners: [1, 4],
        found: 18,
        new: 3,
        kept: 8,
        contacted: 6,
        replied: 2,
        interview: 1,
        closes: closing(17),
        state: "running"
      },
      {
        need: "HSE Advisor",
        client: "Construction group",
        owners: [4],
        found: 12,
        new: 0,
        kept: 5,
        contacted: 2,
        replied: 0,
        interview: 0,
        closes: closing(39),
        state: "running"
      }
    ],
    other: [
      {
        need: "QA Manager",
        client: "Biotech company",
        team: "Life Sciences",
        own: [
          { n: "Emma J.", i: "EJ" },
          { n: "Yanis K.", i: "YK" }
        ],
        found: 22,
        new: 4,
        kept: 9,
        contacted: 7,
        replied: 3,
        interview: 2,
        closes: closing(14)
      },
      {
        need: "Risk Analyst",
        client: "Retail bank",
        team: "Finance unit",
        own: [{ n: "Lena P.", i: "LP" }],
        found: 15,
        new: 2,
        kept: 6,
        contacted: 4,
        replied: 1,
        interview: 0,
        closes: closing(21)
      }
    ]
  };
}
