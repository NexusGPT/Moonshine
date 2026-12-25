/* The renidly people-search connector (kind people-search: server/connectors/contracts/people-search.ts, guide
   docs/connectors/people-search.md). create({ settings, env, db }) answers the connector object.

   A key is all it needs; its Connect window says what a search costs.
   The key: one typed on the Connections screen (kept by the server, read through the core's key store when a database is
   given) wins over the server's setting: the file named by APP_RENIDLY_KEY_FILE (default ~/.app-secrets/renidly.key, the key
   alone, the file the Connections screen reads too), else APP_RENIDLY_API_KEY (keyFor of server/connectors/keys.ts). It goes in a request
   header only: never in an answer, an error text or a log. A redirect is refused (lib/connector/call.ts).
   APP_RENIDLY_BASE: the provider's address (default BASE); the tests point it at a stand-in on 127.0.0.1.

   Loaded without settings (the kind's contract tests: pnpm run test:connector people-search renidly), it answers from
   its recorded replies (recorded/: invented data written by hand in the provider's shape) and never calls out. The server
   always loads it with its settings, so it calls the provider.

   searchCriteria({ criteria, page }): the search from a need's criteria themselves, by the plan of lib/plan.ts (renidlyPlan: one query
   per title, the current job, the country, a context word in the summary) read by the rules of lib/run.ts (advanceRenidly): the
   queries in order by cursor, a person once (by id and by handle), the after-checks (a row is kept only when it holds a word of each
   other keyword group and each other language), and the budget of calls: renidlyBudget(page x PAGE) calls in all, the people asked so
   far standing for the run's max. One page is the calls in order until one keeps somebody (so it holds at most PAGE people and
   no rest of a provider page is left over), or until every query is read or the budget is spent (next null). The state of each
   criteria after each page is kept (lib/pages.ts) so page n+1 goes on where page n stopped, after a restart too; page n+1 before page n is
   refused. notSearched is the plan's; filtered the rows of this page the after-checks left out. Same key as search().

   What a raw record keeps: the contract's person only (lib/connector/person.ts, an allow-list); the private part
   (gender, birth date, age) and every picture address are dropped before anything is answered or stored. */

import { refuseWhenOff } from "../../_lib/paid-switch.ts";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { isRecord } from "../../_lib/outside.ts";
import { typedNow } from "../../_lib/typed-now.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { keyFor } from "../../../server/connectors/keys.ts";
import { renidlyGet } from "./lib/connector/call.ts";
import { toPerson } from "./lib/connector/person.ts";
import { queriesOf } from "./lib/connector/sections.ts";
import { replayFetch } from "./recorded/replay.ts";
import { nextOf } from "./lib/answers.ts";
import { renidlyPlan } from "./lib/plan.ts";
import { advanceRenidly, runState, hasMore } from "./lib/run.ts";
import { mapSearchRow } from "./lib/map.ts";
import { pageStore } from "./lib/pages.ts";

/* the mark of its logo, from renidly.com */
const LOGO = {
  box: "150 130 880 880",
  paths: [
    [
      "#01012d",
      "M443 361L464 386L469 402L469 417L461 441L430 479L426 494L426 510L435 533L473 568L490 572L515 570L558 537L585 529L602 530L617 535L652 564L670 571L696 567L736 535L762 525L777 526L793 531L818 553L826 576L824 601L814 619L788 650L783 677L788 699L813 729L822 744L826 762L822 782L807 806L783 821L757 822L734 812L713 788L708 773L708 757L717 732L749 694L751 661L740 639L706 608L687 603L662 605L648 612L619 638L591 646L564 642L526 611L508 604L488 604L475 608L439 638L414 647L383 642L369 633L358 621L349 597L351 572L359 555L388 522L395 498L389 475L364 446L355 430L352 413L355 392L369 369L390 355L417 352L442 361Z"
    ],
    [
      "#01012d",
      "M602 204L614 215L623 229L627 258L617 286L588 321L585 355L597 378L632 410L648 414L675 411L717 378L745 370L774 377L809 405L828 413L857 408L894 377L920 367L937 368L952 373L975 394L984 414L982 443L974 460L946 491L941 514L948 543L979 583L984 603L980 624L966 647L944 661L917 664L891 653L870 628L867 597L874 576L906 537L910 526L910 506L898 481L864 449L845 445L820 447L808 453L777 479L749 487L721 482L684 452L666 446L633 450L598 479L571 489L555 489L539 483L516 462L507 440L509 414L518 396L549 360L553 340L548 317L523 289L513 272L510 253L513 234L528 210L552 196L576 194L601 203Z"
    ],
    [
      "#01012d",
      "M290 524L308 550L310 578L301 601L271 637L268 669L279 695L314 726L334 731L356 729L369 721L400 695L430 687L459 694L491 722L512 730L540 725L576 694L601 684L633 689L649 699L658 710L666 731L666 758L657 777L629 808L624 834L630 859L654 887L663 901L666 922L663 942L648 965L622 979L594 980L569 967L553 942L550 909L558 890L589 855L593 841L593 824L582 799L547 767L527 761L504 763L491 770L459 797L430 804L401 798L368 770L351 763L330 763L317 766L280 797L255 806L238 806L221 800L199 778L190 754L192 731L201 713L230 681L237 655L232 637L205 605L197 589L194 570L197 548L211 527L237 513L264 512L290 524Z"
    ]
  ]
};

