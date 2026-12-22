/* The ten alternatives: same data and behaviour, a different layout each. Looks are in skins.css. */
/** @import { Counts, Member } from "../../../src/screen-types.ts" */
/**
 * @typedef {{ cols: string, rows: string, areas: string[], mods: string[] }} AltHome
 * @typedef {{ id: string, name: string, nav: string, ai: string, table: string, fields: string[], home: AltHome,
 *   dense?: boolean, group?: string, tview?: string, side?: { needs?: boolean, accounts?: boolean, search?: boolean }, scoreStyle?: string,
 *   kpiSkip?: string[], filtersPanel?: boolean, dash?: boolean, hero?: boolean, darkNav?: boolean }} Alt
 * @typedef {Counts & { need: string, client: string, closes: string, state?: string }} TeamNeed
 * @typedef {TeamNeed & { owners: number[] }} TeamExtra
 * @typedef {TeamNeed & { team: string, own: Member[] }} TeamOther
 * @typedef {{ n: string, p: string, members: number, needs: number, int: number, mine?: boolean }} TeamRow
 * @typedef {{ days: string[], sent: number[], replies: number[], today: number }} TeamWeek
 * @typedef {{ name: string, partner: { n: string, i: string, none?: boolean }, members: Member[], owners: number[][],
 *   extra: TeamExtra[], other: TeamOther[], teams: TeamRow[], week: TeamWeek }} Team
 */