export const KEY_VAR = "APP_RENIDLY_API_KEY";
export const KEY_FILE_VAR = "APP_RENIDLY_KEY_FILE";
export const BASE_VAR = "APP_RENIDLY_BASE";
export const BASE = "https://renidly.com/api/data/v1";
/** People a call: the provider's own most. */
export const PAGE = 50;
/** One credit a search call that finds people, one a full record (lib/client.ts SEARCH_PRICE, CONTACT_PRICES.record). */
export const COSTS = Object.freeze({ search: 1, profile: 1 });

export type PeopleSearchConnector =
  import("../../../server/connectors/contracts/people-search.ts").PeopleSearchConnector;
export type CriteriaInput = import("../../../server/connectors/contracts/people-search.ts").CriteriaInput;
/** The server's setting of the key: the file named by APP_RENIDLY_KEY_FILE, else APP_RENIDLY_API_KEY; "" when neither. Never logged. */
export function settingKey(env: Record<string, string | undefined>) {
  const named = String(env[KEY_FILE_VAR] ?? "").trim() || "~/.app-secrets/renidly.key";
  const file = named.startsWith("~/") ? path.join(homedir(), named.slice(2)) : named;
  let key = "";
  try {
    key = readFileSync(file, "utf8").trim();
  } catch {
    key = "";
  }
  return key || String(env[KEY_VAR] ?? "").trim();
}

/** The key typed in the Connect window, else one an older version of Connections kept (adapters/providers/store.ts); "" when none. */
async function typedKeyNow(given: import("../../../server/connectors/contracts/_shapes.ts").Given) {
  const typed = await typedNow(given, "people-search", "renidly");
  if (typed || !given.db) return typed;
  const { providerKey } = await import("../../../server/app/adapters/providers/store.ts");
  const k = await providerKey("renidly", async () => "", given.db);
  return k.from === "typed" && !k.error ? k.key : "";
}

export default async function create({
  settings = null,
  env = process.env,
  db = null,
  typedKey = null
}: import("../../../server/connectors/contracts/_shapes.ts").Given = {}) {
  const recorded = settings == null;
  const base = String(env[BASE_VAR] || "").trim() || BASE;
  const fetch = recorded ? replayFetch(base) : undefined;
  const keyNow = async () =>
    recorded
      ? "recorded-replies"
      : keyFor({ typed: await typedKeyNow({ db, typedKey, env }), env: settingKey(env) }).key;
  const get = async (route: string, query: Record<string, string | number | boolean>, key?: string | null) => {
    if (!recorded) refuseWhenOff(env, "APP_RENIDLY_LIVE");
    return renidlyGet({ base, key: key ?? (await keyNow()), route, query, fetch });
  };
  /* the cursor of each page after the first, by query: the provider pages by cursor, the contract by number */
  const cursors = pageStore<{ cursor: string }>(db);

  async function searchOne(params: import("./lib/plan.ts").Params, page: number) {
    const at = JSON.stringify(params);
    const cursor = page > 1 ? (await cursors.get(`${at}#${page}`))?.cursor : null;
    if (page > 1 && !cursor)
      throw new ConnectorError(
        "invalid",
        `page ${page} of this search was not reached yet: ask page ${page - 1} first`
      );
    const r = await get("/people/search", { ...params, limit: PAGE, ...(cursor ? { cursor } : {}) });
    if (!Array.isArray(r.data))
      throw new ConnectorError("unavailable", "the people search answered without a list of people");
    const after = nextOf(r.pagination, r.data.length),
      next = after.more ? after.next : null;
    if (next) await cursors.set(`${at}#${page + 1}`, { cursor: next });
    return { rows: r.data, next: next ? page + 1 : null };
  }

  /* the reading state of a criteria search before each page it may be asked: `<criteria>#<page>` -> { run, seen, notSearched } */
  type Reading = {
    run: import("./lib/run.ts").Run;
    seen: string[];
    notSearched: ReturnType<typeof renidlyPlan>["notSearched"];
  };
  const reads = pageStore<Reading>(db);
  async function searchCriteria({ criteria, page = 1 }: CriteriaInput) {
    if (typeof page !== "number" || !Number.isInteger(page) || page < 1)
      throw new ConnectorError("invalid", "page is a whole number from 1");
    const at = JSON.stringify(criteria ?? null);
    let st: Reading;
    if (page === 1) {
      const plan = renidlyPlan(criteria && typeof criteria === "object" ? criteria : {});
      if (plan.error) throw new ConnectorError("invalid", plan.error);
      if (!plan.queries.length) throw new ConnectorError("invalid", "give at least one criterion to search");
      st = {
        run: { status: "running", max: 0, taken: 0, rq: runState(plan) },
        seen: [],
        notSearched: plan.notSearched
      };
    } else {
      const kept = await reads.get(`${at}#${page}`);
      if (!kept)
        throw new ConnectorError(
          "invalid",
          `page ${page} of this search was not reached yet: ask page ${page - 1} first`
        );
      st = kept;
    }
    const { run, notSearched } = st,
      seen = new Set(st.seen),
      key = await keyNow(),
      filteredBefore = run.rq.filtered;
    run.max = page * PAGE;
    run.status = "running";
    const read = async (
      params: import("./lib/plan.ts").Params,
      cursor: string | null
    ): Promise<import("./lib/client.ts").Page> => {
      const r = await get("/people/search", { ...params, limit: PAGE, ...(cursor ? { cursor } : {}) }, key);
      if (!Array.isArray(r.data))
        throw new ConnectorError("unavailable", "the people search answered without a list of people");
      return { ok: true, rows: r.data, ...nextOf(r.pagination, r.data.length) };
    };
    const deps = {
      read,
      map: (row: unknown) => ({ ...mapSearchRow(row), raw: row }),
      seen,
      loadRest: async () => [],
      saveRest: async () => {},
      save: async () => {}
    };
    const got: { raw: unknown }[] = [];
    while (!got.length && run.status === "running") got.push(...(await advanceRenidly(run, 1, deps)));
    const next = hasMore(run) && !run.budgetStop ? page + 1 : null;
    if (next) await reads.set(`${at}#${next}`, { run, seen: [...seen], notSearched });
    return {
      people: got.map(p => toPerson(p.raw)),
      total: null,
      next,
      notSearched: notSearched.map(({ id, label, values, reason }) => ({
        id,
        label,
        ...(values ? { values } : {}),
        reason
      })),
      filtered: run.rq.filtered - filteredBefore
    };
  }

  const connector = {
    label: "Renidly",
    logo: LOGO,
    connect: {
      async test({ key } = {}) {
        const k = (typeof key === "string" && key.trim()) || (await keyNow());
        if (!k) return { state: "failed", reason: `no key: type the key here, or set ${KEY_VAR} on the server` };
        try {
          /* the skill names cost no credit; a search costs one even when it finds nobody, and this runs every hour */
          await get("/skills/search", { name: "python", limit: 1 }, k);
          return { state: "connected" };
        } catch (e) {
          return { state: "failed", reason: e instanceof ConnectorError ? e.message : "the test could not be made" };
        }
      }
    },
    async search({ sections = {}, keywords, page = 1 }) {
      if (typeof page !== "number" || !Number.isInteger(page) || page < 1)
        throw new ConnectorError("invalid", "page is a whole number from 1: this people search names no other page");
      const queries = queriesOf({ sections, keywords });
      if (queries.length > 1 && page > 1)
        throw new ConnectorError("invalid", "a search of several values per section has one page");
      const seen = new Set();
      const people: import("../../../server/connectors/contracts/people-search.ts").RawPerson[] = [];
      let next: number | null = null;
      for (const q of queries) {
        const r = await searchOne(q.params, page);
        if (queries.length === 1) next = r.next;
        for (const row of r.rows) {
          const p = toPerson(row);
          if (!p.id || seen.has(p.id)) continue;
          seen.add(p.id);
          people.push(p);
        }
      }
      return { people, total: null, next };
    },
    searchCriteria,
    async getProfile({ id }) {
      if (typeof id !== "string" || !id.trim()) throw new ConnectorError("invalid", "an id is needed");
      const r = await get("/people/profile", { id: id.trim() });
      if (!isRecord(r.data)) throw new ConnectorError("not-found");
      return toPerson(r.data);
    },
    async cost({ action }) {
      if (action !== "search" && action !== "profile")
        throw new ConnectorError("invalid", "this people search offers search and profile");
      return { amount: COSTS[action], unit: "credits" };
    }
  } satisfies PeopleSearchConnector;
  return connector;
}