/** @type {{ [id: string]: Alt }} */
export let ALTS;
/** @type {Team} */
export let TEAM;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  ALTS = {
    "01": {
      id: "01",
      name: "Classic",
      nav: "side",
      ai: "dock",
      table: "rows",
      fields: ["person", "score", "criteria", "why", "languages", "stage"],
      home: {
        cols: "minmax(0,1fr) minmax(0,1fr) 348px",
        rows: "auto minmax(0,.86fr) minmax(0,1.14fr)",
        areas: ["kpis kpis today", "camp camp today", "review review funnel"],
        mods: ["kpis:stack", "today", "camp", "review", "funnel"]
      }
    },
    "02": {
      id: "02",
      name: "Bento",
      nav: "side",
      ai: "float",
      table: "rows",
      fields: ["person", "score", "criteria", "why", "city", "stage"],
      home: {
        cols: "repeat(6,minmax(0,1fr)) 340px",
        rows: "auto auto minmax(0,1fr)",
        areas: [
          "kpis kpis kpis kpis kpis kpis review",
          "camp camp camp camp camp camp review",
          "today today today funnel funnel funnel accounts"
        ],
        mods: ["kpis:stack", "review", "camp", "today", "funnel", "accounts"]
      }
    },
    "03": {
      id: "03",
      name: "Command",
      nav: "side",
      ai: "bar",
      table: "rows",
      dense: true,
      scoreStyle: "bar",
      fields: ["person", "current", "score", "criteria", "why", "stage"],
      home: {
        cols: "minmax(0,1.1fr) minmax(0,1.2fr) 320px",
        rows: "auto minmax(0,1.15fr) minmax(0,1fr)",
        areas: ["kpis kpis kpis", "today review camplist", "today review funnel"],
        mods: ["kpis:inline", "today", "review", "camplist", "funnel"]
      }
    },
    "04": {
      id: "04",
      name: "Grid",
      nav: "rail",
      ai: "dock",
      table: "grid",
      dense: true,
      group: "stage",
      fields: ["person", "current", "score", "criteria", "why", "years", "stage"],
      home: {
        cols: "minmax(0,1fr) 344px",
        rows: "auto auto minmax(0,1fr)",
        areas: ["kpis kpis", "camptable today", "review today"],
        mods: ["kpis:row", "camptable", "today", "review"]
      }
    },
    "05": {
      id: "05",
      name: "Pill",
      nav: "side",
      ai: "dock",
      table: "rows",
      filtersPanel: true,
      fields: ["person", "score", "criteria", "city", "stage"],
      home: {
        cols: "repeat(3,minmax(0,1fr))",
        rows: "auto minmax(0,.9fr) minmax(0,1.1fr)",
        areas: ["kpis kpis kpis", "camp camp camp", "funnel today accounts"],
        mods: ["kpis:row", "camp", "funnel", "today", "accounts"]
      }
    },
    "06": {
      id: "06",
      name: "Copilot",
      nav: "side",
      side: { needs: false },
      ai: "dock",
      table: "rows",
      fields: ["person", "score", "criteria", "why", "years", "stage"],
      home: {
        cols: "minmax(0,1fr) minmax(0,1.25fr) minmax(0,1fr)",
        rows: "auto minmax(0,1fr)",
        areas: ["prompt prompt prompt", "today review camplist"],
        mods: ["prompt", "today", "review", "camplist"]
      }
    },
    "07": {
      id: "07",
      name: "Split",
      nav: "top",
      ai: "float",
      table: "split",
      fields: ["person", "score", "criteria", "why", "stage"],
      home: {
        cols: "328px minmax(0,1fr) minmax(0,1fr)",
        rows: "minmax(0,1.25fr) minmax(0,1fr)",
        areas: ["kpis today review", "funnel camplist accounts"],
        mods: ["kpis:two stack", "today", "review", "funnel", "camplist", "accounts"]
      }
    },
    "08": {
      id: "08",
      name: "Mono",
      nav: "top",
      ai: "dock",
      table: "rows",
      dense: true,
      scoreStyle: "bar",
      fields: ["person", "current", "score", "criteria", "why", "years", "city", "stage"],
      home: {
        cols: "minmax(0,1.4fr) minmax(0,1fr)",
        rows: "auto auto minmax(0,1fr)",
        areas: ["kpis kpis", "camptable camptable", "today funnel"],
        mods: ["kpis:inline", "camptable", "today", "funnel"]
      }
    },
    "09": {
      id: "09",
      name: "Ink",
      nav: "side",
      darkNav: true,
      ai: "dock",
      table: "rows",
      scoreStyle: "bar",
      kpiSkip: ["new"],
      fields: ["person", "score", "criteria", "why", "city", "stage"],
      home: {
        cols: "300px minmax(0,1fr) 340px",
        rows: "auto minmax(0,.85fr) minmax(0,1.15fr)",
        areas: ["hero kpis kpis", "hero camp camp", "review review today"],
        mods: ["hero", "kpis:row", "camp", "review", "today"]
      }
    },
    "10": {
      id: "10",
      name: "Dock",
      nav: "dock",
      ai: "float",
      table: "rows",
      tview: "board",
      fields: ["person", "current", "score", "criteria", "why", "city", "stage"],
      home: {
        cols: "minmax(0,1fr) 344px",
        rows: "auto minmax(0,1fr)",
        areas: ["kpis kpis", "pipeline today"],
        mods: ["kpis:row", "pipeline", "today"]
      }
    }
  };

  /* The product is called Moonshine. Five homes around look 06 (greeting and chat on top, a different mix under it) and one team dashboard.
   REAL: the ten people, the Northvale Grid need, the team name Projects unit on that need. */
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
        closes: "18 December",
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
        closes: "9 January",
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
        closes: "15 December"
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
        closes: "22 December"
      }
    ],
    teams: [
      { n: "Projects unit", p: "Marc L.", members: 5, needs: 5, int: 7, mine: true },
      { n: "Life Sciences", p: "Sofie V.", members: 6, needs: 7, int: 11 },
      { n: "Finance unit", p: "Karim B.", members: 4, needs: 4, int: 5 }
    ],
    week: { days: ["Mon", "Tue", "Wed", "Thu", "Fri"], sent: [4, 6, 3, 0, 0], replies: [1, 3, 1, 0, 0], today: 2 }
  };
  (function () {
    const b = Object.assign({}, ALTS["06"], { dash: true });
    const v = (/** @type {string} */ id, /** @type {string} */ name, /** @type {AltHome} */ home) => {
      ALTS[id] = Object.assign({}, b, { id, name, home });
    };
    v("6A", "Brief", {
      cols: "minmax(0,1.05fr) minmax(0,1fr) minmax(0,1.15fr)",
      rows: "auto minmax(0,1fr)",
      areas: ["prompt prompt prompt", "stand today review"],
      mods: ["prompt", "stand:full", "today", "review"]
    });
    v("DB", "Dashboard", {
      cols: "minmax(0,1.05fr) minmax(0,1fr) minmax(0,1.15fr)",
      rows: "auto minmax(0,1fr)",
      areas: ["prompt prompt prompt", "stand today review"],
      mods: ["prompt", "stand:full", "today", "review"]
    });
    v("6B", "Numbers", {
      cols: "minmax(0,1fr) minmax(0,1.2fr) 320px",
      rows: "auto auto minmax(0,1fr)",
      areas: ["prompt prompt prompt", "kpis kpis kpis", "today review week"],
      mods: ["prompt", "kpis:row", "today", "review", "week"]
    });
    v("6C", "Bento", {
      cols: "290px minmax(0,1fr) minmax(0,1fr) 330px",
      rows: "auto minmax(0,1fr) minmax(0,1.08fr)",
      areas: ["prompt prompt prompt prompt", "week stand stand today", "team review review today"],
      mods: ["prompt", "week", "stand", "today", "team", "review"]
    });
    v("6D", "Focus", {
      cols: "minmax(0,1.4fr) minmax(0,1fr)",
      rows: "auto minmax(0,1.15fr) minmax(0,1fr)",
      areas: ["prompt prompt", "next week", "next stand"],
      mods: ["prompt", "next", "week", "stand"]
    });
    v("6E", "Briefing", {
      cols: "minmax(0,1.35fr) minmax(0,1fr)",
      rows: "auto minmax(0,1.15fr) minmax(0,1fr)",
      areas: ["prompt prompt", "brief review", "brief stand"],
      mods: ["prompt", "brief", "review", "stand"]
    });
  })();

  /* Chat-first home: the greeting and the chat take the centre and most of the height; a few key information items sit at the bottom, the top or the side. */
  (function () {
    const h = Object.assign({}, ALTS["06"], { dash: true, hero: true, side: { needs: false, accounts: false } });
    const w = (/** @type {string} */ id, /** @type {string} */ name, /** @type {AltHome} */ home) => {
      ALTS[id] = Object.assign({}, h, { id, name, home });
    };
    w("7A", "Cards", {
      cols: "minmax(0,1fr)",
      rows: "minmax(0,1fr) auto",
      areas: ["chat", "glance"],
      mods: ["chat", "glance:cards"]
    });
    w("7B", "Strip", {
      cols: "minmax(0,1fr)",
      rows: "minmax(0,1fr) auto",
      areas: ["chat", "glance"],
      mods: ["chat", "glance:strip"]
    });
    w("7C", "Rail", {
      cols: "minmax(0,1fr) 300px",
      rows: "minmax(0,1fr)",
      areas: ["chat glance"],
      mods: ["chat", "glance:rail"]
    });
    w("7D", "Halo", {
      cols: "minmax(0,1fr)",
      rows: "auto minmax(0,1fr) auto",
      areas: ["chips", "chat", "glance"],
      mods: ["chips", "chat", "glance:needs"]
    });
    w("7E", "Starters", {
      cols: "minmax(0,1fr)",
      rows: "minmax(0,1fr) auto",
      areas: ["chat", "glance"],
      mods: ["chat:next", "glance:foot"]
    });
  })();
}
